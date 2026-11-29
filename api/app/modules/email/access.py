"""Scoped notification creation; no arbitrary recipient addresses."""
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import Principal
from app.core.config import settings
from app.core.errors import UserFacingError
from app.modules.catalog.models import Cohort
from app.modules.email.models import EmailOutbox
from app.modules.email.service import enqueue
from app.modules.email.templates import academic_notification
from app.modules.identity.models import Person, RoleAssignment, User
from app.modules.learning.access import cohort_scope, require_cohort
from app.modules.learning.models import Enrollment

EMAIL_SEND_PERMISSION = "email.send"


def enqueue_academic_notification(
    db: Session, principal: Principal, *, cohort_id: str, enrollment_id: UUID,
    idempotency_key: str, topic: str, available_at: datetime,
) -> UUID:
    require_cohort(db, principal, EMAIL_SEND_PERMISSION, cohort_id)
    enrollment = db.get(Enrollment, enrollment_id)
    if enrollment is None or enrollment.cohort_id != cohort_id or enrollment.estado != "activa":
        raise UserFacingError(404, "enrollment_not_found", "No encontramos una matrícula activa en esta cohorte.")
    person = db.get(Person, enrollment.person_id)
    if person is None:
        raise UserFacingError(404, "recipient_not_found", "No encontramos el destinatario.")
    policy = settings.email_notification_policy
    topic_code = topic if policy is not None else None
    if policy is not None and topic not in policy.topics:
        raise UserFacingError(422, "email_topic_not_allowed", "Selecciona un tema autorizado.")
    rendered = academic_notification(topic=policy.topics[topic] if policy else topic)
    message_id = enqueue(
        db, idempotency_key=idempotency_key, cohort_id=cohort_id,
        created_by=principal.user.id, recipient=person.email, enrollment_id=enrollment.id,
        rendered=rendered, available_at=available_at, topic_code=topic_code, policy=policy,
    )
    metadata = {"topic_code": topic_code} if topic_code else {}
    audit.record(db, principal, "email.enqueue_requested", "email_outbox", str(message_id),
                 cohort_id=cohort_id, **metadata)
    return message_id


def may_deliver(db: Session, item: EmailOutbox) -> bool:
    """Revalidate the original enrollment, address and sender immediately before SMTP."""
    if item.enrollment_id is None:
        return False
    enrollment = db.get(Enrollment, item.enrollment_id)
    if enrollment is None or enrollment.cohort_id != item.cohort_id or enrollment.estado != "activa":
        return False
    person = db.get(Person, enrollment.person_id)
    if person is None or person.email != item.recipient:
        return False

    sender = db.get(User, item.created_by)
    if sender is None or not sender.is_active:
        return False
    assignments = list(db.scalars(select(RoleAssignment).where(
        RoleAssignment.user_id == sender.id, RoleAssignment.revoked_at.is_(None),
    )))
    cohort = db.get(Cohort, item.cohort_id)
    return cohort is not None and Principal(user=sender, assignments=assignments).can(
        EMAIL_SEND_PERMISSION, cohort_scope(cohort),
    )


def list_notification_recipients(db: Session, principal: Principal, *, cohort_id: str):
    require_cohort(db, principal, EMAIL_SEND_PERMISSION, cohort_id)
    return db.execute(
        select(Enrollment.id.label("enrollment_id"), Person.display_name)
        .join(Person, Person.id == Enrollment.person_id)
        .where(Enrollment.cohort_id == cohort_id, Enrollment.estado == "activa")
        .order_by(Person.display_name, Enrollment.id)
    ).all()


@dataclass(frozen=True)
class NotificationHistoryItem:
    message_id: UUID
    status: str
    attempts: int
    created_at: datetime
    available_at: datetime
    sent_at: datetime | None


def list_notification_history(
    db: Session, principal: Principal, *, cohort_id: str, limit: int = 50,
) -> list[NotificationHistoryItem]:
    """Return delivery metadata for the caller's own requests in an authorized cohort."""
    require_cohort(db, principal, EMAIL_SEND_PERMISSION, cohort_id)
    if not 1 <= limit <= 100:
        raise ValueError("Invalid history limit")
    statement = (
        _notification_metadata(cohort_id, principal.user.id)
        .order_by(EmailOutbox.created_at.desc(), EmailOutbox.id.desc())
        .limit(limit)
    )
    return [NotificationHistoryItem(*row) for row in db.execute(statement)]


def _notification_metadata(cohort_id: str, sender_id: UUID):
    return select(
        EmailOutbox.id, EmailOutbox.status, EmailOutbox.attempts,
        EmailOutbox.created_at, EmailOutbox.available_at, EmailOutbox.sent_at,
    ).where(EmailOutbox.cohort_id == cohort_id, EmailOutbox.created_by == sender_id)


def recover_notification(
    db: Session, principal: Principal, *, cohort_id: str, reference: str,
) -> NotificationHistoryItem:
    """Read the original request without attempting to enqueue it again."""
    require_cohort(db, principal, EMAIL_SEND_PERMISSION, cohort_id)
    statement = _notification_metadata(cohort_id, principal.user.id).where(
        EmailOutbox.idempotency_key == reference,
    )
    row = db.execute(statement).one_or_none()
    if row is None:
        raise UserFacingError(404, "email_not_found", "No encontramos una solicitud con esa referencia en esta cohorte.")
    return NotificationHistoryItem(*row)


def cancel_notification(db: Session, principal: Principal, *, cohort_id: str, message_id: UUID) -> None:
    """Cancel only the caller's pending notification, serialized against worker claims."""
    require_cohort(db, principal, EMAIL_SEND_PERMISSION, cohort_id)
    item = db.scalars(select(EmailOutbox).where(
        EmailOutbox.id == message_id, EmailOutbox.cohort_id == cohort_id,
        EmailOutbox.created_by == principal.user.id,
    ).with_for_update()).one_or_none()
    if item is None:
        raise UserFacingError(404, "email_not_found", "No encontramos la notificación.")
    if item.status == "cancelled":
        return
    if item.status != "pending":
        raise UserFacingError(409, "email_not_pending", "La notificación ya no está pendiente.")
    item.status = "cancelled"
    audit.record(db, principal, "email.cancelled", "email_outbox", str(message_id), cohort_id=cohort_id)
    db.flush()
