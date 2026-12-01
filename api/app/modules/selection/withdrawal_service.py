"""Resignation before enrollment is formalised, and voluntary withdrawal after it (KAN-164).

Both release the place of an admission and keep the whole history. They are recorded once per application: a repeated
or simultaneous request returns the first record. Nobody is promoted: a person always decides who takes the place.
"""

import uuid

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import ADMISSION_WITHDRAW_PERMISSION, Principal, Scope
from app.core.db import utcnow
from app.core.errors import UserFacingError
from app.modules.admissions.models import Application, ApplicationEvent
from app.modules.catalog.models import Call, Cohort
from app.modules.learning.access import cohort_scope
from app.modules.learning.models import Enrollment
from app.modules.selection.acceptance import admitted_cohort
from app.modules.selection.models import AdmissionWithdrawal
from app.modules.selection.places import release_place, reuse_deadline
from app.modules.selection.withdrawal_schemas import AdmissionWithdrawalWrite, VacancyNotice

# Fixed CRM text: the free-text reason stays in the withdrawal record, never in the history other profiles read.
CRM_TEXT = {
    "renuncia": "Renuncia a la plaza antes de formalizar la matrícula: plaza liberada",
    "baja": "Baja voluntaria de la matrícula: plaza liberada",
}


def withdraw_admission(
    db: Session, actor: Principal, application_id: uuid.UUID, body: AdmissionWithdrawalWrite,
    enrollment_id: uuid.UUID | None = None,
) -> tuple[AdmissionWithdrawal, bool]:
    """Returns the withdrawal of the application and whether this request created it.

    With `enrollment_id`, permission and effect are bound to that enrollment and to no other.
    """
    application, call = _lock_application(db, application_id)
    enrollment = _lock_enrollment(db, application.id, enrollment_id)
    _require_permission(actor, application, call, enrollment)
    existing = db.scalar(select(AdmissionWithdrawal).where(AdmissionWithdrawal.application_id == application.id))
    if existing and enrollment_id not in (None, existing.enrollment_id):
        raise _needs_admission()
    if existing:
        _audit_replay(db, actor, application, existing)
        return existing, False
    cohort_id = _check_can_leave(db, application, enrollment)
    withdrawal = _apply(db, actor, application, enrollment, cohort_id, body.reason)
    release_place(call)
    db.commit()
    return withdrawal, True


def withdraw_enrollment(
    db: Session, actor: Principal, enrollment_id: uuid.UUID, body: AdmissionWithdrawalWrite,
) -> tuple[AdmissionWithdrawal, bool]:
    """Same operation for someone who only knows the enrollment: teachers have no access to applications."""
    row = db.execute(
        select(Enrollment.application_id, Cohort).join(Cohort, Cohort.id == Enrollment.cohort_id)
        .where(Enrollment.id == enrollment_id)
    ).first()
    if not row:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "enrollment_not_found", "No encontramos esta matrícula. Vuelve a la cohorte y ábrela de nuevo.")
    application_id, cohort = row
    if application_id is None:
        if not actor.can(ADMISSION_WITHDRAW_PERMISSION, cohort_scope(cohort)):
            raise _forbidden()
        raise _needs_admission()
    return withdraw_admission(db, actor, application_id, body, enrollment_id)


def _audit_replay(db: Session, actor: Principal, application: Application, withdrawal: AdmissionWithdrawal) -> None:
    """A repeated request returns the stored reason, so reading it leaves a trace. Nothing else changes."""
    audit.record(db, actor, "admission.withdrawal_viewed", "application", str(application.id),
                 codigo=application.codigo, kind=withdrawal.kind)
    db.commit()


def _lock_application(db: Session, application_id: uuid.UUID) -> tuple[Application, Call]:
    """Same lock as an admission decision, so a release and an admission to the last place never overlap."""
    row = db.execute(
        select(Application, Call).join(Call, Call.id == Application.call_id)
        .where(Application.id == application_id).with_for_update(of=(Application, Call))
    ).first()
    if not row:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "application_not_found", "No encontramos esta candidatura. Vuelve a la lista y ábrela de nuevo.")
    return row[0], row[1]


def _lock_enrollment(db: Session, application_id: uuid.UUID, enrollment_id: uuid.UUID | None) -> Enrollment | None:
    """Locked after the application, the same order documentary accreditation uses."""
    query = select(Enrollment).where(Enrollment.application_id == application_id)
    if enrollment_id is not None:
        query = query.where(Enrollment.id == enrollment_id)
    return db.scalar(
        query.order_by(Enrollment.created_at.desc(), Enrollment.id).limit(1)
        .with_for_update().execution_options(populate_existing=True)
    )


def _require_permission(actor: Principal, application: Application, call: Call, enrollment: Enrollment | None) -> None:
    """Teachers are usually scoped to a cohort, so the cohort of the enrollment is part of the scope."""
    scope = Scope(program_id=call.program_id, call_id=call.id, cohort_id=enrollment.cohort_id if enrollment else None)
    is_own_admission = actor.user.person_id is not None and actor.user.person_id == application.person_id
    if is_own_admission or not actor.can(ADMISSION_WITHDRAW_PERMISSION, scope):
        raise _forbidden()


def _forbidden() -> UserFacingError:
    return UserFacingError(
        status.HTTP_403_FORBIDDEN, "no_scope_permission",
        "No tienes permiso para registrar la renuncia o baja de esta persona. "
        "Pídeselo a selección, coordinación, su equipo docente o administración.",
    )


def _needs_admission() -> UserFacingError:
    return UserFacingError(
        status.HTTP_409_CONFLICT, "withdrawal_needs_admission",
        "Solo se registra la renuncia o baja de una persona admitida con su matrícula vinculada a esta candidatura.",
    )


def _check_can_leave(db: Session, application: Application, enrollment: Enrollment | None) -> str:
    """Returns the cohort of the place being released. Before the place is accepted (KAN-49) there is no enrollment
    yet: the person can still resign, and the place comes from the admission decision."""
    if application.stage != "admitida":
        raise _needs_admission()
    if enrollment is None:
        decision = admitted_cohort(db, application.id)
        if decision is None:
            raise _needs_admission()
        return decision.cohort_id
    if enrollment.estado != "activa":
        raise UserFacingError(
            status.HTTP_409_CONFLICT, "enrollment_not_active",
            "Esta matrícula ya no está activa (finalizada o dada de baja), así que no se puede registrar otra salida.",
        )
    return enrollment.cohort_id


def withdrawal_kind(enrollment: Enrollment | None) -> str:
    """PO decision 26/11/2026: formalised means the documentation was accredited at least once, even if revoked later.

    The version starts at 1 and only changes when accreditation is recorded or revoked. Without an enrollment (the place
    was never accepted) it is always a resignation.
    """
    return "baja" if enrollment is not None and enrollment.documentation_version > 1 else "renuncia"


def _apply(db: Session, actor: Principal, application: Application, enrollment: Enrollment | None, cohort_id: str,
           reason: str) -> AdmissionWithdrawal:
    now = utcnow()
    kind = withdrawal_kind(enrollment)
    # In both cases academic access ends. A resignation also cancels the admission of the application.
    if enrollment is not None:
        enrollment.estado = "baja_voluntaria"
    from_stage = application.stage
    if kind == "renuncia":
        application.stage = "retirada"
    application.updated_at = now
    withdrawal = AdmissionWithdrawal(
        application_id=application.id, enrollment_id=enrollment.id if enrollment else None, cohort_id=cohort_id,
        kind=kind, reason=reason, actor_user_id=actor.user.id, occurred_at=now,
    )
    db.add(withdrawal)
    db.add(ApplicationEvent(
        application_id=application.id, tipo="cambio_etapa" if application.stage != from_stage else "nota",
        resumen=CRM_TEXT[kind], actor_user_id=actor.user.id, occurred_at=now,
    ))
    db.flush()
    audit.record(
        db, actor, "admission.withdrawn", "application", str(application.id),
        codigo=application.codigo, kind=kind, cohort_id=cohort_id, from_stage=from_stage, to_stage=application.stage,
    )
    return withdrawal


def vacancy_notices(db: Session, call: Call) -> list[VacancyNotice]:
    """Releases of a call, oldest first. Derived from the records, so repeating a request cannot duplicate a notice."""
    rows = db.execute(
        select(AdmissionWithdrawal, Application.codigo, Cohort)
        .join(Application, Application.id == AdmissionWithdrawal.application_id)
        .join(Cohort, Cohort.id == AdmissionWithdrawal.cohort_id)
        .where(Application.call_id == call.id)
        .order_by(AdmissionWithdrawal.occurred_at, AdmissionWithdrawal.id)
    ).all()
    return [
        VacancyNotice(
            application_id=withdrawal.application_id, codigo=codigo, cohort_id=withdrawal.cohort_id, kind=withdrawal.kind,
            occurred_at=withdrawal.occurred_at, reusable_until=reuse_deadline(call, cohort),
        )
        for withdrawal, codigo, cohort in rows
    ]
