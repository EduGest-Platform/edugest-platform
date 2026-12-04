"""KAN-49: the demo learner account is created from the dossier, by the right people, only where it is switched on."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from pydantic import ValidationError
from sqlalchemy import func, select

from app.core.config import Settings, settings
from app.core.security import hash_password
from app.modules.admissions.models import Application
from app.modules.audit.models import AuditEvent
from app.modules.identity.models import Person, RoleAssignment, User
from app.modules.learning.models import Enrollment
from tests.conftest import ADMIN, CAPT_IA, CODER, COORD, DOCENTE, SEL_IA, login, new_application

COHORT = "COH-IA-2027A"
EMAIL = "demo.learner@example.test"
PROVISIONAL = "synthetic-provisional-learner-key"
REASON = "Synthetic decision for the demo learner account"


def post(client, path, actor, body, expected):
    response = client.post(f"/api/v1{path}", headers=actor, json=body)
    assert response.status_code == expected, response.text
    return response.json()


def apply(client, email=EMAIL):
    return post(client, "/applications", {}, new_application(email=email), 201)


def admit(client, receipt):
    """Same human journey as the product: invitation, then two different people agree."""
    path = f"/applications/{receipt['id']}"
    post(client, f"{path}/preselection-decisions", login(client, CAPT_IA), {"decision": "convocada", "reason": REASON}, 201)
    vote = {"decision": "admitida", "reason": REASON, "cohort_id": COHORT}
    post(client, f"{path}/selection-decisions", login(client, SEL_IA), vote, 202)
    post(client, f"{path}/selection-decisions", login(client, ADMIN), vote, 201)
    post(client, f"{path}/place-acceptance", login(client, SEL_IA), None, 201)  # KAN-49: the enrollment exists only now


@pytest.fixture(autouse=True)
def switched_on(monkeypatch):
    monkeypatch.setattr(settings, "demo_learner_password", PROVISIONAL)


@pytest.fixture
def admitted(client):
    receipt = apply(client)
    admit(client, receipt)
    return receipt


def request_account(client, receipt, actor=SEL_IA, headers=None):
    headers = login(client, actor) if headers is None else headers
    return client.post(f"/api/v1/applications/{receipt['id']}/learner-account", headers=headers)


def accounts(db):
    db.expire_all()
    return {(u.email, u.password_hash, u.person_id, u.is_active) for u in db.scalars(select(User))}


def assert_refused(client, db, receipt, status, code=None, actor=SEL_IA):
    headers = login(client, actor)
    before = accounts(db)
    response = request_account(client, receipt, headers=headers)
    assert response.status_code == status, response.text
    if code:
        assert response.json()["code"] == code
    assert PROVISIONAL not in response.text
    assert accounts(db) == before


def person_of(db, receipt) -> Person:
    return db.get(Person, db.get(Application, uuid.UUID(receipt["id"])).person_id)


@pytest.mark.parametrize("who", [ADMIN, SEL_IA])
def test_administration_and_selection_create_the_account_and_get_the_details(client, db, admitted, who):
    response = request_account(client, admitted, actor=who)
    assert response.status_code == 200, response.text
    assert response.json() == {"email": EMAIL, "display_name": "Persona Sintética", "cohort_id": COHORT,
                               "provisional_password": PROVISIONAL, "created": True}
    assert response.headers["cache-control"] == "no-store"


@pytest.mark.parametrize("who", [CAPT_IA, COORD, DOCENTE, CODER])
def test_every_other_profile_is_refused(client, db, admitted, who):
    assert_refused(client, db, admitted, 403, actor=who)


def test_selection_of_another_call_is_refused(client, db, admitted):
    role = db.scalars(select(RoleAssignment).join(User, User.id == RoleAssignment.user_id)
                      .where(User.email == SEL_IA)).one()
    role.scope_id = "CONV-DATA-2027A"
    db.commit()
    assert_refused(client, db, admitted, 403)


def test_an_anonymous_request_is_rejected(client, db, admitted):
    before = accounts(db)
    assert request_account(client, admitted, headers={}).status_code == 401
    assert accounts(db) == before


def test_an_unknown_application_is_not_found(client, db):
    assert_refused(client, db, {"id": str(uuid.uuid4())}, 404, "application_not_found")


def test_it_is_off_unless_the_provisional_password_is_configured(client, db, admitted, monkeypatch):
    monkeypatch.setattr(settings, "demo_learner_password", "")
    assert_refused(client, db, admitted, 409, "demo_accounts_disabled")


def test_production_never_creates_a_demo_account(client, db, admitted, monkeypatch):
    headers = login(client, SEL_IA)
    before = accounts(db)
    monkeypatch.setattr(settings, "environment", "production")
    response = request_account(client, admitted, headers=headers)
    assert response.status_code == 409 and response.json()["code"] == "demo_accounts_disabled"
    assert accounts(db) == before


def test_an_application_that_is_not_admitted_gets_no_account(client, db):
    assert_refused(client, db, apply(client), 409, "not_enrolled")


def test_a_withdrawn_enrollment_gets_no_account(client, db, admitted):
    enrollment = db.scalars(select(Enrollment).where(Enrollment.application_id == uuid.UUID(admitted["id"]))).one()
    enrollment.estado = "baja_voluntaria"
    db.commit()
    assert_refused(client, db, admitted, 409, "not_enrolled")


def test_an_enrollment_that_did_not_come_from_this_application_does_not_count(client, db, admitted):
    enrollment = db.scalars(select(Enrollment).where(Enrollment.application_id == uuid.UUID(admitted["id"]))).one()
    enrollment.application_id = None
    db.commit()
    assert_refused(client, db, admitted, 409, "not_enrolled")


def test_an_address_that_could_be_real_gets_no_account(client, db, admitted):
    person_of(db, admitted).email = "someone@gmail.com"
    db.commit()
    assert_refused(client, db, admitted, 409, "address_not_synthetic")


def test_a_record_not_marked_as_synthetic_gets_no_account(client, db, admitted):
    person_of(db, admitted).is_synthetic = False
    db.commit()
    assert_refused(client, db, admitted, 409, "address_not_synthetic")


@pytest.mark.parametrize("taken", [CODER, CODER.upper()])
def test_an_address_that_already_has_an_account_is_left_untouched(client, db, admitted, taken):
    # Another record may share an email (KAN-274): its account must not be re-linked or revealed.
    person_of(db, admitted).email = CODER
    db.scalars(select(User).where(User.email == CODER)).one().email = taken
    db.commit()
    assert_refused(client, db, admitted, 409, "account_exists")


def test_a_person_with_an_account_under_another_address_gets_no_second_one(client, db, admitted):
    db.add(User(email="other.address@example.test", display_name="Synthetic", password_hash="unused",
                person_id=person_of(db, admitted).id))
    db.commit()
    assert_refused(client, db, admitted, 409, "account_exists")


def test_asking_again_shows_the_same_details_and_creates_nothing(client, db, admitted):
    request_account(client, admitted)
    before = accounts(db)
    again = request_account(client, admitted)
    assert again.status_code == 200 and again.json()["created"] is False
    assert again.json()["provisional_password"] == PROVISIONAL
    assert accounts(db) == before


@pytest.mark.parametrize("change", ["password", "deactivated", "staff_role"])
def test_details_are_not_shown_again_for_an_account_that_changed(client, db, admitted, change):
    request_account(client, admitted)
    user = db.scalars(select(User).where(User.email == EMAIL)).one()
    if change == "password":
        user.password_hash = db.scalars(select(User.password_hash).where(User.email == CODER)).one()
    elif change == "deactivated":
        user.is_active = False
    else:
        db.add(RoleAssignment(user_id=user.id, role="docente", scope_type="cohort", scope_id=COHORT))
    db.commit()
    assert_refused(client, db, admitted, 409, "account_exists")


def test_two_simultaneous_clicks_create_one_account(client, db, admitted):
    headers = login(client, SEL_IA)
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: request_account(client, admitted, headers=headers), range(2)))
    assert [r.status_code for r in responses] == [200, 200]
    assert sorted(r.json()["created"] for r in responses) == [False, True]
    assert db.scalar(select(func.count()).select_from(User).where(User.email == EMAIL)) == 1


def test_the_new_account_is_a_coder_with_no_staff_role(client, db, admitted):
    request_account(client, admitted)
    me = client.get("/api/v1/auth/me", headers=login(client, EMAIL, PROVISIONAL)).json()
    assert me["roles"] == []
    assert me["enrollments"] == [{"cohort_id": COHORT, "estado": "activa"}]
    assert me["application_ids"] == [admitted["id"]]


def test_the_provisional_password_does_not_open_staff_accounts_and_the_staff_one_does_not_open_this(client, db, admitted):
    request_account(client, admitted)
    attempts = [(ADMIN, PROVISIONAL), (EMAIL, settings.demo_password)]
    for email, password in attempts:
        response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
        assert response.status_code == 401


def test_the_account_reads_its_own_enrollment_and_nobody_elses(client, db, admitted):
    request_account(client, admitted)
    headers = login(client, EMAIL, PROVISIONAL)
    [own] = client.get("/api/v1/me/enrollments", headers=headers).json()["items"]
    assert client.get(f"/api/v1/enrollments/{own['enrollment_id']}/submissions", headers=headers).status_code == 200
    other = db.scalar(select(Enrollment.id).where(Enrollment.id != uuid.UUID(own["enrollment_id"])).limit(1))
    assert client.get(f"/api/v1/enrollments/{other}/submissions", headers=headers).status_code == 403
    assert client.get("/api/v1/applications", headers=headers).status_code == 403


def test_who_created_it_is_audited_without_address_or_password(client, db, admitted):
    request_account(client, admitted)
    request_account(client, admitted)
    db.expire_all()
    events = list(db.scalars(select(AuditEvent).where(AuditEvent.action.startswith("learner_account."))))
    assert sorted(e.action for e in events) == ["learner_account.details_shown_again", "learner_account.provisioned"]
    actor = db.scalars(select(User.id).where(User.email == SEL_IA)).one()
    user = db.scalars(select(User.id).where(User.email == EMAIL)).one()
    for event in events:
        assert event.actor_user_id == actor
        assert event.meta == {"codigo": admitted["codigo"], "user_id": str(user)}


@pytest.mark.parametrize("value", ["short", None])
def test_a_weak_or_shared_provisional_password_stops_the_api(value):
    """None stands for «the same as the staff password», which would let a learner sign in as administration."""
    staff = "synthetic-staff-password-for-config"
    with pytest.raises(ValidationError):
        Settings(environment="local", demo_password=staff, demo_learner_password=value or staff)


def test_two_other_roles_do_not_add_up_to_the_permission(client, db, admitted):
    """Coordination may decide and recruitment may read dossiers; neither is allowed to create accounts."""
    coordinator = db.scalars(select(User).where(User.email == COORD)).one()
    db.add(RoleAssignment(user_id=coordinator.id, role="captacion", scope_type="program", scope_id="P-IA"))
    db.commit()
    assert_refused(client, db, admitted, 403, actor=COORD)


def test_a_password_that_opens_a_staff_account_creates_and_shows_nothing(client, db, admitted):
    """Staff keep their seeded password when the setting changes, so the settings check alone is not enough."""
    headers = login(client, SEL_IA)
    db.scalars(select(User).where(User.email == ADMIN)).one().password_hash = hash_password(PROVISIONAL)
    db.commit()
    before = accounts(db)
    response = request_account(client, admitted, headers=headers)
    assert response.status_code == 409 and response.json()["code"] == "demo_password_shared_with_staff"
    assert PROVISIONAL not in response.text and accounts(db) == before


@pytest.mark.parametrize("value", ["gistar-demo-2026", "only-fourteen-c"])
def test_outside_local_the_provisional_password_cannot_be_short_or_the_published_one(value):
    with pytest.raises(ValidationError):
        Settings(environment="staging", demo_password="synthetic-staff-password-for-config",
                 database_url="postgresql+psycopg://u:p@db:5432/x", demo_learner_password=value)
