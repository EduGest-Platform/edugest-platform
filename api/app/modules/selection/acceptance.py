"""KAN-49 (PO 01/12/2026): an admitted person accepts the place before the enrollment exists.

The admission takes the place. Selection or administration then records that the person accepted it, and only that
creates the enrollment, once, for the same person, application and cohort. Without it there is no coder access.
"""

import uuid

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import PLACE_ACCEPT_PERMISSION, Principal, Scope
from app.core.db import utcnow
from app.core.errors import UserFacingError
from app.modules.admissions.models import Application, ApplicationEvent
from app.modules.catalog.models import Call
from app.modules.learning.models import Enrollment
from app.modules.selection.models import AdmissionWithdrawal, SelectionDecision
from app.modules.selection.places import release_place

CRM_TEXT = "Plaza aceptada: matrícula creada en la cohorte {cohort}"
EXPIRY_REASON = "Plazo de aceptación vencido sin respuesta"
EXPIRY_CRM_TEXT = "Plazo de aceptación vencido: plaza liberada"


def admitted_cohort(db: Session, application_id: uuid.UUID) -> SelectionDecision | None:
    """The decision that admitted the application into a cohort (the latest one, after a waiting-list promotion)."""
    return db.scalar(
        select(SelectionDecision)
        .where(SelectionDecision.application_id == application_id, SelectionDecision.decision == "admitida",
               SelectionDecision.cohort_id.is_not(None))
        .order_by(SelectionDecision.occurred_at.desc()).limit(1)
    )


def enrollment_of(db: Session, application_id: uuid.UUID) -> Enrollment | None:
    return db.scalar(select(Enrollment).where(Enrollment.application_id == application_id)
                     .order_by(Enrollment.created_at.desc()).limit(1))


def awaiting_acceptance(db: Session, application: Application) -> bool:
    """Admitted into a cohort and the admission has no enrollment linked yet: the place was never accepted."""
    decision = admitted_cohort(db, application.id) if application.stage == "admitida" else None
    return decision is not None and decision.enrollment_id is None


def place_state(db: Session, application: Application) -> str | None:
    """What the record shows after an admission: «pendiente_aceptacion», «aceptada», or nothing."""
    if application.stage != "admitida" or admitted_cohort(db, application.id) is None:
        return None
    return "pendiente_aceptacion" if awaiting_acceptance(db, application) else "aceptada"


def place_deadline(db: Session, application: Application):
    """The deadline of a place offer that is still waiting for an answer."""
    return admitted_cohort(db, application.id).acceptance_deadline if awaiting_acceptance(db, application) else None


def accepted_enrollment(db: Session, application: Application) -> Enrollment | None:
    """The enrollment created when the place was accepted, while the place stays accepted."""
    if place_state(db, application) != "aceptada":
        return None
    decision = admitted_cohort(db, application.id)
    return db.get(Enrollment, decision.enrollment_id) if decision and decision.enrollment_id else None


def is_formalised(enrollment: Enrollment | None) -> bool:
    """KAN-49 (PO 01/12/2026): the enrollment is formalised only when the place was accepted AND the documentation is
    accredited. Creating the enrollment never accredits anything: it always starts «pending»."""
    return enrollment is not None and enrollment.estado == "activa" and enrollment.documentation_state == "accredited"


def accept_place(db: Session, actor: Principal, application_id: uuid.UUID) -> tuple[Enrollment, SelectionDecision, bool]:
    """Returns the enrollment, the admission decision and whether this request created it.

    A repeated request (a retry, or two people at once: the application and the call are locked) returns what already
    exists and writes nothing. 409 only for states that really do not allow accepting.
    """
    application, call = _lock(db, application_id)
    _require_permission(actor, call)
    decision = admitted_cohort(db, application.id) if application.stage == "admitida" else None
    if decision is not None and decision.enrollment_id is not None:
        enrollment = db.get(Enrollment, decision.enrollment_id)
        if enrollment is not None:
            return enrollment, decision, False
    if application.stage != "admitida":
        withdrawn = db.scalar(select(AdmissionWithdrawal.kind).where(AdmissionWithdrawal.application_id == application.id))
        if withdrawn == "vencida":
            raise _conflict("acceptance_expired", "El plazo para aceptar la plaza venció y la plaza se liberó.")
        if withdrawn:
            raise _conflict("place_withdrawn", "Esta persona ya renunció a la plaza.")
        raise _conflict("acceptance_needs_admission", "Solo se acepta la plaza de una persona admitida.")
    if decision is None:
        raise _conflict("acceptance_needs_cohort", "La admisión no tiene cohorte asignada. Revisa la decisión de selección.")
    now = utcnow()
    if is_overdue(decision, now):
        raise _conflict("acceptance_expired",
                        "El plazo para aceptar la plaza ha vencido. Registra el vencimiento para liberar la plaza.")
    if db.scalar(select(Enrollment.id).where(Enrollment.person_id == application.person_id,
                                             Enrollment.cohort_id == decision.cohort_id)):
        raise _conflict("already_enrolled_in_cohort", "Esta persona ya tiene una matrícula en esa cohorte.")

    enrollment = Enrollment(person_id=application.person_id, cohort_id=decision.cohort_id, application_id=application.id,
                            estado="activa")
    db.add(enrollment)
    db.flush()
    decision.enrollment_id, decision.accepted_at, decision.accepted_by_user_id = enrollment.id, now, actor.user.id
    application.updated_at = now
    db.add(ApplicationEvent(application_id=application.id, tipo="nota", resumen=CRM_TEXT.format(cohort=decision.cohort_id),
                            actor_user_id=actor.user.id, occurred_at=now))
    audit.record(db, actor, "admission.place_accepted", "application", str(application.id),
                 codigo=application.codigo, cohort_id=decision.cohort_id, enrollment_id=str(enrollment.id))
    db.commit()
    return enrollment, decision, True


def is_overdue(decision: SelectionDecision, now=None) -> bool:
    return decision.acceptance_deadline is not None and (now or utcnow()) > decision.acceptance_deadline


def expire_offer(db: Session, actor: Principal, application_id: uuid.UUID) -> AdmissionWithdrawal:
    """The deadline passed without an answer: record it and release the place. The record stays; nobody is promoted."""
    application, call = _lock(db, application_id)
    _require_permission(actor, call)
    existing = db.scalar(select(AdmissionWithdrawal).where(AdmissionWithdrawal.application_id == application.id))
    if existing is not None and existing.kind == "vencida":
        return existing
    if not awaiting_acceptance(db, application):
        raise _conflict("offer_not_pending", "Solo se registra el vencimiento de una plaza admitida que aún no se ha aceptado.")
    decision = admitted_cohort(db, application.id)
    now = utcnow()
    if not is_overdue(decision, now):
        raise _conflict("offer_not_expired", "El plazo para aceptar la plaza todavía no ha vencido.")
    withdrawal = AdmissionWithdrawal(application_id=application.id, enrollment_id=None, cohort_id=decision.cohort_id,
                                     kind="vencida", reason=EXPIRY_REASON, actor_user_id=actor.user.id, occurred_at=now)
    db.add(withdrawal)
    from_stage, application.stage, application.updated_at = application.stage, "retirada", now
    db.add(ApplicationEvent(application_id=application.id, tipo="cambio_etapa", resumen=EXPIRY_CRM_TEXT,
                            actor_user_id=actor.user.id, occurred_at=now))
    release_place(call)
    db.flush()
    audit.record(db, actor, "admission.offer_expired", "application", str(application.id), codigo=application.codigo,
                 cohort_id=decision.cohort_id, from_stage=from_stage, to_stage=application.stage)
    db.commit()
    return withdrawal


def _require_permission(actor: Principal, call: Call) -> None:
    if not actor.can(PLACE_ACCEPT_PERMISSION, Scope(program_id=call.program_id, call_id=call.id)):
        raise UserFacingError(status.HTTP_403_FORBIDDEN, "no_scope_permission",
                              "Solo selección o administración pueden registrar la aceptación o el vencimiento de la plaza.")


def _lock(db: Session, application_id: uuid.UUID) -> tuple[Application, Call]:
    """Same lock order as a decision or a withdrawal, so they never overlap."""
    row = db.execute(
        select(Application, Call).join(Call, Call.id == Application.call_id)
        .where(Application.id == application_id).with_for_update(of=(Application, Call))
    ).first()
    if not row:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "application_not_found",
                              "No encontramos esta candidatura. Vuelve a la lista y ábrela de nuevo.")
    return row[0], row[1]


def _conflict(code: str, message: str) -> UserFacingError:
    return UserFacingError(status.HTTP_409_CONFLICT, code, message)
