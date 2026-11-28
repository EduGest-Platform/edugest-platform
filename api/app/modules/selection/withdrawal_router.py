import uuid

from fastapi import APIRouter, Path, Response, status
from sqlalchemy import select

from app.core import audit
from app.core.authz import SEAT_REUSE_POLICY_PERMISSION, Principal, Scope
from app.core.deps import DB, CurrentPrincipal
from app.core.errors import UserFacingError
from app.modules.catalog.models import Call
from app.modules.identity.models import User
from app.modules.selection.models import AdmissionWithdrawal
from app.modules.selection.withdrawal_schemas import (
    AdmissionWithdrawalOut, AdmissionWithdrawalWrite, EnrollmentWithdrawalOut, SeatReusePolicy,
)
from app.modules.selection.withdrawal_service import withdraw_admission, withdraw_enrollment

router = APIRouter(tags=["selection"])

_ERRORS = {403: {"description": "Sin permiso sobre el ámbito"}, 404: {"description": "No encontrado"}}


def _withdrawal_responses(model: type) -> dict:
    return {
        200: {"model": model, "description": "Ya estaba registrada: se devuelve la primera sin cambiar la salida"},
        **_ERRORS,
        409: {"description": "No hay una admisión con matrícula activa que se pueda dar de baja"},
    }


@router.post(
    "/applications/{application_id}/admission-withdrawals",
    response_model=AdmissionWithdrawalOut,
    status_code=201,
    responses=_withdrawal_responses(AdmissionWithdrawalOut),
    summary="Registrar la renuncia (antes de formalizar la matrícula) o la baja voluntaria de una persona admitida. Libera su plaza; no promueve a nadie",
)
def post_admission_withdrawal(
    application_id: uuid.UUID, body: AdmissionWithdrawalWrite, p: CurrentPrincipal, db: DB, response: Response,
) -> AdmissionWithdrawalOut:
    withdrawal, created = withdraw_admission(db, p, application_id, body)
    _mark_replay(response, created)
    return AdmissionWithdrawalOut(application_id=withdrawal.application_id, **_enrollment_view(db, withdrawal))


@router.post(
    "/enrollments/{enrollment_id}/admission-withdrawals",
    response_model=EnrollmentWithdrawalOut,
    status_code=201,
    responses=_withdrawal_responses(EnrollmentWithdrawalOut),
    summary="Registrar la renuncia o baja desde la matrícula, para el equipo docente de la cohorte. No da acceso al expediente",
)
def post_enrollment_withdrawal(
    enrollment_id: uuid.UUID, body: AdmissionWithdrawalWrite, p: CurrentPrincipal, db: DB, response: Response,
) -> EnrollmentWithdrawalOut:
    withdrawal, created = withdraw_enrollment(db, p, enrollment_id, body)
    _mark_replay(response, created)
    return EnrollmentWithdrawalOut(**_enrollment_view(db, withdrawal))


def _mark_replay(response: Response, created: bool) -> None:
    if not created:
        response.status_code = status.HTTP_200_OK


def _enrollment_view(db: DB, withdrawal: AdmissionWithdrawal) -> dict:
    actor = db.get(User, withdrawal.actor_user_id)
    return dict(
        id=withdrawal.id, enrollment_id=withdrawal.enrollment_id, cohort_id=withdrawal.cohort_id, kind=withdrawal.kind,
        reason=withdrawal.reason, actor=actor.display_name if actor else None, occurred_at=withdrawal.occurred_at,
    )


def _require_reuse_policy_access(actor: Principal, call: Call | None) -> Call:
    if not call:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "call_not_found", "No encontramos esta convocatoria. Vuelve a la lista de convocatorias.")
    if not actor.can(SEAT_REUSE_POLICY_PERMISSION, Scope(program_id=call.program_id, call_id=call.id)):
        raise UserFacingError(
            status.HTTP_403_FORBIDDEN, "no_policy_permission",
            "Solo captación, selección, coordinación o administración de esta convocatoria pueden consultar o cambiar "
            "el plazo para ocupar plazas liberadas.",
        )
    return call


@router.get("/calls/{call_id}/seat-reuse-policy", response_model=SeatReusePolicy, responses=_ERRORS,
            summary="Plazo de la convocatoria para ocupar plazas liberadas por renuncias o bajas")
def get_seat_reuse_policy(p: CurrentPrincipal, db: DB, call_id: str = Path(max_length=30)) -> SeatReusePolicy:
    call = _require_reuse_policy_access(p, db.get(Call, call_id))
    return SeatReusePolicy(seat_reuse_months=call.seat_reuse_months)


@router.put("/calls/{call_id}/seat-reuse-policy", response_model=SeatReusePolicy, responses=_ERRORS,
            summary="Cambiar el plazo para ocupar plazas liberadas (captación, selección, coordinación o administración; auditado)")
def put_seat_reuse_policy(body: SeatReusePolicy, p: CurrentPrincipal, db: DB, call_id: str = Path(max_length=30)) -> SeatReusePolicy:
    _require_reuse_policy_access(p, db.get(Call, call_id))  # before locking: a refused request never holds up admissions
    # Serialized with admission votes, which lock the call: a vote never reads a half-changed deadline.
    call = db.scalar(select(Call).where(Call.id == call_id).with_for_update().execution_options(populate_existing=True))
    before = call.seat_reuse_months
    call.seat_reuse_months = body.seat_reuse_months
    audit.record(db, p, "call.seat_reuse_policy_updated", "call", call.id,
                 seat_reuse_months_before=before, seat_reuse_months=body.seat_reuse_months)
    db.commit()
    return body
