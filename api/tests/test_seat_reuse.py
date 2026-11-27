"""KAN-164: how long a released place may be filled, and who can change that period."""

from datetime import date, datetime, timedelta, timezone
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import select

from app.core.errors import UserFacingError
from app.modules.audit.models import AuditEvent
from app.modules.catalog.models import Call, Cohort
from app.modules.selection import places
from app.modules.selection.places import add_months
from tests.conftest import ADMIN, ASPIRANTE, CAPT_DATA, CAPT_IA, CODER, COORD, DOCENTE, SEL_IA, login
from tests.test_admission_withdrawal import admitted_application, make_user, overview, withdraw
from tests.test_selection_decisions import (  # noqa: F401  (the autouse fixture sets quorum 1 for single-person admissions)
    IA_CALL,
    IA_COHORT,
    _single_signature_calls,
    decide,
    make_application,
    stage_of,
)

POLICY = f"/api/v1/calls/{IA_CALL}/seat-reuse-policy"


def today_in_cohort(db) -> date:
    return datetime.now(timezone.utc).astimezone(ZoneInfo(db.get(Cohort, IA_COHORT).timezone)).date()


def start_cohort(db, days_ago: int) -> None:
    db.get(Cohort, IA_COHORT).inicio = today_in_cohort(db) - timedelta(days=days_ago)
    db.commit()


def released_place(client, db):
    application = admitted_application(client, db)
    admin = login(client, ADMIN)
    assert withdraw(client, admin, application.id).status_code == 201
    return admin


@pytest.mark.parametrize("day, months, expected", [
    (date(2027, 3, 1), 3, date(2027, 6, 1)),
    (date(2026, 11, 30), 3, date(2027, 2, 28)),
    (date(2027, 11, 15), 3, date(2028, 2, 15)),
    (date(2027, 1, 31), 1, date(2027, 2, 28)),
    (date(2027, 3, 1), 0, date(2027, 3, 1)),
    (date(2027, 3, 1), 24, date(2029, 3, 1)),
])
def test_calendar_months(day, months, expected):
    assert add_months(day, months) == expected


@pytest.mark.parametrize("months, days_ago, status", [(0, 0, 201), (0, 1, 409), (3, 60, 201), (3, 200, 409)])
def test_a_released_place_is_open_until_the_deadline_included(client, db, months, days_ago, status):
    admin = released_place(client, db)
    db.get(Call, IA_CALL).seat_reuse_months = months
    start_cohort(db, days_ago)
    candidate = make_application(db)
    response = decide(client, admin, candidate.id)
    assert response.status_code == status, response.text
    if status == 409:
        assert response.json()["code"] == "seat_reuse_closed"
        assert stage_of(db, candidate) == "pendiente_decision_humana"


def test_after_the_deadline_the_vacancy_is_still_visible(client, db):
    admin = released_place(client, db)
    start_cohort(db, 200)
    body = overview(client, admin)
    assert body["free_places"] == 1 and len(body["vacancies"]) == 1
    assert body["vacancies"][0]["reusable_until"] < today_in_cohort(db).isoformat()


def test_a_never_filled_place_is_not_limited_by_the_deadline(client, db):
    admin = released_place(client, db)
    db.get(Call, IA_CALL).plazas += 1
    start_cohort(db, 200)
    first, second = make_application(db), make_application(db)
    assert decide(client, admin, first.id).status_code == 201
    assert decide(client, admin, second.id).json()["code"] == "seat_reuse_closed"


def test_extending_the_period_reopens_the_released_place(client, db):
    admin = released_place(client, db)
    start_cohort(db, 200)
    candidate = make_application(db)
    assert decide(client, admin, candidate.id).json()["code"] == "seat_reuse_closed"
    assert client.put(POLICY, json={"seat_reuse_months": 12}, headers=login(client, CAPT_IA)).status_code == 200
    assert decide(client, admin, candidate.id).status_code == 201


@pytest.mark.parametrize("account", [ADMIN, CAPT_IA, SEL_IA, COORD])
def test_one_authorised_person_reads_and_changes_the_period(client, db, account):
    who = login(client, account)
    assert client.get(POLICY, headers=who).json() == {"seat_reuse_months": 3}
    assert client.put(POLICY, json={"seat_reuse_months": 5}, headers=who).json() == {"seat_reuse_months": 5}
    db.expire_all()
    assert db.get(Call, IA_CALL).seat_reuse_months == 5
    row = db.scalars(select(AuditEvent).where(AuditEvent.action == "call.seat_reuse_policy_updated")).one()
    assert (row.meta["seat_reuse_months_before"], row.meta["seat_reuse_months"]) == (3, 5)


@pytest.mark.parametrize("account", [DOCENTE, CAPT_DATA, ASPIRANTE, CODER])
def test_others_cannot_read_or_change_the_period(client, db, account):
    who = login(client, account)
    assert client.get(POLICY, headers=who).status_code == 403
    assert client.put(POLICY, json={"seat_reuse_months": 12}, headers=who).status_code == 403
    db.expire_all()
    assert db.get(Call, IA_CALL).seat_reuse_months == 3


@pytest.mark.parametrize("role, scope_type, scope_id", [
    ("docente", "program", "P-IA"), ("docente", "call", IA_CALL),
    ("seleccion", "call", "CONV-DATA-2027A"), ("coordinacion", "program", "P-DATA"),
])
def test_teachers_and_other_scopes_cannot_read_or_change_the_period(client, db, role, scope_type, scope_id):
    who = login(client, make_user(db, role, scope_type, scope_id))
    assert client.get(POLICY, headers=who).status_code == 403
    assert client.put(POLICY, json={"seat_reuse_months": 12}, headers=who).status_code == 403
    db.expire_all()
    assert db.get(Call, IA_CALL).seat_reuse_months == 3


def test_the_deadline_uses_the_date_in_the_cohort_time_zone(db):
    cohort = Cohort(id="COH-TZ", program_id="P-IA", nombre="Cohorte sintética", inicio=date(2027, 3, 1), fin=date(2027, 9, 30),
                    timezone="Europe/Madrid")
    call = db.get(Call, IA_CALL)
    call.plazas, call.seat_reuse_months = 1, 0
    with patch.object(places, "occupied_places", return_value=0), patch.object(places, "released_places", return_value=1):
        places.check_free_place(db, call, cohort, datetime(2027, 3, 1, 22, 59, tzinfo=timezone.utc))
        with pytest.raises(UserFacingError):
            places.check_free_place(db, call, cohort, datetime(2027, 3, 1, 23, 0, tzinfo=timezone.utc))
    db.rollback()


def test_the_period_needs_a_session_a_known_call_and_valid_months(client, db):
    admin = login(client, ADMIN)
    assert client.get(POLICY).status_code == 401
    assert client.get("/api/v1/calls/NO-EXISTE/seat-reuse-policy", headers=admin).status_code == 404
    for body in ({"seat_reuse_months": -1}, {"seat_reuse_months": 25}, {"seat_reuse_months": "3"}, {"seat_reuse_months": 3, "extra": 1}, {}):
        assert client.put(POLICY, json=body, headers=admin).status_code == 422
