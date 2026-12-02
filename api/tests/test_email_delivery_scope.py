from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.core.db import utcnow
from app.modules.email import scheduler, worker
from app.modules.email.access import may_deliver
from app.modules.email.models import EmailOutbox
from app.modules.email.service import enqueue
from app.modules.email.templates import RenderedEmail
from app.modules.identity.models import Person, RoleAssignment, User
from app.modules.learning.models import Enrollment
from tests.conftest import ADMIN, DOCENTE, login


@pytest.fixture
def delivery(db):
    sender = db.scalar(select(User).where(User.email == DOCENTE))
    enrollment = db.scalar(select(Enrollment).where(
        Enrollment.cohort_id == "COH-IA", Enrollment.estado == "activa",
    ))
    person = db.get(Person, enrollment.person_id)
    item = SimpleNamespace(enrollment_id=enrollment.id, cohort_id=enrollment.cohort_id,
                           recipient=person.email, created_by=sender.id)
    return item, enrollment, person, sender


@pytest.mark.parametrize("change", [None, "legacy", "withdrawn", "address", "inactive_sender", "revoked_scope"])
def test_delivery_checks_current_eligibility(db, delivery, change):
    item, enrollment, person, sender = delivery
    if change == "legacy":
        item.enrollment_id = None
    elif change == "withdrawn":
        enrollment.estado = "baja_voluntaria"
    elif change == "address":
        person.email = "changed-address@example.test"
    elif change == "inactive_sender":
        sender.is_active = False
    elif change == "revoked_scope":
        assignment = db.scalar(select(RoleAssignment).where(
            RoleAssignment.user_id == sender.id, RoleAssignment.scope_id == enrollment.cohort_id,
        ))
        assignment.revoked_at = utcnow()
    db.flush()
    assert may_deliver(db, item) is (change is None)


def test_idempotency_keys_are_independent_per_sender(db, delivery):
    item, _, _, sender = delivery
    admin = db.scalar(select(User).where(User.email == ADMIN))
    payload = dict(idempotency_key="same-synthetic-reference", cohort_id=item.cohort_id,
                   enrollment_id=item.enrollment_id, recipient=item.recipient,
                   rendered=RenderedEmail("Aviso", "Texto", "<p>Texto</p>"), available_at=utcnow())
    first = enqueue(db, created_by=sender.id, **payload)
    second = enqueue(db, created_by=admin.id, **payload)
    assert first != second
    assert enqueue(db, created_by=sender.id, **payload) == first
    assert enqueue(db, created_by=admin.id, **payload) == second


@pytest.mark.parametrize("withdrawn_before_due", [False, True])
def test_scheduled_api_notification_rechecks_eligibility_at_delivery(client, db, delivery, monkeypatch, withdrawn_before_due):
    item, enrollment, _, _ = delivery
    now = utcnow()
    due_at = now + timedelta(minutes=5)
    monkeypatch.setattr(settings, "email_enabled", True)
    monkeypatch.setattr(settings, "email_delivery_enabled", True)
    monkeypatch.setattr(settings, "email_notification_policy", None)
    monkeypatch.setattr(scheduler, "utcnow", lambda: now)
    monkeypatch.setattr(worker, "utcnow", lambda: now)
    send = Mock()
    monkeypatch.setattr(worker, "send_email", send)

    path = f"/api/v1/cohorts/{item.cohort_id}/email/notifications"
    headers = login(client, DOCENTE)
    payload = {
        "enrollment_id": str(enrollment.id),
        "idempotency_key": "synthetic-scheduled-notification",
        "topic": "Aviso sintético",
        "available_at": due_at.isoformat(),
    }
    accepted = client.post(path, headers=headers, json=payload)
    replay = client.post(path, headers=headers, json=payload)
    assert accepted.status_code == replay.status_code == 202
    assert accepted.json() == replay.json()
    assert scheduler.run_cycle(settings) == 0
    send.assert_not_called()

    if withdrawn_before_due:
        enrollment.estado = "baja_voluntaria"
        db.commit()
    now = due_at
    assert scheduler.run_cycle(settings) == 1
    assert scheduler.run_cycle(settings) == 0

    response = client.get(path, headers=headers)
    assert response.status_code == 200
    history, = response.json()
    assert history["message_id"] == accepted.json()["message_id"]
    if withdrawn_before_due:
        send.assert_not_called()
        assert (history["status"], history["attempts"], history["sent_at"]) == ("cancelled", 0, None)
    else:
        send.assert_called_once()
        assert send.call_args.kwargs["recipient"] == item.recipient
        assert (history["status"], history["attempts"]) == ("sent", 1)
        assert history["sent_at"] is not None


def test_recovery_from_a_new_session_reads_only_the_senders_original_request(client, db, delivery):
    item, _, _, sender = delivery
    admin = db.scalar(select(User).where(User.email == ADMIN))
    original = login(client, DOCENTE)
    reference = str(uuid4())
    message_id = enqueue(
        db, idempotency_key=reference, cohort_id=item.cohort_id,
        enrollment_id=item.enrollment_id, recipient=item.recipient, created_by=sender.id,
        rendered=RenderedEmail("Synthetic subject", "Synthetic text", "<p>Synthetic text</p>"),
        available_at=utcnow(),
    )
    db.add(RoleAssignment(user_id=admin.id, role="docente", scope_type="cohort", scope_id=item.cohort_id))
    db.commit()

    new_session = login(client, DOCENTE)
    assert original != new_session
    path = f"/api/v1/cohorts/{item.cohort_id}/email/notifications/recover"
    response = client.post(path, headers=new_session, json={"reference": reference})
    assert response.status_code == 200, response.text
    data = response.json()
    assert set(data) == {"message_id", "status", "attempts", "created_at", "available_at", "sent_at"}
    assert (data["message_id"], data["status"], data["attempts"]) == (str(message_id), "pending", 0)
    other_sender = client.post(path, headers=login(client, ADMIN), json={"reference": reference})
    assert other_sender.status_code == 404 and other_sender.json()["code"] == "email_not_found"
    outside = client.post(path.replace(item.cohort_id, "COH-IA-2027A"), headers=new_session, json={"reference": reference})
    assert outside.status_code == 403
    assert db.scalars(select(EmailOutbox.id)).all() == [message_id]


def test_configured_policy_preserves_exact_recovery_and_enforces_limits(db, delivery, monkeypatch):
    from datetime import UTC, datetime, timedelta

    from app.core.config import EmailNotificationPolicy
    from app.core.errors import UserFacingError
    from app.modules.email import service

    item, _, _, sender = delivery
    admin = db.scalar(select(User).where(User.email == ADMIN))
    now = datetime(2026, 11, 28, 12, tzinfo=UTC)
    clock = [now]
    monkeypatch.setattr(service, "utcnow", lambda: clock[0])
    policy = EmailNotificationPolicy(topics={"academic": "Aviso sintético"}, sender_daily_limit=1,
                                     enrollment_daily_limit=1, max_advance_minutes=10, past_tolerance_seconds=60)
    payload = dict(cohort_id=item.cohort_id, enrollment_id=item.enrollment_id,
                   recipient=item.recipient, rendered=RenderedEmail("Aviso", "Texto", "<p>Texto</p>"),
                   topic_code="academic", policy=policy)
    with pytest.raises(UserFacingError) as error:
        enqueue(db, created_by=sender.id, idempotency_key="future", available_at=now + timedelta(minutes=11), **payload)
    assert error.value.status_code == 422
    with pytest.raises(UserFacingError) as error:
        enqueue(db, created_by=sender.id, idempotency_key="past", available_at=now - timedelta(seconds=61), **payload)
    assert error.value.status_code == 422

    first = enqueue(db, created_by=sender.id, idempotency_key="first", available_at=now, **payload)
    clock[0] = now + timedelta(minutes=2)
    assert enqueue(db, created_by=sender.id, idempotency_key="first", available_at=now, **payload) == first

    for actor in (sender, admin):
        with pytest.raises(UserFacingError) as error:
            enqueue(db, created_by=actor.id, idempotency_key="second", available_at=clock[0], **payload)
        assert error.value.status_code == 429
