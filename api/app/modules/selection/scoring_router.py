import uuid

from fastapi import APIRouter, Path, status
from sqlalchemy import select

from app.core.deps import DB, CurrentPrincipal
from app.core.errors import UserFacingError
from app.modules.admissions.models import Application
from app.modules.catalog.models import Call
from app.modules.selection.scoring import (
    read_criteria,
    read_scores,
    save_criteria,
    save_scores,
)
from app.modules.selection.scoring_schemas import (
    ApplicationScores,
    CriteriaOut,
    CriteriaWrite,
    ScoresWrite,
)
from app.modules.selection.service import DECIDABLE_STAGES, lock_application_for_selection, require_selection_access

router = APIRouter(tags=["selection"])

_ERRORS = {403: {"description": "Sin permiso sobre el ámbito"}, 404: {"description": "No encontrado"}}


def _call(db: DB, call_id: str, lock: bool = False) -> Call:
    query = select(Call).where(Call.id == call_id)
    call = db.scalar(query.with_for_update() if lock else query)
    if not call:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "call_not_found", "No encontramos esta convocatoria. Vuelve a la lista de convocatorias.")
    return call


def _application(db: DB, application_id: uuid.UUID) -> tuple[Application, Call]:
    row = db.execute(select(Application, Call).join(Call, Call.id == Application.call_id).where(Application.id == application_id)).first()
    if not row:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "application_not_found", "No encontramos esta candidatura. Vuelve a la lista y ábrela de nuevo.")
    return row[0], row[1]


@router.get("/calls/{call_id}/selection-criteria", response_model=CriteriaOut, responses=_ERRORS,
            summary="Criterios de evaluación de la convocatoria y escala de 1 a 5")
def get_selection_criteria(p: CurrentPrincipal, db: DB, call_id: str = Path(max_length=30)) -> CriteriaOut:
    call = _call(db, call_id)
    require_selection_access(db, p, "selection.read", call)
    return read_criteria(db, p, call)


@router.put("/calls/{call_id}/selection-criteria", response_model=CriteriaOut, responses=_ERRORS,
            summary="Cambiar los criterios de evaluación (solo administración, auditado). Los que se quitan se retiran y conservan sus puntuaciones")
def put_selection_criteria(body: CriteriaWrite, p: CurrentPrincipal, db: DB, call_id: str = Path(max_length=30)) -> CriteriaOut:
    call = _call(db, call_id, lock=True)  # serialized with votes, which lock the call
    return save_criteria(db, p, call, body)


@router.get("/applications/{application_id}/selection-scores", response_model=ApplicationScores, responses=_ERRORS,
            summary="Tus puntuaciones y, después de darlas, las del equipo con la media por criterio. Orientan el voto; no deciden")
def get_selection_scores(application_id: uuid.UUID, p: CurrentPrincipal, db: DB) -> ApplicationScores:
    application, call = _application(db, application_id)
    require_selection_access(db, p, "selection.read", call)
    can_score = application.stage in DECIDABLE_STAGES and _can_decide(db, p, call)
    return read_scores(db, p, application, can_score)


@router.put("/applications/{application_id}/selection-scores", response_model=ApplicationScores, responses=_ERRORS,
            summary="Guardar o corregir tus puntuaciones de 1 a 5 por criterio, con comentario opcional")
def put_selection_scores(application_id: uuid.UUID, body: ScoresWrite, p: CurrentPrincipal, db: DB) -> ApplicationScores:
    # Check scope before taking a lock, then validate the fresh stage and rubric under the same lock as votes.
    _, call = _application(db, application_id)
    require_selection_access(db, p, "selection.decide", call)
    application, call = lock_application_for_selection(db, application_id)
    require_selection_access(db, p, "selection.decide", call)
    if application.stage not in DECIDABLE_STAGES:
        raise UserFacingError(status.HTTP_409_CONFLICT, "scoring_closed",
                              "Solo se puntúan candidaturas que están en selección o en la lista de espera.")
    save_scores(db, p, application, body)
    return read_scores(db, p, application, can_score=True)


def _can_decide(db: DB, p: CurrentPrincipal, call: Call) -> bool:
    try:
        require_selection_access(db, p, "selection.decide", call)
    except UserFacingError:
        return False
    return True
