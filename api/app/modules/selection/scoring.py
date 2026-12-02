"""Selection scoring (KAN-48): criteria per call, one 1-5 score per evaluator and criterion, required before voting.

The scores order the discussion so the vote rests on the same indicators for everybody. They never decide: the
decision is still the human vote with its quorum (EU AI Act: no automatic decisions about people).
"""
import uuid
from statistics import mean

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import SELECTION_POLICY_PERMISSION, Principal, Scope
from app.core.db import utcnow
from app.core.errors import UserFacingError
from app.modules.admissions.models import Application
from app.modules.catalog.models import Call
from app.modules.identity.models import User
from app.modules.selection.models import SelectionCriterion, SelectionScore
from app.modules.selection.scoring_schemas import (
    ApplicationScores,
    CriteriaOut,
    CriteriaWrite,
    CriterionOut,
    CriterionSummary,
    EvaluatorScores,
    ScaleLevel,
    ScoreOut,
    ScoresWrite,
)

SCALE = [
    ScaleLevel(value=1, label="Muy bajo"),
    ScaleLevel(value=2, label="Bajo"),
    ScaleLevel(value=3, label="Adecuado"),
    ScaleLevel(value=4, label="Bueno"),
    ScaleLevel(value=5, label="Excelente"),
]

# Starting point for every call. Administration can rename, add or retire them per call.
DEFAULT_CRITERIA = [
    ("Motivación y objetivos", "Interés real por la formación y claridad sobre lo que quiere conseguir."),
    ("Disponibilidad y compromiso", "Puede seguir el horario completo y sostener el ritmo del curso."),
    ("Base técnica y prueba", "Resultado de la prueba y conocimientos previos para seguir el curso."),
    ("Comunicación y trabajo en equipo", "Se expresa con claridad, escucha y colabora."),
    ("Encaje con la convocatoria", "Encaja con el objetivo y el perfil al que va dirigida la convocatoria."),
]


def add_default_criteria(db: Session, call_id: str) -> None:
    """Gives a call the default criteria when it has none yet."""
    if db.scalar(select(func.count()).select_from(SelectionCriterion).where(SelectionCriterion.call_id == call_id)):
        return
    db.add_all(SelectionCriterion(call_id=call_id, name=name, description=description, position=position)
               for position, (name, description) in enumerate(DEFAULT_CRITERIA))


def active_criteria(db: Session, call_id: str) -> list[SelectionCriterion]:
    return list(db.scalars(select(SelectionCriterion)
                           .where(SelectionCriterion.call_id == call_id, SelectionCriterion.active.is_(True))
                           .order_by(SelectionCriterion.position, SelectionCriterion.created_at)))


def _criterion_out(criterion: SelectionCriterion) -> CriterionOut:
    return CriterionOut(id=criterion.id, name=criterion.name, description=criterion.description)


def _scope(call: Call) -> Scope:
    return Scope(program_id=call.program_id, call_id=call.id)


def read_criteria(db: Session, actor: Principal, call: Call) -> CriteriaOut:
    return CriteriaOut(criteria=[_criterion_out(c) for c in active_criteria(db, call.id)], scale=SCALE,
                       can_edit=actor.can(SELECTION_POLICY_PERMISSION, _scope(call)))


def save_criteria(db: Session, actor: Principal, call: Call, body: CriteriaWrite) -> CriteriaOut:
    """Replaces the active list. Criteria left out are retired, never deleted, so scores already given keep their meaning."""
    if not actor.can(SELECTION_POLICY_PERMISSION, _scope(call)):
        raise UserFacingError(status.HTTP_403_FORBIDDEN, "no_criteria_permission",
                              "Solo administración puede cambiar los criterios de evaluación de una convocatoria.")
    names = [item.name.strip() for item in body.criteria]
    if any(not name for name in names):
        raise UserFacingError(status.HTTP_422_UNPROCESSABLE_ENTITY, "criterion_name_required", "Cada criterio necesita un nombre.")
    if len({name.casefold() for name in names}) != len(names):
        raise UserFacingError(status.HTTP_409_CONFLICT, "duplicate_criterion", "Hay dos criterios con el mismo nombre. Cambia uno de ellos.")
    existing = {c.id: c for c in db.scalars(select(SelectionCriterion).where(SelectionCriterion.call_id == call.id))}
    kept: set[uuid.UUID] = set()
    for position, item in enumerate(body.criteria):
        criterion = existing.get(item.id) if item.id else None
        if item.id and criterion is None:
            raise UserFacingError(status.HTTP_404_NOT_FOUND, "criterion_not_found",
                                  "Uno de los criterios ya no existe en esta convocatoria. Vuelve a cargar la página.")
        if criterion is None:
            criterion = SelectionCriterion(call_id=call.id)
            db.add(criterion)
        criterion.name, criterion.description = item.name.strip(), item.description.strip()
        criterion.position, criterion.active = position, True
        db.flush()
        kept.add(criterion.id)
    retired = [c for c in existing.values() if c.id not in kept and c.active]
    for criterion in retired:
        criterion.active = False
    audit.record(db, actor, "call.selection_criteria_updated", "call", call.id, criteria=len(kept), retired=len(retired))
    db.commit()
    return read_criteria(db, actor, call)


def _my_scores(db: Session, actor: Principal, application_id: uuid.UUID) -> dict[uuid.UUID, SelectionScore]:
    rows = db.scalars(select(SelectionScore).where(SelectionScore.application_id == application_id,
                                                   SelectionScore.evaluator_user_id == actor.user.id))
    return {row.criterion_id: row for row in rows}


def has_complete_scores(db: Session, actor: Principal, application: Application) -> bool:
    criteria = active_criteria(db, application.call_id)
    mine = _my_scores(db, actor, application.id)
    return all(criterion.id in mine for criterion in criteria)


def require_complete_scores(db: Session, actor: Principal, application: Application) -> None:
    """A vote needs the voter's scores on every active criterion of the call. A call without criteria needs none."""
    if not has_complete_scores(db, actor, application):
        raise UserFacingError(status.HTTP_409_CONFLICT, "scores_required",
                              "Antes de votar, puntúa todos los criterios de evaluación de esta candidatura.")


def _score_out(score: SelectionScore) -> ScoreOut:
    return ScoreOut(criterion_id=score.criterion_id, value=score.value, comment=score.comment)


def read_scores(db: Session, actor: Principal, application: Application, can_score: bool) -> ApplicationScores:
    criteria = active_criteria(db, application.call_id)
    ids = {c.id for c in criteria}
    rows = [row for row in db.scalars(select(SelectionScore).where(SelectionScore.application_id == application.id)) if row.criterion_id in ids]
    mine = [row for row in rows if row.evaluator_user_id == actor.user.id]
    complete = {row.criterion_id for row in mine} >= ids
    # Each person scores on their own first, so nobody anchors on someone else's numbers. People who only read
    # (they cannot score) see the team's scores straight away.
    revealed = complete or not can_score
    others: list[EvaluatorScores] = []
    summary: list[CriterionSummary] = []
    overall = None
    if revealed:
        by_user: dict[uuid.UUID, list[SelectionScore]] = {}
        for row in rows:
            if row.evaluator_user_id != actor.user.id:
                by_user.setdefault(row.evaluator_user_id, []).append(row)
        names = dict(db.execute(select(User.id, User.display_name).where(User.id.in_(by_user))).all()) if by_user else {}
        others = [EvaluatorScores(evaluator=names.get(user_id, "Persona del equipo"), scores=[_score_out(r) for r in user_rows],
                                  updated_at=max(r.updated_at for r in user_rows))
                  for user_id, user_rows in by_user.items()]
        for criterion in criteria:
            values = [row.value for row in rows if row.criterion_id == criterion.id]
            summary.append(CriterionSummary(criterion_id=criterion.id, average=round(mean(values), 2) if values else None,
                                            lowest=min(values, default=None), highest=max(values, default=None), count=len(values)))
        averages = [item.average for item in summary if item.average is not None]
        overall = round(mean(averages), 2) if averages else None
    return ApplicationScores(criteria=[_criterion_out(c) for c in criteria], scale=SCALE, mine=[_score_out(r) for r in mine],
                             complete=complete, can_score=can_score, revealed=revealed, others=others, summary=summary, overall=overall)


def save_scores(db: Session, actor: Principal, application: Application, body: ScoresWrite) -> None:
    """Adds or corrects the actor's own scores. Only criteria that are active in the application's call count."""
    criteria = {c.id for c in active_criteria(db, application.call_id)}
    if any(item.criterion_id not in criteria for item in body.scores):
        raise UserFacingError(status.HTTP_409_CONFLICT, "criterion_not_active",
                              "Uno de los criterios ya no se usa en esta convocatoria. Vuelve a cargar la ficha.")
    if len({item.criterion_id for item in body.scores}) != len(body.scores):
        raise UserFacingError(status.HTTP_422_UNPROCESSABLE_ENTITY, "duplicate_score", "Cada criterio se puntúa una sola vez.")
    mine = _my_scores(db, actor, application.id)
    now = utcnow()
    for item in body.scores:
        score = mine.get(item.criterion_id)
        if score is None:
            score = SelectionScore(application_id=application.id, criterion_id=item.criterion_id, evaluator_user_id=actor.user.id)
            db.add(score)
        score.value = item.value
        score.comment = (item.comment or "").strip() or None
        score.updated_at = now
    # Free text never goes to the audit log: only how many criteria were scored.
    audit.record(db, actor, "selection.scored", "application", str(application.id), criteria=len(body.scores))
    db.commit()
