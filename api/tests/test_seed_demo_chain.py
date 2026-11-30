"""KAN-79: the demo cohort fixtures are opt-in, never reach production and never change what already exists."""

import sys

import pytest
from sqlalchemy import func, select

from app import seed as seed_module
from app.core.config import settings
from app.core.db import utcnow
from app.modules.competencies.models import CohortCompetencyFramework
from app.modules.identity.models import RoleAssignment, User
from app.modules.submissions.models import Assignment
from app.seed_academic import load_academic
from app.seed_demo_chain import DEMO_COHORT_ID, DEMO_TASK, load_demo_chain
from tests.conftest import DOCENTE, login

NOTHING = {"staff": 0, "roles": 0, "pins": 0, "assignments": 0, "requirements": 0}
ALL = {"staff": 2, "roles": 2, "pins": 2, "assignments": 2, "requirements": 6}


@pytest.fixture(autouse=True)
def academic_data(db):
    """The API entrypoint runs the academic seed first: it publishes the competency tree that the demo cohort pins."""
    load_academic(db, seed_module.load_seed())


@pytest.fixture
def enabled(monkeypatch):
    monkeypatch.setattr(settings, "demo_chain", True)


def teacher_roles(db):
    return list(db.scalars(select(RoleAssignment).join(User, User.id == RoleAssignment.user_id).where(
        User.email == DOCENTE, RoleAssignment.scope_id == DEMO_COHORT_ID)))


def demo_assignments(db):
    return list(db.scalars(select(Assignment).where(Assignment.cohort_id == DEMO_COHORT_ID)))


def assert_cohort_untouched(db):
    assert teacher_roles(db) == []
    assert db.get(CohortCompetencyFramework, DEMO_COHORT_ID) is None
    assert demo_assignments(db) == []


def test_disabled_by_default_leaves_the_cohort_empty_and_closed_to_the_teacher(client, db):
    assert settings.demo_chain is False
    assert load_demo_chain(db) == NOTHING
    assert_cohort_untouched(db)
    response = client.get(f"/api/v1/cohorts/{DEMO_COHORT_ID}/assignments", headers=login(client, DOCENTE))
    assert response.status_code == 403


def test_production_ignores_the_switch(db, enabled, monkeypatch):
    monkeypatch.setattr(settings, "environment", "production")
    assert load_demo_chain(db) == NOTHING
    assert_cohort_untouched(db)


def test_enabled_lets_the_teacher_work_on_both_upcoming_cohorts(client, db, enabled):
    assert load_demo_chain(db) == ALL
    teacher = login(client, DOCENTE)
    listed = client.get(f"/api/v1/cohorts/{DEMO_COHORT_ID}/assignments", headers=teacher)
    assert [item["title"] for item in listed.json()["items"]] == [DEMO_TASK["nombre"]]
    assert client.get(f"/api/v1/cohorts/{DEMO_COHORT_ID}/competency-roster", headers=teacher).status_code == 200
    assert client.get("/api/v1/cohorts/COH-DATA-2027A/assignments", headers=teacher).status_code == 200


def test_the_activity_has_a_rubric_and_is_still_open_on_the_defence_day(db, enabled):
    load_demo_chain(db)
    [assignment] = demo_assignments(db)
    assert assignment.status == "published" and assignment.rubric == DEMO_TASK["rubrica"]
    assert assignment.due_at.tzinfo is not None
    assert assignment.due_at.date().isoformat() > "2026-12-10"


def test_a_second_run_creates_nothing(db, enabled):
    load_demo_chain(db)
    [role], [assignment] = teacher_roles(db), demo_assignments(db)
    assert load_demo_chain(db) == NOTHING
    assert [row.id for row in teacher_roles(db)] == [role.id]
    assert [row.id for row in demo_assignments(db)] == [assignment.id]


def test_a_revoked_teacher_role_is_not_given_back(client, db, enabled):
    load_demo_chain(db)
    [role] = teacher_roles(db)
    role.revoked_at = utcnow()
    db.commit()
    assert load_demo_chain(db)["roles"] == 0
    [still] = teacher_roles(db)
    assert still.revoked_at is not None
    response = client.get(f"/api/v1/cohorts/{DEMO_COHORT_ID}/assignments", headers=login(client, DOCENTE))
    assert response.status_code == 403


def test_an_inactive_teacher_account_receives_nothing(db, enabled):
    db.scalars(select(User).where(User.email == DOCENTE)).one().is_active = False
    db.commit()
    assert load_demo_chain(db) == {**NOTHING, "staff": 2, "requirements": 6}
    assert_cohort_untouched(db)


def test_the_normal_cli_adds_them_to_an_already_seeded_database(db, enabled, monkeypatch):
    monkeypatch.setattr(sys, "argv", ["app.seed"])
    users_before = db.scalar(select(func.count()).select_from(User))
    seed_module.main()
    db.expire_all()
    assert len(teacher_roles(db)) == 1 and len(demo_assignments(db)) == 1
    assert db.get(CohortCompetencyFramework, DEMO_COHORT_ID) is not None
    assert db.scalar(select(func.count()).select_from(User)) == users_before + 2


def test_one_person_can_hold_recruitment_and_selection(client, db, enabled):
    load_demo_chain(db)
    me = client.get("/api/v1/auth/me", headers=login(client, "laura@gistar.example")).json()
    assert {role["role"] for role in me["roles"]} == {"captacion", "seleccion"}
    data_selector = client.get("/api/v1/auth/me", headers=login(client, "seleccion.data@gistar.example")).json()
    assert [(r["role"], r["scope_id"]) for r in data_selector["roles"]] == [("seleccion", "CONV-DATA-2027A")]


def test_a_deactivated_demo_account_is_not_recreated_or_reactivated(db, enabled):
    load_demo_chain(db)
    laura = db.scalars(select(User).where(User.email == "laura@gistar.example")).one()
    laura.is_active = False
    db.commit()
    assert load_demo_chain(db)["staff"] == 0
    db.expire_all()
    assert db.get(User, laura.id).is_active is False


def test_both_open_calls_get_requirements_a_reviewer_can_use(client, db, enabled):
    load_demo_chain(db)
    for call_id in ("CONV-IA-2027A", "CONV-DATA-2027A"):
        listed = client.get(f"/api/v1/calls/{call_id}/requirements", headers=login(client, "laura@gistar.example"))
        assert listed.status_code == 200, listed.text
        assert {item["kind"] for item in listed.json()["items"]} == {"required", "recommended"}


def test_the_voting_overview_names_who_can_sign_and_the_cohorts(client, db, enabled):
    load_demo_chain(db)
    overview = client.get("/api/v1/calls/CONV-DATA-2027A/selection-overview",
                          headers=login(client, "seleccion.data@gistar.example")).json()
    assert [cohort["id"] for cohort in overview["cohorts"]] == ["COH-DATA-2027A"]
    assert "Selección Data (demo)" in overview["voters"] and "Administración demo" in overview["voters"]
    assert "Coordinación demo" not in overview["voters"]
    assert "Docente demo" not in overview["voters"] and "Selección IA (demo)" not in overview["voters"]
