import uuid

from fastapi import APIRouter, Path, Response, status
from sqlalchemy import select

from app.core import audit
from app.core.authz import SELECTION_POLICY_PERMISSION, Scope
from app.core.deps import DB, CurrentPrincipal
from app.core.errors import UserFacingError
from app.modules.admissions.models import Application
from app.modules.catalog.models import Call
from app.modules.identity.models import User
from app.modules.selection.acceptance import accept_place, expire_offer
from app.modules.selection.models import SelectionApproval, SelectionDecision
from app.modules.selection.schemas import (
    PlaceAcceptanceOut,
    PlaceExpiryOut,
    OwnSelectionOutcome, SelectionApprovalOut, SelectionDecisionList, SelectionDecisionOut, SelectionDecisionWrite, SelectionOverview, SelectionPendingOut, SelectionPolicy,
)
from app.modules.selection.service import decide, own_selection_outcome, pending_approvals, require_selection_access, selection_overview

router = APIRouter(tags=["selection"])

_ERRORS = {403: {"description": "Sin permiso sobre el ámbito"}, 404: {"description": "No encontrado"}}


@router.get(
    "/me/applications/{application_id}/selection-outcome",
    response_model=OwnSelectionOutcome,
    responses={401: {"description": "Se requiere una sesión"}, 404: {"description": "Candidatura no encontrada en tu cuenta"}},
    summary="Consultar el resultado aplicado a una candidatura propia",
)
def get_own_selection_outcome(application_id: uuid.UUID, p: CurrentPrincipal, db: DB) -> OwnSelectionOutcome:
    return own_selection_outcome(db, p, application_id)


def _out(decision: SelectionDecision, actor_name: str | None, votes: list[SelectionApprovalOut]) -> SelectionDecisionOut:
    return SelectionDecisionOut(
        id=decision.id, application_id=decision.application_id, decision=decision.decision, from_stage=decision.from_stage,
        to_stage=decision.to_stage, reason=decision.reason, actor=actor_name, occurred_at=decision.occurred_at,
        cohort_id=decision.cohort_id, enrollment_id=decision.enrollment_id, votes=votes,
    )


def _names(db: DB, user_ids: set) -> dict:
    return {u.id: u.display_name for u in db.scalars(select(User).where(User.id.in_(user_ids)))} if user_ids else {}


def _votes_out(db: DB, votes: list[SelectionApproval]) -> list[SelectionApprovalOut]:
    names = _names(db, {v.actor_user_id for v in votes})
    return [SelectionApprovalOut(decision=v.decision, cohort_id=v.cohort_id, reason=v.reason, actor=names.get(v.actor_user_id), occurred_at=v.occurred_at, authority=v.authority) for v in votes]


def _closed_votes(db: DB, application_id: uuid.UUID, decision_ids: set[uuid.UUID]) -> dict[uuid.UUID, list[SelectionApprovalOut]]:
    if not decision_ids:
        return {}
    rows = list(db.scalars(select(SelectionApproval).where(
        SelectionApproval.application_id == application_id, SelectionApproval.decision_id.in_(decision_ids),
    ).order_by(SelectionApproval.occurred_at, SelectionApproval.id)))
    grouped: dict[uuid.UUID, list[SelectionApprovalOut]] = {}
    for row, view in zip(rows, _votes_out(db, rows)):
        grouped.setdefault(row.decision_id, []).append(view)
    return grouped


@router.post(
    "/applications/{application_id}/selection-decisions",
    response_model=SelectionDecisionOut | SelectionPendingOut,
    status_code=201,
    responses={
        202: {"model": SelectionPendingOut, "description": "Voto registrado; falta que otra persona distinta coincida (quórum)"},
        **_ERRORS,
        409: {"description": "La selección ya terminó, no hay plazas, venció el plazo para ocupar una plaza liberada o la persona ya está matriculada en esa cohorte"},
        422: {"description": "Datos no válidos o cohorte que no pertenece a la convocatoria"},
    },
    summary="Votar el fin de la selección: admitir (y matricular), lista de espera o no admitida. Se aplica cuando coinciden las personas del quórum",
)
def post_selection_decision(application_id: uuid.UUID, body: SelectionDecisionWrite, p: CurrentPrincipal, db: DB, response: Response) -> SelectionDecisionOut | SelectionPendingOut:
    result = decide(db, p, application_id, body)
    if isinstance(result, SelectionDecision):
        return _out(result, p.user.display_name, _closed_votes(db, result.application_id, {result.id}).get(result.id, []))
    response.status_code = status.HTTP_202_ACCEPTED
    application = db.get(Application, application_id)
    call = db.get(Call, application.call_id)
    state = "disagreement" if len({(v.decision, v.cohort_id) for v in result}) > 1 else "pending"
    return SelectionPendingOut(application_id=application.id, state=state, stage=application.stage, quorum=call.selection_quorum, votes=_votes_out(db, result))


@router.get(
    "/applications/{application_id}/selection-decisions",
    response_model=SelectionDecisionList,
    responses=_ERRORS,
    summary="Historial de decisiones de admisión de una candidatura",
)
def list_selection_decisions(application_id: uuid.UUID, p: CurrentPrincipal, db: DB) -> SelectionDecisionList:
    row = db.execute(select(Application, Call).join(Call, Call.id == Application.call_id).where(Application.id == application_id)).first()
    if not row:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "application_not_found", "No encontramos esta candidatura. Vuelve a la lista y ábrela de nuevo.")
    application, call = row
    require_selection_access(db, p, "selection.read", call)
    decisions = list(db.scalars(select(SelectionDecision).where(SelectionDecision.application_id == application.id).order_by(SelectionDecision.occurred_at)))
    closed_votes = _closed_votes(db, application.id, {d.id for d in decisions})
    ids = {d.actor_user_id for d in decisions}
    names = {u.id: u.display_name for u in db.scalars(select(User).where(User.id.in_(ids)))} if ids else {}
    pending = pending_approvals(db, application.id)
    mine = any(vote.actor_user_id == p.user.id for vote in pending)
    audit.record(db, p, "selection.decisions_viewed", "application", str(application.id), codigo=application.codigo)
    db.commit()
    return SelectionDecisionList(application_id=application.id, items=[_out(d, names.get(d.actor_user_id), closed_votes.get(d.id, [])) for d in decisions],
                                 quorum=call.selection_quorum, pending_votes=_votes_out(db, pending), my_vote_pending=mine)


@router.get(
    "/calls/{call_id}/selection-overview",
    response_model=SelectionOverview,
    responses=_ERRORS,
    summary="Plazas de la convocatoria junto a las candidaturas en selección y la lista de espera ordenada (solo lectura)",
)
def get_selection_overview(p: CurrentPrincipal, db: DB, call_id: str = Path(max_length=30)) -> SelectionOverview:
    call = db.get(Call, call_id)
    if not call:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "call_not_found", "No encontramos esta convocatoria. Vuelve a la lista de convocatorias.")
    return selection_overview(db, p, call)


def _load_call(db: DB, call_id: str) -> Call:
    call = db.get(Call, call_id)
    if not call:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "call_not_found", "No encontramos esta convocatoria. Vuelve a la lista de convocatorias.")
    return call


@router.get("/calls/{call_id}/selection-policy", response_model=SelectionPolicy, responses=_ERRORS,
            summary="Regla de decisión de selección de la convocatoria: cuántas personas distintas deben coincidir")
def get_selection_policy(p: CurrentPrincipal, db: DB, call_id: str = Path(max_length=30)) -> SelectionPolicy:
    call = _load_call(db, call_id)
    require_selection_access(db, p, "selection.read", call)
    return SelectionPolicy(selection_quorum=call.selection_quorum, acceptance_days=call.acceptance_days)


@router.put("/calls/{call_id}/selection-policy", response_model=SelectionPolicy, responses=_ERRORS,
            summary="Cambiar el quórum de selección de una convocatoria (solo administración, auditado). No cambia decisiones ya tomadas")
def put_selection_policy(body: SelectionPolicy, p: CurrentPrincipal, db: DB, call_id: str = Path(max_length=30)) -> SelectionPolicy:
    call = db.scalar(select(Call).where(Call.id == call_id).with_for_update())  # serialized with votes, which lock the call
    if not call:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "call_not_found", "No encontramos esta convocatoria. Vuelve a la lista de convocatorias.")
    if not p.can(SELECTION_POLICY_PERMISSION, Scope(program_id=call.program_id, call_id=call.id)):
        raise UserFacingError(status.HTTP_403_FORBIDDEN, "no_policy_permission",
                              "Solo administración puede cambiar cuántas personas deben coincidir en la decisión de selección.")
    before, days_before = call.selection_quorum, call.acceptance_days
    call.selection_quorum = body.selection_quorum
    if body.acceptance_days is not None:
        call.acceptance_days = body.acceptance_days
    audit.record(db, p, "call.selection_policy_updated", "call", call.id, selection_quorum_before=before, selection_quorum=body.selection_quorum,
                 acceptance_days_before=days_before, acceptance_days=call.acceptance_days)
    db.commit()
    return SelectionPolicy(selection_quorum=call.selection_quorum, acceptance_days=call.acceptance_days)


@router.post(
    "/applications/{application_id}/place-acceptance",
    response_model=PlaceAcceptanceOut,
    status_code=201,
    responses={**_ERRORS, 200: {"model": PlaceAcceptanceOut, "description": "Ya estaba aceptada: se devuelve lo existente sin duplicar nada"},
               409: {"description": "No está admitida, renunció, el plazo venció o no tiene cohorte"}},
    summary="Registrar que la persona admitida acepta la plaza y crear su matrícula (solo selección o administración)",
)
def post_place_acceptance(application_id: uuid.UUID, p: CurrentPrincipal, db: DB, response: Response) -> PlaceAcceptanceOut:
    enrollment, decision, created = accept_place(db, p, application_id)
    if not created:
        response.status_code = status.HTTP_200_OK
    return PlaceAcceptanceOut(application_id=application_id, enrollment_id=enrollment.id, cohort_id=enrollment.cohort_id,
                              accepted_at=decision.accepted_at)


@router.post(
    "/applications/{application_id}/place-acceptance-expiry",
    response_model=PlaceExpiryOut,
    status_code=201,
    responses={**_ERRORS, 409: {"description": "No hay una plaza pendiente de aceptar o el plazo aún no ha vencido"}},
    summary="Registrar que venció el plazo para aceptar la plaza: libera la plaza sin admitir a nadie (solo selección o administración)",
)
def post_place_acceptance_expiry(application_id: uuid.UUID, p: CurrentPrincipal, db: DB) -> PlaceExpiryOut:
    withdrawal = expire_offer(db, p, application_id)
    return PlaceExpiryOut(application_id=application_id, cohort_id=withdrawal.cohort_id, expired_at=withdrawal.occurred_at)
