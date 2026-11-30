"""Authenticated notification requests; delivery remains asynchronous."""
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from app.core.config import settings
from app.core.deps import CurrentPrincipal, DB
from app.core.errors import UserFacingError
from app.modules.email.access import (
    EMAIL_SEND_PERMISSION, cancel_notification, enqueue_academic_notification, list_notification_history,
    list_notification_recipients, recover_notification,
)

from app.modules.learning.access import require_cohort

router = APIRouter(tags=["email"])


class AcademicNotificationIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enrollment_id: UUID
    idempotency_key: str = Field(min_length=1, max_length=128)
    topic: str = Field(min_length=1, max_length=120)
    available_at: AwareDatetime


class NotificationAcceptedOut(BaseModel):
    message_id: UUID


@router.post("/cohorts/{cohort_id}/email/notifications",
             response_model=NotificationAcceptedOut, status_code=202)
def request_academic_notification(
    cohort_id: str, body: AcademicNotificationIn, p: CurrentPrincipal, db: DB,
):
    if not settings.email_enabled:
        raise UserFacingError(404, "email_disabled", "Integración no disponible.")
    try:
        message_id = enqueue_academic_notification(
            db, p, cohort_id=cohort_id, enrollment_id=body.enrollment_id,
            idempotency_key=body.idempotency_key, topic=body.topic,
            available_at=body.available_at,
        )
        db.commit()
    except ValueError:
        db.rollback()
        raise UserFacingError(422, "email_invalid_request",
                              "Solicitud de notificación no válida.") from None
    return NotificationAcceptedOut(message_id=message_id)


class NotificationRecipientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    enrollment_id: UUID
    display_name: str


@router.get("/cohorts/{cohort_id}/email/recipients", response_model=list[NotificationRecipientOut])
def notification_recipients(cohort_id: str, p: CurrentPrincipal, db: DB):
    if not settings.email_enabled:
        raise UserFacingError(404, "email_disabled", "Integración no disponible.")
    return list_notification_recipients(db, p, cohort_id=cohort_id)


@router.get("/cohorts/{cohort_id}/email/topics", response_model=dict[str, str])
def notification_topics(cohort_id: str, p: CurrentPrincipal, db: DB):
    if not settings.email_enabled:
        raise UserFacingError(404, "email_disabled", "Integración no disponible.")
    require_cohort(db, p, EMAIL_SEND_PERMISSION, cohort_id)
    policy = settings.email_notification_policy
    return policy.topics if policy else {}


class NotificationHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    message_id: UUID
    status: str
    attempts: int
    created_at: datetime
    available_at: datetime
    sent_at: datetime | None


@router.get("/cohorts/{cohort_id}/email/notifications",
            response_model=list[NotificationHistoryOut])
def notification_history(cohort_id: str, p: CurrentPrincipal, db: DB):
    return list_notification_history(db, p, cohort_id=cohort_id)


class NotificationRecoveryIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reference: str = Field(min_length=1, max_length=128)


@router.post("/cohorts/{cohort_id}/email/notifications/recover", response_model=NotificationHistoryOut,
             responses={404: {"description": "No request with this reference for the current sender and cohort"}})
def notification_recovery(cohort_id: str, body: NotificationRecoveryIn, p: CurrentPrincipal, db: DB):
    return recover_notification(db, p, cohort_id=cohort_id, reference=body.reference)


@router.post("/cohorts/{cohort_id}/email/notifications/{message_id}/cancel",
             response_model=NotificationAcceptedOut)
def cancel_academic_notification(cohort_id: str, message_id: UUID, p: CurrentPrincipal, db: DB):
    cancel_notification(db, p, cohort_id=cohort_id, message_id=message_id)
    db.commit()
    return NotificationAcceptedOut(message_id=message_id)
