"""Demo role switch: off by default, never in production, only demo staff can start it, and it grants nothing extra."""

import uuid

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.modules.audit.models import AuditEvent
from app.modules.identity.models import RoleAssignment, User
from app.core.db import utcnow
from tests.conftest import ADMIN, CAPT_IA, CODER, SEL_IA, login


@pytest.fixture
def enabled(monkeypatch):
    monkeypatch.setattr(settings, "demo_role_switch", True)


def user_id(db, email):
    return str(db.scalars(select(User.id).where(User.email == email)).one())


def accounts(client, headers):
    response = client.get("/api/v1/auth/demo-accounts", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def switch(client, headers, target):
    return client.post("/api/v1/auth/demo-switch", headers=headers, json={"user_id": target})


def assert_refused(client, db, headers, target_email):
    response = switch(client, headers, user_id(db, target_email))
    assert response.status_code == 403 and response.json()["code"] == "demo_switch_not_allowed"
    assert "access_token" not in response.text


def test_it_is_off_by_default(client, db):
    assert settings.demo_role_switch is False
    headers = login(client, ADMIN)
    assert accounts(client, headers) == {"enabled": False, "items": []}
    assert_refused(client, db, headers, SEL_IA)


def test_production_ignores_the_switch(client, db, enabled, monkeypatch):
    headers = login(client, ADMIN)
    monkeypatch.setattr(settings, "environment", "production")
    assert accounts(client, headers)["enabled"] is False
    assert_refused(client, db, headers, SEL_IA)


def test_an_anonymous_request_is_rejected(client, db, enabled):
    assert client.get("/api/v1/auth/demo-accounts").status_code == 401
    assert switch(client, {}, user_id(db, ADMIN)).status_code == 401


def test_a_person_account_cannot_start_a_switch(client, db, enabled):
    headers = login(client, CODER)
    assert accounts(client, headers)["enabled"] is False
    assert_refused(client, db, headers, ADMIN)


def test_a_staff_account_without_roles_cannot_start_a_switch(client, db, enabled):
    headers = login(client, CAPT_IA)
    role = db.scalars(select(RoleAssignment).join(User, User.id == RoleAssignment.user_id)
                      .where(User.email == CAPT_IA)).one()
    role.revoked_at = utcnow()
    db.commit()
    assert_refused(client, db, headers, ADMIN)


def test_a_staff_account_outside_the_demo_domain_is_neither_allowed_nor_offered(client, db, enabled):
    db.scalars(select(User).where(User.email == SEL_IA)).one().email = "someone@foundation.org"
    db.commit()
    listed = accounts(client, login(client, ADMIN))
    assert "someone@foundation.org" not in {item["email"] for item in listed["items"]}
    assert_refused(client, db, login(client, ADMIN), "someone@foundation.org")


def test_inactive_and_unknown_accounts_are_refused(client, db, enabled):
    headers = login(client, ADMIN)
    db.scalars(select(User).where(User.email == SEL_IA)).one().is_active = False
    db.commit()
    assert_refused(client, db, headers, SEL_IA)
    assert switch(client, headers, str(uuid.uuid4())).status_code == 403


def test_the_new_session_has_the_permissions_of_the_target_only(client, db, enabled):
    response = switch(client, login(client, ADMIN), user_id(db, CODER))
    assert response.status_code == 200, response.text
    assert response.json()["me"]["email"] == CODER and response.json()["me"]["roles"] == []
    as_coder = {"Authorization": f"Bearer {response.json()['access_token']}"}
    assert client.get("/api/v1/applications", headers=as_coder).status_code == 403
    assert accounts(client, as_coder)["enabled"] is False


def test_the_original_session_keeps_working(client, db, enabled):
    headers = login(client, ADMIN)
    switch(client, headers, user_id(db, CODER))
    assert client.get("/api/v1/auth/me", headers=headers).json()["email"] == ADMIN


def test_every_switch_is_audited_with_both_accounts(client, db, enabled):
    switch(client, login(client, ADMIN), user_id(db, SEL_IA))
    db.expire_all()
    [event] = db.scalars(select(AuditEvent).where(AuditEvent.action == "auth.demo_switch"))
    assert str(event.actor_user_id) == user_id(db, ADMIN) and event.target_id == user_id(db, SEL_IA)
    assert event.meta == {}


def test_an_account_created_in_the_panel_can_be_shown_but_cannot_start_a_switch(client, db, enabled):
    created = client.post("/api/v1/admin/people", headers=login(client, ADMIN), json={
        "display_name": "Panel Person", "email": "panel.person@example.test",
        "roles": [{"role": "captacion", "scope_type": "program", "scope_id": "P-IA"}]}).json()
    listed = accounts(client, login(client, ADMIN))
    assert "panel.person@example.test" in {item["email"] for item in listed["items"]}
    own = login(client, "panel.person@example.test", created["provisional_password"])
    assert accounts(client, own) == {"enabled": False, "items": []}
    assert_refused(client, db, own, ADMIN)
