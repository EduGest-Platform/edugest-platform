"""Access panel and training setup: the fixed rules hold, coordination never creates users, and everything is audited."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import utcnow
from app.modules.audit.models import AuditEvent
from app.modules.catalog.models import Call, Cohort
from app.modules.identity.models import RoleAssignment, User
from app.modules.staff.models import AccessChangeRequest, StaffProfile
from tests.conftest import ADMIN, CAPT_IA, CODER, COORD, DOCENTE, SEL_IA, login, new_application

ADMIN_URL = "/api/v1/admin"
NEW_PERSON = {"display_name": "Laura Sintética", "email": "laura.nueva@example.test",
              "roles": [{"role": "seleccion", "scope_type": "call", "scope_id": "CONV-DATA-2027A"}]}


def uid(db, email):
    return str(db.scalars(select(User.id).where(User.email == email)).one())


def assignment_id(db, email, role):
    db.expire_all()
    return str(db.scalars(select(RoleAssignment.id).join(User, User.id == RoleAssignment.user_id).where(
        User.email == email, RoleAssignment.role == role, RoleAssignment.revoked_at.is_(None)).limit(1)).one())


def active_roles(db):
    db.expire_all()
    return {(a.user_id, a.role, a.scope_type, a.scope_id)
            for a in db.scalars(select(RoleAssignment).where(RoleAssignment.revoked_at.is_(None)))}


def grant(client, db, who, target, role="seleccion", scope_type="call", scope_id="CONV-DATA-2027A"):
    return client.post(f"{ADMIN_URL}/people/{uid(db, target)}/roles", headers=login(client, who),
                       json={"role": role, "scope_type": scope_type, "scope_id": scope_id})


def refused(response, status, code=None):
    assert response.status_code == status, response.text
    if code:
        assert response.json()["code"] == code


@pytest.mark.parametrize("who", [CAPT_IA, SEL_IA, DOCENTE, CODER])
@pytest.mark.parametrize(("method", "path"), [("get", "/people"), ("get", "/setup")])
def test_other_profiles_cannot_use_the_panel(client, who, method, path):
    refused(client.request(method, ADMIN_URL + path, headers=login(client, who)), 403)


def test_an_anonymous_request_is_rejected(client):
    assert client.get(f"{ADMIN_URL}/people").status_code == 401


def test_the_list_says_what_each_manager_may_change(client):
    as_admin = client.get(f"{ADMIN_URL}/people", headers=login(client, ADMIN)).json()
    as_coordination = client.get(f"{ADMIN_URL}/people", headers=login(client, COORD)).json()
    assert as_admin["can_create_people"] is True and "admin" in as_admin["grantable_roles"]
    assert as_coordination["can_create_people"] is False and "admin" not in as_coordination["grantable_roles"]
    by_email = {person["email"]: person for person in as_coordination["people"]}
    assert by_email[ADMIN]["can_change"] is False and by_email[COORD]["can_change"] is False
    assert by_email[SEL_IA]["can_change"] is True
    assert CODER not in by_email  # only staff accounts


@pytest.mark.parametrize("who", [ADMIN, COORD])
def test_a_manager_gives_a_second_role_and_it_works_at_once(client, db, who):
    selector = login(client, CAPT_IA)
    assert client.get("/api/v1/calls/CONV-DATA-2027A/selection-overview", headers=selector).status_code == 403
    assert grant(client, db, who, CAPT_IA).status_code == 204
    assert client.get("/api/v1/calls/CONV-DATA-2027A/selection-overview", headers=selector).status_code == 200


def test_taking_a_role_away_works_at_once_and_keeps_history(client, db):
    selector = login(client, SEL_IA)
    row = assignment_id(db, SEL_IA, "seleccion")
    assert client.delete(f"{ADMIN_URL}/roles/{row}", headers=login(client, COORD)).status_code == 204
    assert client.get("/api/v1/applications", headers=selector).status_code == 403
    db.expire_all()
    assert db.get(RoleAssignment, uuid.UUID(row)).revoked_at is not None
    refused(client.delete(f"{ADMIN_URL}/roles/{row}", headers=login(client, COORD)), 404, "role_not_found")


@pytest.mark.parametrize("who", [ADMIN, COORD])
def test_nobody_changes_their_own_access(client, db, who):
    before = active_roles(db)
    refused(grant(client, db, who, who, "captacion", "global", None), 403, "own_access")
    response = client.put(f"{ADMIN_URL}/people/{uid(db, who)}/active", headers=login(client, who),
                          json={"is_active": False})
    refused(response, 403, "own_access")
    assert active_roles(db) == before


def test_coordination_cannot_give_or_touch_administration(client, db):
    before = active_roles(db)
    refused(grant(client, db, COORD, CAPT_IA, "admin", "global", None), 403, "admin_role")
    refused(grant(client, db, COORD, ADMIN, "captacion", "global", None), 403, "admin_account")
    admin_row = assignment_id(db, ADMIN, "admin")
    refused(client.delete(f"{ADMIN_URL}/roles/{admin_row}", headers=login(client, COORD)), 403, "admin_account")
    assert active_roles(db) == before


def test_there_is_always_somebody_in_administration(client, db):
    assert grant(client, db, ADMIN, COORD, "admin", "global", None).status_code == 204
    second = login(client, COORD)
    first_row = assignment_id(db, ADMIN, "admin")
    assert client.delete(f"{ADMIN_URL}/roles/{first_row}", headers=second).status_code == 204
    # The remaining one cannot be removed by itself, and nobody else may.
    last_row = assignment_id(db, COORD, "admin")
    refused(client.delete(f"{ADMIN_URL}/roles/{last_row}", headers=second), 403, "own_access")


def test_two_administrators_removing_each_other_leave_one(client, db):
    assert grant(client, db, ADMIN, COORD, "admin", "global", None).status_code == 204
    first, second = login(client, ADMIN), login(client, COORD)
    rows = assignment_id(db, COORD, "admin"), assignment_id(db, ADMIN, "admin")
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda pair: client.delete(f"{ADMIN_URL}/roles/{pair[0]}", headers=pair[1]),
                                zip(rows, (first, second))))
    assert sorted(r.status_code for r in results) in ([204, 403], [204, 409]), [r.text for r in results]
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(RoleAssignment).where(
        RoleAssignment.role == "admin", RoleAssignment.revoked_at.is_(None))) == 1


def test_two_administrators_deactivating_each_other_leave_one(client, db):
    assert grant(client, db, ADMIN, COORD, "admin", "global", None).status_code == 204
    first, second = login(client, ADMIN), login(client, COORD)
    targets = uid(db, COORD), uid(db, ADMIN)
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(
            lambda pair: client.put(f"{ADMIN_URL}/people/{pair[0]}/active", headers=pair[1], json={"is_active": False}),
            zip(targets, (first, second))))
    codes = sorted(r.status_code for r in results)
    assert codes[0] == 204 and codes[1] in (401, 403, 409), [r.text for r in results]
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(User).where(
        User.email.in_([ADMIN, COORD]), User.is_active)) == 1


def test_access_can_always_be_cut_even_for_the_only_teacher(client, db):
    teacher = login(client, DOCENTE)
    path = f"{ADMIN_URL}/people/{uid(db, DOCENTE)}/active"
    assert client.put(path, headers=login(client, ADMIN), json={"is_active": False}).status_code == 204
    assert client.get("/api/v1/auth/me", headers=teacher).status_code == 401
    db.expire_all()
    event = db.scalars(select(AuditEvent).where(AuditEvent.action == "access.account_deactivated")).one()
    assert "COH-IA" in event.meta["cohorts_without_teacher"]


def test_coordination_is_not_counted_as_a_voter_while_it_cannot_vote_on_screen(client):
    admin = login(client, ADMIN)
    assert create(client, ADMIN, "calls", {**CALL, "program_id": "P-DATA"}).status_code == 201
    overview = client.get("/api/v1/calls/CONV-IA27B/selection-overview", headers=admin).json()
    assert overview["voters"] == ["Administración demo"]
    setup = client.get(f"{ADMIN_URL}/setup", headers=admin).json()
    assert next(c for c in setup["calls"] if c["id"] == "CONV-IA27B")["selectors"] == 1


def test_my_pending_vote_is_known_by_account_not_by_name(client, db):
    receipt = client.post("/api/v1/applications", json=new_application()).json()
    path = f"/api/v1/applications/{receipt['id']}"
    invited = client.post(f"{path}/preselection-decisions", headers=login(client, CAPT_IA),
                          json={"decision": "convocada", "reason": "Synthetic"})
    assert invited.status_code == 201, invited.text
    voted = client.post(f"{path}/selection-decisions", headers=login(client, SEL_IA),
                        json={"decision": "lista_espera", "reason": "Synthetic"})
    assert voted.status_code == 202, voted.text
    # Somebody else with exactly the same display name has not voted.
    db.scalars(select(User).where(User.email == ADMIN)).one().display_name = db.scalars(
        select(User.display_name).where(User.email == SEL_IA)).one()
    db.commit()
    mine = {who: client.get(f"{path}/selection-decisions", headers=login(client, who)).json()["my_vote_pending"]
            for who in (SEL_IA, ADMIN)}
    assert mine == {SEL_IA: True, ADMIN: False}


@pytest.mark.parametrize(("change", "code"), [
    ({"opens_on": "2020-01-01", "closes_on": "2020-02-01", "publish": False}, "call_already_closed"),
    ({"opens_on": "2020-01-01", "closes_on": "2020-02-01", "publish": True}, "call_already_closed"),
])
def test_a_call_that_already_closed_is_not_created(client, db, change, code):
    refused(create(client, ADMIN, "calls", {**CALL, **change}), 409, code)
    db.expire_all()
    assert db.get(Call, "CONV-IA27B") is None


def test_a_cohort_cannot_start_before_its_call_opens(client, db):
    assert create(client, ADMIN, "calls", CALL).status_code == 201
    cohort = {"call_id": "CONV-IA27B", "nombre": "Cohorte imposible", "inicio": "2019-01-01", "fin": "2019-02-01"}
    refused(create(client, ADMIN, "cohorts", cohort), 409, "cohort_before_call")


def test_removing_a_requested_role_closes_the_request_too(client, db):
    row = db.scalars(select(RoleAssignment).join(User, User.id == RoleAssignment.user_id).where(
        User.email == SEL_IA, RoleAssignment.role == "seleccion")).one()
    administrator, reviewer = uuid.UUID(uid(db, ADMIN)), uuid.UUID(uid(db, COORD))
    profile = StaffProfile(user_id=row.user_id, created_by=administrator, state="active")
    db.add(profile)
    db.flush()
    request = AccessChangeRequest(
        staff_profile_id=profile.id, requested_role=row.role, scope_type=row.scope_type, scope_id=row.scope_id,
        state="applied", requested_by=administrator, reviewed_by=reviewer, reviewed_at=utcnow(),
        applied_assignment_id=row.id)
    db.add(request)
    db.commit()
    assert client.delete(f"{ADMIN_URL}/roles/{row.id}", headers=login(client, ADMIN)).status_code == 204
    db.expire_all()
    assert db.get(AccessChangeRequest, request.id).state == "revoked"


# Everybody who is not a global manager, on every access write.
OUTSIDERS = [CAPT_IA, SEL_IA, DOCENTE, CODER, None]


@pytest.mark.parametrize("who", OUTSIDERS)
def test_only_a_manager_can_change_access(client, db, who):
    headers = login(client, who) if who else {}
    target, row = uid(db, COORD), assignment_id(db, COORD, "coordinacion")
    before, users = active_roles(db), db.scalar(select(func.count()).select_from(User))
    attempts = [
        client.post(f"{ADMIN_URL}/people/{target}/roles", headers=headers,
                    json={"role": "seleccion", "scope_type": "global", "scope_id": None}),
        client.delete(f"{ADMIN_URL}/roles/{row}", headers=headers),
        client.put(f"{ADMIN_URL}/people/{target}/active", headers=headers, json={"is_active": False}),
        client.post(f"{ADMIN_URL}/people", headers=headers, json=NEW_PERSON),
        client.post(f"{ADMIN_URL}/cohorts", headers=headers, json={
            "call_id": "CONV-IA-2027A", "nombre": "No debe crearse", "inicio": "2027-03-01", "fin": "2027-07-30"}),
    ]
    assert [r.status_code for r in attempts] == [403 if who else 401] * len(attempts), [r.text for r in attempts]
    db.expire_all()
    assert active_roles(db) == before and db.scalar(select(func.count()).select_from(User)) == users


@pytest.mark.parametrize(("role", "scope_type", "scope_id", "status", "code"), [
    ("docente", "global", None, 409, "scope_not_valid"),
    ("admin", "program", "P-IA", 409, "scope_not_valid"),
    ("seleccion", "call", "CONV-NOPE", 404, "scope_not_found"),
    ("docente", "cohort", "COH-NOPE", 404, "scope_not_found"),
])
def test_a_role_needs_a_real_scope_that_suits_it(client, db, role, scope_type, scope_id, status, code):
    refused(grant(client, db, ADMIN, CAPT_IA, role, scope_type, scope_id), status, code)


def test_the_same_role_is_not_given_twice(client, db):
    assert grant(client, db, ADMIN, CAPT_IA).status_code == 204
    refused(grant(client, db, ADMIN, CAPT_IA), 409, "role_already_granted")


def test_the_only_teacher_of_a_cohort_stays(client, db):
    row = str(db.scalars(select(RoleAssignment.id).join(User, User.id == RoleAssignment.user_id).where(
        User.email == DOCENTE, RoleAssignment.scope_id == "COH-IA")).one())
    refused(client.delete(f"{ADMIN_URL}/roles/{row}", headers=login(client, ADMIN)), 409, "last_teacher")


def test_removing_access_closes_open_sessions(client, db):
    selector = login(client, SEL_IA)
    path = f"{ADMIN_URL}/people/{uid(db, SEL_IA)}/active"
    assert client.put(path, headers=login(client, COORD), json={"is_active": False}).status_code == 204
    assert client.get("/api/v1/auth/me", headers=selector).status_code == 401
    assert client.put(path, headers=login(client, ADMIN), json={"is_active": True}).status_code == 204
    # Old sessions stay closed: the person signs in again.
    assert client.get("/api/v1/auth/me", headers=selector).status_code == 401
    login(client, SEL_IA)


def test_coordination_never_creates_users(client, db):
    before = db.scalar(select(func.count()).select_from(User))
    refused(client.post(f"{ADMIN_URL}/people", headers=login(client, COORD), json=NEW_PERSON), 403)
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(User)) == before


def test_administration_creates_a_person_with_a_one_off_password(client, db):
    created = client.post(f"{ADMIN_URL}/people", headers=login(client, ADMIN), json=NEW_PERSON)
    assert created.status_code == 201, created.text
    password = created.json()["provisional_password"]
    assert len(password) >= 16 and password != settings.demo_password
    me = client.get("/api/v1/auth/me", headers=login(client, NEW_PERSON["email"], password)).json()
    assert [(r["role"], r["scope_id"]) for r in me["roles"]] == [("seleccion", "CONV-DATA-2027A")]
    assert client.post("/api/v1/auth/login", json={"email": ADMIN, "password": password}).status_code == 401
    other = client.post(f"{ADMIN_URL}/people", headers=login(client, ADMIN),
                        json={**NEW_PERSON, "email": "another@example.test"}).json()
    assert other["provisional_password"] != password
    db.expire_all()
    events = list(db.scalars(select(AuditEvent).where(AuditEvent.action.startswith("access."))))
    assert events and all(password not in str(e.meta) and NEW_PERSON["email"] not in str(e.meta) for e in events)


@pytest.mark.parametrize("email", ["person@gmail.com", "someone@gistar.example"])
def test_accounts_are_only_for_synthetic_addresses_outside_the_seeded_domain(client, email):
    response = client.post(f"{ADMIN_URL}/people", headers=login(client, ADMIN), json={**NEW_PERSON, "email": email})
    refused(response, 409, "address_not_synthetic")


def test_an_existing_address_and_production_are_refused(client, monkeypatch):
    headers = login(client, ADMIN)
    assert client.post(f"{ADMIN_URL}/people", headers=headers, json=NEW_PERSON).status_code == 201
    refused(client.post(f"{ADMIN_URL}/people", headers=headers, json=NEW_PERSON), 409, "email_taken")
    monkeypatch.setattr(settings, "environment", "production")
    response = client.post(f"{ADMIN_URL}/people", headers=headers, json={**NEW_PERSON, "email": "p@example.test"})
    refused(response, 409, "accounts_by_invitation_only")


CALL = {"program_id": "P-IA", "code": "IA27B", "nombre": "Convocatoria sintética de otoño",
        "opens_on": "2026-11-01", "closes_on": "2027-01-31", "plazas": 20, "publish": True}


def create(client, who, what, body):
    return client.post(f"{ADMIN_URL}/{what}", headers=login(client, who), json=body)


def publish(client, who, call_id="CONV-IA27B", version=1):
    return client.put(f"/api/v1/calls/{call_id}/publication", headers=login(client, who),
                      json={"state": "published", "expected_version": version})


def test_coordination_cannot_publish_through_the_panel(client, db):
    before = db.scalar(select(func.count()).select_from(Call))
    refused(create(client, COORD, "calls", CALL), 403)
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Call)) == before


def test_coordination_prepares_a_draft_and_administration_publishes_it(client, db):
    assert create(client, COORD, "calls", {**CALL, "publish": False}).status_code == 201
    refused(publish(client, COORD), 403)
    assert publish(client, ADMIN).status_code == 200


def test_publishing_from_the_panel_leaves_the_usual_record(client, db):
    assert create(client, ADMIN, "calls", CALL).status_code == 201
    db.expire_all()
    call = db.get(Call, "CONV-IA27B")
    assert call.publication_state == "published" and call.publication_version == 2
    assert db.scalar(select(func.count()).select_from(AuditEvent).where(
        AuditEvent.action == "catalog.publication_changed", AuditEvent.target_id == "CONV-IA27B")) == 1


@pytest.mark.parametrize("who", [ADMIN, COORD])
def test_a_new_call_and_cohort_can_be_used_from_application_to_vote(client, db, who):
    assert create(client, who, "calls", {**CALL, "publish": False}).json() == {"id": "CONV-IA27B"}
    assert publish(client, ADMIN).status_code == 200
    cohort = create(client, who, "cohorts", {"call_id": "CONV-IA27B", "nombre": "Cohorte sintética",
                                             "inicio": "2027-03-01", "fin": "2027-07-30"})
    assert cohort.json() == {"id": "COH-IA27B"}, cohort.text
    receipt = client.post("/api/v1/applications", json=new_application(call_id="CONV-IA27B"))
    assert receipt.status_code == 201, receipt.text
    assert receipt.json()["codigo"].startswith("IA27B-")
    overview = client.get("/api/v1/calls/CONV-IA27B/selection-overview", headers=login(client, ADMIN)).json()
    assert [c["id"] for c in overview["cohorts"]] == ["COH-IA27B"]


def test_a_draft_call_is_not_offered_to_the_public(client):
    create(client, ADMIN, "calls", {**CALL, "publish": False})
    assert "CONV-IA27B" not in {c["id"] for c in client.get("/api/v1/calls?estado=abierta").json()}


def test_codes_are_unique_and_a_second_cohort_gets_its_own_identifier(client, db):
    assert create(client, ADMIN, "calls", CALL).status_code == 201
    refused(create(client, ADMIN, "calls", CALL), 409, "already_exists")
    cohort = {"call_id": "CONV-IA27B", "nombre": "Cohorte sintética", "inicio": "2027-03-01", "fin": "2027-07-30"}
    assert [create(client, ADMIN, "cohorts", cohort).json()["id"] for _ in range(2)] == ["COH-IA27B", "COH-IA27B-2"]


@pytest.mark.parametrize("change", [
    {"closes_on": "2026-10-01"}, {"plazas": 0}, {"code": "ia-27"}, {"nombre": "x"}, {"extra": 1}])
def test_an_invalid_call_creates_nothing(client, db, change):
    before = db.scalar(select(func.count()).select_from(Call))
    assert create(client, ADMIN, "calls", {**CALL, **change}).status_code == 422
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Call)) == before


def test_other_profiles_create_nothing(client, db):
    before = (db.scalar(select(func.count()).select_from(Call)), db.scalar(select(func.count()).select_from(Cohort)))
    for who in (CAPT_IA, SEL_IA, DOCENTE):
        assert create(client, who, "calls", CALL).status_code == 403
        assert create(client, who, "programs", {"code": "WEB", "nombre": "Programa sintético"}).status_code == 403
    db.expire_all()
    assert (db.scalar(select(func.count()).select_from(Call)), db.scalar(select(func.count()).select_from(Cohort))) == before


def test_the_setup_view_shows_what_a_call_still_lacks(client):
    create(client, ADMIN, "calls", CALL)
    calls = {c["id"]: c for c in client.get(f"{ADMIN_URL}/setup", headers=login(client, COORD)).json()["calls"]}
    new = calls["CONV-IA27B"]
    assert new["cohorts"] == [] and new["requirements"] == 0 and new["published"] is True
    assert new["selectors"] >= 1 and new["quorum"] == 2
