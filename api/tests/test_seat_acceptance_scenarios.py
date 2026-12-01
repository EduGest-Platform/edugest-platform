"""KAN-163: the ten PO acceptance scenarios of 2026-11-22 for places, reconciled with KAN-164 (PR #344).

Scenarios already proven by a named test are listed in docs/reports/KAN-163-acceptance-matrix.md and not repeated here.
This file adds the ones that had no test of their own: the last place filling the call (1), formalising an enrollment
without a second place (2), repeated resignations releasing nothing more (5), a waiting applicant taking a released
place (7) and the history surviving a withdrawal (10). Synthetic data only.
"""

import pytest
from sqlalchemy import select

from app.modules.admissions.models import ApplicationEvent
from app.modules.audit.models import AuditEvent
from app.modules.catalog.models import Call
from tests.conftest import ADMIN, SEL_IA, login
from tests.test_admission_withdrawal import accreditation, admitted_application, overview, withdraw
from tests.test_selection_decisions import (  # noqa: F401  (the autouse fixture sets quorum 1 for single-person admissions)
    IA_CALL,
    accept_place,
    _single_signature_calls,
    decide,
    enrollments_of,
    leave_one_place,
    make_application,
    make_cohort,
    stage_of,
)


FORMALISED = pytest.mark.parametrize("formalised", [False, True], ids=["resignation", "withdrawal"])


def released_places(client, who) -> int:
    return client.get(f"/api/v1/calls/{IA_CALL}/places", headers=who).json()["released_free_places"]


def leave(client, db, application, formalised):
    """Brings the admission to the state before leaving: with the enrollment formalised (a withdrawal) or not (a resignation)."""
    if formalised:
        accreditation(client, db, application, "accredit")


def event_ids(db, application) -> set:
    db.expire_all()
    return set(db.scalars(select(ApplicationEvent.id).where(ApplicationEvent.application_id == application.id)))


def places(client, who) -> tuple[int, int]:
    body = overview(client, who)
    return body["occupied"], body["free_places"]


def test_scenario_1_the_last_place_is_admitted_and_fills_the_call(client, db):
    make_cohort(db)
    leave_one_place(db)
    admin = login(client, ADMIN)
    application = make_application(db)
    occupied, free = places(client, admin)
    assert free == 1

    assert decide(client, admin, application.id).status_code == 201
    assert places(client, admin) == (occupied + 1, 0)
    assert places(client, admin)[0] == db.get(Call, IA_CALL).plazas
    # KAN-49: accepting the place creates the enrollment and takes no second place.
    assert enrollments_of(db, application) == []
    accept_place(client, application.id)
    assert places(client, admin) == (occupied + 1, 0) and len(enrollments_of(db, application)) == 1


def test_scenario_2_formalising_the_enrollment_does_not_take_a_second_place(client, db):
    application = admitted_application(client, db)  # admission takes the last place and creates the enrollment
    admin = login(client, ADMIN)
    other = make_application(db)
    taken = places(client, admin)
    assert taken[1] == 0

    for action in ("accredit", "revoke", "accredit"):
        accreditation(client, db, application, action)

    assert places(client, admin) == taken, "Formalisation changes the enrollment documents, never the places."
    assert len(enrollments_of(db, application)) == 1
    assert decide(client, admin, other.id).json()["code"] == "no_places_left"


@FORMALISED
def test_scenario_5_repeating_a_resignation_releases_no_more_places(client, db, formalised):
    application = admitted_application(client, db)
    db.get(Call, IA_CALL).plazas += 2  # never-filled places must not be mistaken for released ones
    db.commit()
    admin = login(client, ADMIN)
    leave(client, db, application, formalised)
    occupied_before, free_before = places(client, admin)
    assert withdraw(client, admin, application.id).status_code == 201
    released = places(client, admin)
    assert released == (occupied_before - 1, free_before + 1), "Exactly one place leaves the occupied count."
    assert released[1] == 3 and released_places(client, admin) == 1

    for who in (admin, login(client, SEL_IA)):
        again = withdraw(client, who, application.id)
        assert again.status_code == 200, again.text
    assert places(client, admin) == released and released_places(client, admin) == 1
    assert len(overview(client, admin)["vacancies"]) == 1


@FORMALISED
def test_scenario_7_a_waiting_applicant_takes_the_released_place_once(client, db, formalised):
    application = admitted_application(client, db)
    admin = login(client, ADMIN)
    leave(client, db, application, formalised)
    first, second = make_application(db, stage="lista_espera"), make_application(db, stage="lista_espera")
    assert decide(client, admin, first.id).json()["code"] == "no_places_left"
    assert withdraw(client, admin, application.id).status_code == 201

    promoted = decide(client, admin, first.id)
    assert promoted.status_code == 201, promoted.text
    accept_place(client, first.id)
    assert stage_of(db, first) == "admitida" and len(enrollments_of(db, first)) == 1
    assert decide(client, admin, second.id).json()["code"] == "no_places_left"
    assert stage_of(db, second) == "lista_espera" and enrollments_of(db, second) == []


@FORMALISED
def test_scenario_10_the_history_survives_a_withdrawal(client, db, formalised):
    application = admitted_application(client, db)
    admin, selector = login(client, ADMIN), login(client, SEL_IA)
    leave(client, db, application, formalised)
    events_before = event_ids(db, application)
    assert withdraw(client, admin, application.id).status_code == 201

    history = client.get(f"/api/v1/applications/{application.id}/selection-decisions", headers=selector)
    assert history.status_code == 200, history.text
    assert [row["decision"] for row in history.json()["items"]] == ["admitida"]
    (enrollment,) = enrollments_of(db, application)
    assert enrollment.estado == "baja_voluntaria", "The enrollment is kept, marked as left, never deleted."
    assert events_before < event_ids(db, application), "Every earlier event is kept and the departure adds more."
    actions = set(db.scalars(select(AuditEvent.action).where(AuditEvent.target_id == str(application.id))))
    assert {"selection.decided", "admission.withdrawn"} <= actions
