"""Internal enqueue primitive; caller must authorize cohort, actor and recipient."""
from datetime import UTC, datetime, timedelta
from email.headerregistry import Address
from uuid import UUID, uuid4

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import EmailNotificationPolicy
from app.core.db import utcnow
from app.core.errors import UserFacingError
from app.modules.email.models import EmailOutbox
from app.modules.email.templates import RenderedEmail
from app.modules.identity.models import User
from app.modules.learning.models import Enrollment


def enqueue(
    db: Session, *, idempotency_key: str, cohort_id: str, created_by: UUID,
    recipient: str, rendered: RenderedEmail, available_at: datetime, enrollment_id: UUID | None = None,
    topic_code: str | None = None, policy: EmailNotificationPolicy | None = None,
) -> UUID:
    """Persist a trusted rendered message; caller owns transaction and authorization."""
    if not idempotency_key.strip() or len(idempotency_key) > 128:
        raise ValueError("Invalid idempotency key")
    if available_at.utcoffset() is None:
        raise ValueError("Timezone-aware schedule required")
    if len(recipient) > 320 or any(c in recipient for c in "\r\n"):
        raise ValueError("Invalid recipient")
    address = Address(addr_spec=recipient)
    if not address.username or not address.domain:
        raise ValueError("Invalid recipient")
    if not rendered.subject.strip() or len(rendered.subject) > 200 or any(c in rendered.subject for c in "\r\n"):
        raise ValueError("Invalid subject")
    if any(not body.strip() or len(body.encode("utf-8")) > 100000 for body in (rendered.text, rendered.html)):
        raise ValueError("Invalid message body")
    values = dict(
        idempotency_key=idempotency_key, cohort_id=cohort_id, created_by=created_by,
        enrollment_id=enrollment_id, topic_code=topic_code, recipient=recipient, subject=rendered.subject, text_body=rendered.text,
        html_body=rendered.html,
    )
    existing_query = select(EmailOutbox).where(
        EmailOutbox.created_by == created_by, EmailOutbox.idempotency_key == idempotency_key,
    )
    now = utcnow()
    if policy is not None:
        if enrollment_id is None or topic_code not in policy.topics:
            raise ValueError("An approved topic and enrollment are required")
        # Serialize new sends across both quota dimensions, in the same order for every caller.
        db.execute(select(User.id).where(User.id == created_by).with_for_update()).scalar_one()
        current_enrollment = db.execute(select(Enrollment.id).where(
            Enrollment.id == enrollment_id, Enrollment.cohort_id == cohort_id, Enrollment.estado == "activa",
        ).with_for_update()).scalar_one_or_none()
        if current_enrollment is None:
            raise UserFacingError(404, "enrollment_not_found", "No encontramos una matrícula activa en esta cohorte.")
        existing = db.scalars(existing_query).one_or_none()
        if existing is not None:
            return match_existing(existing, available_at, values)
        now = utcnow()
        enforce_limits(db, policy, created_by, enrollment_id, available_at, now)

    statement = (
        insert(EmailOutbox)
        .values(**values, available_at=available_at, requested_available_at=available_at,
                id=uuid4(), status="pending", attempts=0, created_at=now)
        .on_conflict_do_nothing(constraint="uq_email_outbox_sender_key")
        .returning(EmailOutbox.id)
    )
    inserted = db.execute(statement).scalar_one_or_none()
    if inserted is not None:
        return inserted
    return match_existing(db.scalars(existing_query).one(), available_at, values)


def match_existing(existing: EmailOutbox, available_at: datetime, values: dict) -> UUID:
    original_schedule = existing.requested_available_at or existing.available_at
    if original_schedule != available_at or any(getattr(existing, key) != value for key, value in values.items()):
        raise ValueError("Idempotency key conflict")
    return existing.id


def enforce_limits(db: Session, policy: EmailNotificationPolicy, sender_id: UUID,
                   enrollment_id: UUID, available_at: datetime, now: datetime) -> None:
    if (available_at < now - timedelta(seconds=policy.past_tolerance_seconds)
        or available_at > now + timedelta(minutes=policy.max_advance_minutes)):
        raise UserFacingError(422, "email_schedule_outside_window", "La fecha está fuera de la ventana autorizada.")
    day = now.astimezone(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    count = select(func.count()).select_from(EmailOutbox).where(EmailOutbox.created_at >= day)
    if (db.scalar(count.where(EmailOutbox.created_by == sender_id)) >= policy.sender_daily_limit
        or db.scalar(count.where(EmailOutbox.enrollment_id == enrollment_id)) >= policy.enrollment_daily_limit):
        raise UserFacingError(429, "email_daily_limit", "Se alcanzó el límite diario de avisos.")
