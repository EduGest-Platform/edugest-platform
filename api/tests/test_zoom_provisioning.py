"""Exercise committed provisioning intent across independent PostgreSQL sessions."""
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime
from decimal import Decimal
from threading import Event
from unittest.mock import Mock
from uuid import UUID

import httpx
from sqlalchemy import select

from app.core.config import settings
from app.core.db import SessionLocal
from app.modules.attendance.models import AttendanceSession
from app.modules.audit.models import AuditEvent
from app.modules.identity.models import User
from app.modules.zoom import router as zoom_router
from app.modules.zoom.client import ZoomClient, ZoomCreateRejected, ZoomError, meeting_reference
from tests.conftest import ADMIN, DOCENTE, login


def test_provisioning_survives_lost_response_and_is_reconciled_once(client, monkeypatch):
    monkeypatch.setattr(settings, "zoom_enabled", True)
    monkeypatch.setattr(settings, "zoom_provisioning_enabled", True)
    monkeypatch.setattr(settings, "zoom_host_id", "synthetic-host")
    with SessionLocal() as db:
        creator = db.scalar(select(User).where(User.email == DOCENTE))
        session = AttendanceSession(cohort_id="COH-IA", session_date=date(2027, 1, 2),
                                    shift="completa", duration_fraction=Decimal("1"), created_by=creator.id)
        db.add(session)
        db.flush()
        session_id = session.id
        db.commit()

    teacher = login(client, DOCENTE)
    admin = login(client, ADMIN)
    started, release = Event(), Event()
    provider = Mock()
    provider.config = settings

    def accepted_then_disconnected(*args, **kwargs):
        started.set()
        assert release.wait(10)
        raise ZoomError("Synthetic connection lost after acceptance")

    monkeypatch.setattr(zoom_router, "ZoomClient", lambda *_: provider)
    base = f"/api/v1/attendance-sessions/{session_id}/zoom"
    body = {"topic": "Synthetic lesson", "start_at": "2027-01-02T13:00:00.432+01:00", "duration_minutes": 60}
    provider.create_meeting.side_effect = ZoomCreateRejected("Known rejection")
    rejected = client.post(base + "/meeting", headers=teacher, json=body)
    assert rejected.status_code == 424
    assert rejected.json()["code"] == "zoom_creation_rejected"
    assert client.get(base + "/provisioning", headers=teacher).json() is None
    provider.create_meeting.reset_mock(side_effect=True)
    provider.create_meeting.side_effect = accepted_then_disconnected

    with ThreadPoolExecutor(1) as pool:
        future = pool.submit(client.post, base + "/meeting", headers=teacher, json=body)
        try:
            assert started.wait(10)
            pending = client.get(base + "/provisioning", headers=teacher)
            assert pending.status_code == 200, pending.text
            assert pending.json()["state"] == "pending"
            assert client.post(base + "/meeting", headers=teacher, json=body).status_code == 409
        finally:
            release.set()
        unknown = future.result(timeout=10)
        assert unknown.status_code == 502
        assert unknown.json()["code"] == "zoom_provider_error"

    uncertain = client.get(base + "/provisioning", headers=teacher).json()
    assert uncertain == {**pending.json(), "state": "uncertain"}
    assert client.post(base + "/meeting", headers=teacher, json=body).status_code == 409
    provider.create_meeting.assert_called_once()
    assert str(provider.create_meeting.call_args.kwargs["operation_id"]) == uncertain["operation_id"]
    assert provider.create_meeting.call_args.args[1] == "2027-01-02T12:00:00Z"

    reconcile = base + "/provisioning/reconcile"
    recovered = {"operation_id": uncertain["operation_id"], "provider_id": "123456789"}
    assert client.post(reconcile, headers=teacher, json=recovered).status_code == 403
    provider.recover_meeting.assert_not_called()
    lookup = ZoomClient(settings, Mock())
    details = {
        "id": "123456789", "join_url": "https://zoom.us/j/123456789",
        "agenda": meeting_reference(UUID(uncertain["operation_id"])), "host_id": "synthetic-host",
        "start_time": "2027-01-02T12:00:00Z", "duration": 60,
        "settings": {"meeting_authentication": False, "waiting_room": True},
    }
    monkeypatch.setattr(lookup, "_api", lambda *_: httpx.Response(200, json=details))
    provider.recover_meeting.side_effect = lookup.recover_meeting
    assert client.post(reconcile, headers=admin, json=recovered).status_code == 409
    assert client.get(base + "/provisioning", headers=teacher).json() == uncertain
    assert client.get(base + "/meeting", headers=teacher).json() is None
    assert client.post(base + "/meeting", headers=teacher, json=body).status_code == 409
    provider.create_meeting.assert_called_once()

    details["settings"]["meeting_authentication"] = True
    provider.recover_meeting.reset_mock()
    result = client.post(reconcile, headers=admin, json=recovered)
    assert result.status_code == 200, result.text
    assert client.post(reconcile, headers=admin, json=recovered).json() == result.json()
    provider.recover_meeting.assert_called_once_with(
        "123456789", UUID(uncertain["operation_id"]), "synthetic-host",
        datetime(2027, 1, 2, 12, tzinfo=UTC), 60,
        mode="authenticated", profile_id=None,
    )
    assert client.get(base + "/meeting", headers=teacher).json() == result.json()
    assert client.get(base + "/provisioning", headers=teacher).json()["state"] == "confirmed"
    with SessionLocal() as db:
        rows = db.scalars(select(AuditEvent).where(
            AuditEvent.target_id == str(session_id), AuditEvent.action.startswith("zoom.provisioning_"),
        ).order_by(AuditEvent.id)).all()
        assert [row.action for row in rows] == [
            "zoom.provisioning_pending", "zoom.provisioning_rejected",
            "zoom.provisioning_pending", "zoom.provisioning_uncertain", "zoom.provisioning_confirmed",
        ]
        assert rows[2].actor_user_id == rows[3].actor_user_id != rows[4].actor_user_id
