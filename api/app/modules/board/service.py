import uuid
from collections import defaultdict
from datetime import timedelta

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import Principal
from app.core.db import utcnow
from app.core.errors import UserFacingError
from app.modules.admissions.models import Application, ApplicationEvent
from app.modules.audit.models import AuditEvent
from app.modules.board.access import SELECTION_STAGES, CardAccess, can_edit, card_access, has_board, visible_cards
from app.modules.board.models import (
    ApplicationLabel,
    ApplicationMark,
    ApplicationObservation,
    BoardPresence,
)
from app.modules.board.schemas import (
    BoardCardOut,
    BoardMarkOut,
    BoardOut,
    BoardVoteOut,
    MarkWrite,
    ObservationList,
    ObservationOut,
    ObservationWrite,
)
from app.modules.catalog.models import Call
from app.modules.identity.models import Person, User
from app.modules.selection.models import SelectionApproval

PRESENCE_SECONDS = 15
CARD_LIMIT = 500
OPEN_STAGES = ("enviada", "requisitos_en_revision", *SELECTION_STAGES)
# The screen polls every few seconds: one audit row per person and hour says who looked, without flooding the log.
VIEW_AUDIT_EVERY = timedelta(hours=1)


def board_column(stage: str, mark_kinds: set[str]) -> str | None:
    """The column of a card. None: the card is not on the board (a withdrawn application)."""
    if stage == "retirada":
        return None
    if stage == "admitida":
        return "admitidos"
    if stage == "lista_espera":
        return "lista_espera"
    if stage == "no_admitida":
        return "recomendaciones" if "recomendacion" in mark_kinds else "esta_vez_no"
    if "tal_vez" in mark_kinds:
        return "tal_vez"
    return "entrevistados" if stage in SELECTION_STAGES else "aspirantes"


def read_board(db: Session, actor: Principal) -> BoardOut:
    if not has_board(actor):
        raise _forbidden()
    rows = db.execute(
        select(Application, Call, Person.display_name)
        .join(Call, Call.id == Application.call_id).join(Person, Person.id == Application.person_id)
        .where(Application.stage != "retirada", visible_cards(actor))
        .order_by(Application.created_at.desc()).limit(CARD_LIMIT)
    ).all()
    visible = [(application, call, name, access) for application, call, name in rows
               if (access := card_access(actor, call, application.stage))]
    extras = _Extras.load(db, actor, [application.id for application, *_ in visible])
    cards = [_card(actor, application, call, name, access, extras) for application, call, name, access in visible]
    _audit_view(db, actor, len(cards))
    return BoardOut(cards=cards, generated_at=utcnow())


class _Extras:
    """Everything the cards need, read once for all of them."""

    def __init__(self) -> None:
        self.marks: dict = defaultdict(list)
        self.labels: dict = defaultdict(list)
        self.votes: dict = defaultdict(list)
        self.observations: dict = {}
        self.viewers: dict = defaultdict(list)
        self.next_actions: dict = {}

    @classmethod
    def load(cls, db: Session, actor: Principal, ids: list[uuid.UUID]) -> "_Extras":
        extras = cls()
        if not ids:
            return extras
        for mark in db.scalars(select(ApplicationMark).where(
                ApplicationMark.application_id.in_(ids), ApplicationMark.removed_at.is_(None))):
            extras.marks[mark.application_id].append(mark)
        for row in db.scalars(select(ApplicationLabel).where(ApplicationLabel.application_id.in_(ids))
                              .order_by(ApplicationLabel.label)):
            extras.labels[row.application_id].append(row.label)
        for application_id, name, decision in _pending_votes(db, ids):
            extras.votes[application_id].append(BoardVoteOut(actor=name, decision=decision))
        counted = db.execute(
            select(ApplicationObservation.application_id, func.count(), func.max(ApplicationObservation.created_at))
            .where(ApplicationObservation.application_id.in_(ids)).group_by(ApplicationObservation.application_id))
        extras.observations = {application_id: (total, last) for application_id, total, last in counted}
        since = utcnow() - timedelta(seconds=PRESENCE_SECONDS)
        present = db.execute(
            select(BoardPresence.application_id, User.display_name).join(User, User.id == BoardPresence.user_id)
            .where(BoardPresence.application_id.in_(ids), BoardPresence.seen_at >= since,
                   BoardPresence.user_id != actor.user.id).order_by(User.display_name))
        for application_id, name in present:
            extras.viewers[application_id].append(name)
        latest = db.execute(
            select(ApplicationEvent.application_id, User.display_name, ApplicationEvent.next_action_due_on)
            .join(User, User.id == ApplicationEvent.next_action_owner_id)
            .where(ApplicationEvent.application_id.in_(ids), ApplicationEvent.next_action.is_not(None))
            .order_by(ApplicationEvent.occurred_at))
        extras.next_actions = {application_id: (owner, due) for application_id, owner, due in latest}
        return extras


def _pending_votes(db: Session, ids: list[uuid.UUID]):
    return db.execute(
        select(SelectionApproval.application_id, User.display_name, SelectionApproval.decision)
        .outerjoin(User, User.id == SelectionApproval.actor_user_id)
        .where(SelectionApproval.application_id.in_(ids), SelectionApproval.decision_id.is_(None))
        .order_by(SelectionApproval.occurred_at)).all()


def _card(actor: Principal, application: Application, call: Call, name: str, access: CardAccess,
          extras: _Extras) -> BoardCardOut:
    marks = extras.marks.get(application.id, [])
    kinds = {mark.kind for mark in marks}
    total, last = extras.observations.get(application.id, (0, None))
    owner, due = extras.next_actions.get(application.id, (None, None)) if access.full else (None, None)
    return BoardCardOut(
        application_id=application.id, codigo=application.codigo, name=name, call_id=call.id, call_name=call.nombre,
        stage=application.stage, column=board_column(application.stage, kinds),
        marks=[BoardMarkOut(kind=m.kind, detail=m.detail if access.full else None) for m in marks],
        labels=extras.labels.get(application.id, []) if access.full else [],
        next_action_owner=owner, next_action_due=due,
        votes=extras.votes.get(application.id, []), quorum=call.selection_quorum,
        observations=total, last_observation_at=last, viewers=extras.viewers.get(application.id, []),
        can_edit=can_edit(actor, call),
        can_open_dossier=_may_open_dossier(actor, call),
    )


def _may_open_dossier(actor: Principal, call: Call) -> bool:
    from app.core.authz import Scope

    return actor.can("applications.read", Scope(program_id=call.program_id, call_id=call.id))


def _audit_view(db: Session, actor: Principal, cards: int) -> None:
    recent = db.scalar(select(AuditEvent.id).where(
        AuditEvent.action == "board.viewed", AuditEvent.actor_user_id == actor.user.id,
        AuditEvent.at >= utcnow() - VIEW_AUDIT_EVERY).limit(1))
    if recent is None:
        audit.record(db, actor, "board.viewed", "board", None, cards=cards)
        db.commit()


def _load_card(db: Session, actor: Principal, application_id: uuid.UUID, lock: bool = False):
    query = (select(Application, Call).join(Call, Call.id == Application.call_id)
             .where(Application.id == application_id))
    row = db.execute(query.with_for_update(of=Application) if lock else query).first()
    access = card_access(actor, row[1], row[0].stage) if row else None
    # The same answer for «does not exist» and «not yours»: the board never confirms a card outside the caller's view.
    if access is None:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "card_not_found", "No encontramos esta tarjeta en tu tablero.")
    return row[0], row[1], access


def _require_editor(actor: Principal, call: Call) -> None:
    if not can_edit(actor, call):
        raise _forbidden()


def set_mark(db: Session, actor: Principal, application_id: uuid.UUID, kind: str, body: MarkWrite) -> None:
    application, call, _ = _load_card(db, actor, application_id, lock=True)
    _require_editor(actor, call)
    if kind == "tal_vez" and application.stage not in OPEN_STAGES:
        raise _conflict("mark_not_available", "«Tal vez» solo se usa mientras la candidatura sigue abierta.")
    if kind == "recomendacion" and application.stage != "no_admitida":
        raise _conflict("mark_not_available",
                        "La recomendación a otro recurso se registra cuando la decisión «No admitida» ya está tomada.")
    current = _active_mark(db, application.id, kind)
    if current is not None:
        _remove(current, actor)
        db.flush()
    db.add(ApplicationMark(application_id=application.id, kind=kind, detail=body.detail, created_by=actor.user.id))
    audit.record(db, actor, "board.mark_set", "application", str(application.id), codigo=application.codigo, kind=kind)
    db.commit()


def remove_mark(db: Session, actor: Principal, application_id: uuid.UUID, kind: str) -> None:
    application, call, _ = _load_card(db, actor, application_id, lock=True)
    _require_editor(actor, call)
    current = _active_mark(db, application.id, kind)
    if current is None:
        return
    _remove(current, actor)
    audit.record(db, actor, "board.mark_removed", "application", str(application.id),
                 codigo=application.codigo, kind=kind)
    db.commit()


def _active_mark(db: Session, application_id: uuid.UUID, kind: str) -> ApplicationMark | None:
    return db.scalar(select(ApplicationMark).where(
        ApplicationMark.application_id == application_id, ApplicationMark.kind == kind,
        ApplicationMark.removed_at.is_(None)))


def _remove(mark: ApplicationMark, actor: Principal) -> None:
    mark.removed_by, mark.removed_at = actor.user.id, utcnow()


def add_label(db: Session, actor: Principal, application_id: uuid.UUID, label: str) -> None:
    application, call, _ = _load_card(db, actor, application_id, lock=True)
    _require_editor(actor, call)
    if db.get(ApplicationLabel, (application.id, label)) is not None:
        return
    db.add(ApplicationLabel(application_id=application.id, label=label, created_by=actor.user.id))
    audit.record(db, actor, "board.label_added", "application", str(application.id),
                 codigo=application.codigo, label=label)
    db.commit()


def remove_label(db: Session, actor: Principal, application_id: uuid.UUID, label: str) -> None:
    application, call, _ = _load_card(db, actor, application_id, lock=True)
    _require_editor(actor, call)
    row = db.get(ApplicationLabel, (application.id, label))
    if row is None:
        return
    db.delete(row)
    audit.record(db, actor, "board.label_removed", "application", str(application.id),
                 codigo=application.codigo, label=label)
    db.commit()


def list_observations(db: Session, actor: Principal, application_id: uuid.UUID) -> ObservationList:
    application, call, _ = _load_card(db, actor, application_id)
    rows = db.execute(
        select(ApplicationObservation, User.display_name).join(User, User.id == ApplicationObservation.author_user_id)
        .where(ApplicationObservation.application_id == application.id)
        .order_by(ApplicationObservation.created_at, ApplicationObservation.id)).all()
    items = [ObservationOut(id=o.id, author=name, mine=o.author_user_id == actor.user.id, body=o.body,
                            opinion=o.opinion, created_at=o.created_at) for o, name in rows]
    votes = [BoardVoteOut(actor=name, decision=decision) for _, name, decision in _pending_votes(db, [application.id])]
    return ObservationList(application_id=application.id, items=items, votes=votes, quorum=call.selection_quorum,
                           can_write=application.stage in OPEN_STAGES)


def add_observation(db: Session, actor: Principal, application_id: uuid.UUID, body: ObservationWrite) -> None:
    application, _, _ = _load_card(db, actor, application_id, lock=True)
    if application.stage not in OPEN_STAGES:
        raise _conflict("observations_closed", "La candidatura ya tiene decisión: no admite observaciones nuevas.")
    observation = ApplicationObservation(application_id=application.id, author_user_id=actor.user.id,
                                         body=body.body, opinion=body.opinion)
    db.add(observation)
    db.flush()
    # Ids only: the text of an observation never reaches the audit log.
    audit.record(db, actor, "board.observation_added", "application", str(application.id),
                 codigo=application.codigo, observation_id=str(observation.id), opinion=body.opinion)
    db.commit()


def heartbeat(db: Session, actor: Principal, application_id: uuid.UUID) -> None:
    application, _, _ = _load_card(db, actor, application_id)
    now = utcnow()
    # One statement: two tabs of the same person cannot both try to insert the same row.
    db.execute(insert(BoardPresence).values(user_id=actor.user.id, application_id=application.id, seen_at=now)
               .on_conflict_do_update(index_elements=[BoardPresence.user_id, BoardPresence.application_id],
                                      set_={"seen_at": now}))
    db.commit()


def _forbidden() -> UserFacingError:
    return UserFacingError(status.HTTP_403_FORBIDDEN, "no_board_access",
                           "Tu perfil no tiene acceso al tablero o no puede hacer este cambio.")


def _conflict(code: str, message: str) -> UserFacingError:
    return UserFacingError(status.HTTP_409_CONFLICT, code, message)
