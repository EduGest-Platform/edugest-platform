"""KAN-164: a person changes the number of places of a call, also while the cohort is running."""

import pytest
from sqlalchemy import select

from app.core.authz import Principal
from app.core.db import SessionLocal
from app.modules.audit.models import AuditEvent
from app.modules.catalog.models import Call
from app.modules.identity.models import RoleAssignment, User
from app.modules.selection import capacity_service
from app.modules.selection import service as selection_service
from app.modules.selection.capacity_schemas import CallPlacesWrite
from app.modules.selection.models import CallPlacesChange
from tests.conftest import ADMIN, ASPIRANTE, CAPT_DATA, CAPT_IA, CODER, COORD, DOCENTE, SEL_IA, login
from tests.test_admission_withdrawal import (
    admitted_application,
    count,
    held_together,
    in_parallel,
    make_user,
    overview,
    while_paused_at,
    withdraw,
)
from tests.test_seat_reuse import start_cohort
from tests.test_selection_decisions import (  # noqa: F401  (the autouse fixture sets quorum 1 for single-person admissions)
    IA_CALL,
    _single_signature_calls,
    decide,
    enrollments_of,
    make_application,
    stage_of,
)

PLACES = f"/api/v1/calls/{IA_CALL}/places"
REASON = "Motivo sintético reservado del cambio de plazas"


def places(client, who):
    response = client.get(PLACES, headers=who)
    assert response.status_code == 200, response.text
    return response.json()


def change(client, who, plazas, version=None, reason=REASON, **extra):
    """Without a version, sends the current one, as a screen that has just loaded the places would."""
    if version is None:
        version = client.get(PLACES, headers=login(client, ADMIN)).json()["version"]
    return client.put(PLACES, json={"plazas": plazas, "expected_version": version, "reason": reason, **extra}, headers=who)


def current_plazas(db) -> int:
    db.expire_all()
    return db.get(Call, IA_CALL).plazas


@pytest.mark.parametrize("account", [ADMIN, CAPT_IA, SEL_IA, COORD])
def test_one_authorised_person_changes_the_places_with_a_reason(client, db, account):
    who = login(client, account)
    before = current_plazas(db)
    response = change(client, who, before + 2)
    assert response.status_code == 200, response.text
    assert response.json()["plazas"] == current_plazas(db) == before + 2
    (entry,) = places(client, who)["changes"]
    assert (entry["plazas_before"], entry["plazas_after"], entry["reason"]) == (before, before + 2, REASON)
    assert entry["actor"]
    row = db.scalars(select(AuditEvent).where(AuditEvent.action == "call.places_updated")).one()
    assert (row.meta["plazas_before"], row.meta["plazas"]) == (before, before + 2)
    assert REASON not in str(row.meta)


@pytest.mark.parametrize("account", [DOCENTE, CAPT_DATA, ASPIRANTE, CODER])
def test_other_profiles_cannot_read_or_change_the_places(client, db, account):
    who = login(client, account)
    before = current_plazas(db)
    assert client.get(PLACES, headers=who).status_code == 403
    assert change(client, who, before + 1).status_code == 403
    assert current_plazas(db) == before and count(db, CallPlacesChange) == 0


@pytest.mark.parametrize("role, scope_type, scope_id", [
    ("docente", "program", "P-IA"), ("seleccion", "call", "CONV-DATA-2027A"), ("coordinacion", "program", "P-DATA"),
])
def test_teachers_and_other_scopes_are_denied(client, db, role, scope_type, scope_id):
    who = login(client, make_user(db, role, scope_type, scope_id))
    before = current_plazas(db)
    assert client.get(PLACES, headers=who).status_code == 403
    assert change(client, who, before + 1).status_code == 403
    assert current_plazas(db) == before


def test_a_session_a_known_call_and_a_valid_body_are_required(client, db):
    admin = login(client, ADMIN)
    before = current_plazas(db)
    assert client.get(PLACES).status_code == 401
    assert change(client, {}, before + 1, 0).status_code == 401
    assert client.get("/api/v1/calls/NO-EXISTE/places", headers=admin).status_code == 404
    for response in (change(client, admin, -1), change(client, admin, 1001), change(client, admin, "30"),
                     change(client, admin, before + 1, reason="  "), change(client, admin, before + 1, extra=1),
                     change(client, admin, before + 1, -1),
                     client.put(PLACES, json={"plazas": before + 1, "reason": REASON}, headers=admin)):
        assert response.status_code == 422, response.text
    assert current_plazas(db) == before


def test_places_never_go_below_the_occupied_ones(client, db):
    admitted_application(client, db)
    admin = login(client, ADMIN)
    state = places(client, admin)
    refused = change(client, admin, state["occupied"] - 1)
    assert (refused.status_code, refused.json()["code"]) == (409, "places_below_occupied")
    assert current_plazas(db) == state["plazas"]
    assert change(client, admin, state["occupied"]).json()["free_places"] == 0


def test_a_stale_screen_does_not_overwrite_another_change(client, db):
    admin = login(client, ADMIN)
    before = current_plazas(db)
    assert change(client, admin, before + 5, 0).status_code == 200
    stale = change(client, login(client, COORD), before + 1, 0)
    assert (stale.status_code, stale.json()["code"]) == (409, "places_changed_meanwhile")
    assert current_plazas(db) == before + 5


def test_a_late_retry_cannot_undo_a_later_change_back_to_the_same_figure(client, db):
    admin = login(client, ADMIN)
    before = current_plazas(db)
    assert change(client, admin, before + 5, 0).status_code == 200
    assert change(client, admin, before, 1).status_code == 200
    replay = change(client, admin, before + 5, 0)
    assert (replay.status_code, replay.json()["code"]) == (409, "places_changed_meanwhile")
    assert current_plazas(db) == before and count(db, CallPlacesChange) == 2


def test_a_repeated_change_leaves_one_history_entry_and_the_read_is_audited(client, db):
    admin = login(client, ADMIN)
    before = current_plazas(db)
    assert change(client, admin, before + 1, 0).status_code == 200
    views = count(db, AuditEvent, AuditEvent.action == "call.places_viewed")
    response = client.put(PLACES, json={"plazas": before + 1, "expected_version": 0, "reason": REASON}, headers=admin)
    assert response.status_code == 200 and response.json()["version"] == 1
    assert count(db, CallPlacesChange) == 1
    assert count(db, AuditEvent, AuditEvent.action == "call.places_updated") == 1
    assert count(db, AuditEvent, AuditEvent.action == "call.places_viewed") == views + 1


def test_two_simultaneous_changes_apply_only_one(client, db, monkeypatch):
    admin = login(client, ADMIN)
    before = current_plazas(db)
    held_together(monkeypatch, capacity_service, "_check_change")
    bodies = [{"plazas": before + extra, "expected_version": 0, "reason": REASON} for extra in (1, 2)]
    responses = in_parallel(*[lambda c, body=body: c.put(PLACES, json=body, headers=admin) for body in bodies])
    assert sorted(r.status_code for r in responses) == [200, 409]
    assert count(db, CallPlacesChange) == 1


def test_update_returns_its_own_capacity_and_version_if_another_change_commits(db, monkeypatch):
    before = current_plazas(db)
    user = db.scalar(select(User).where(User.email == ADMIN))
    assignments = db.scalars(select(RoleAssignment).where(RoleAssignment.user_id == user.id)).all()
    actor = Principal(user=user, assignments=assignments)
    commit = db.commit

    def commit_then_update_again():
        commit()
        with SessionLocal() as second_db:
            second = capacity_service.change_places(
                second_db, actor, IA_CALL, CallPlacesWrite(plazas=before + 2, expected_version=1, reason=REASON),
            )
        assert (second.plazas, second.version) == (before + 2, 2)

    monkeypatch.setattr(db, "commit", commit_then_update_again)
    first = capacity_service.change_places(
        db, actor, IA_CALL, CallPlacesWrite(plazas=before + 1, expected_version=0, reason=REASON),
    )

    assert (first.plazas, first.version) == (before + 1, 1)
    assert [entry.plazas_after for entry in first.changes] == [before + 1]
    assert current_plazas(db) == before + 2


def test_read_refreshes_capacity_after_a_concurrent_change(client, db, monkeypatch):
    admin = login(client, ADMIN)
    before = current_plazas(db)
    require_access = capacity_service._require_access

    def authorize_then_update(actor, call):
        original = require_access(actor, call)
        monkeypatch.setattr(capacity_service, "_require_access", require_access)
        with SessionLocal() as second_db:
            capacity_service.change_places(
                second_db, actor, IA_CALL, CallPlacesWrite(plazas=before + 1, expected_version=0, reason=REASON),
            )
        return original

    monkeypatch.setattr(capacity_service, "_require_access", authorize_then_update)
    response = client.get(PLACES, headers=admin)
    assert response.status_code == 200, response.text
    body = response.json()
    assert (body["plazas"], body["version"]) == (before + 1, 1)


@pytest.mark.parametrize("first", ["change", "admission"])
def test_lowering_the_places_and_admitting_at_once_lets_only_one_win(client, db, monkeypatch, first):
    admitted_application(client, db)
    admin = login(client, ADMIN)
    occupied = places(client, admin)["occupied"]
    assert change(client, admin, occupied + 1).status_code == 200
    candidate = make_application(db).id
    body = {"plazas": occupied, "expected_version": 1, "reason": REASON}

    def lower(c):
        return c.put(PLACES, json=body, headers=admin)

    def admit(c):
        return decide(c, admin, candidate)

    if first == "change":
        lowered, admitted, waited = while_paused_at(monkeypatch, capacity_service, "_check_change", lower, admit)
        expected = (200, 409, "no_places_left")
        refused = admitted
    else:
        admitted, lowered, waited = while_paused_at(monkeypatch, selection_service, "take_place", admit, lower)
        expected = (409, 201, "places_below_occupied")
        refused = lowered
    assert waited
    assert (lowered.status_code, admitted.status_code, refused.json()["code"]) == expected
    after = places(client, admin)
    assert after["occupied"] <= after["plazas"]


def test_added_places_are_new_even_after_a_released_one_was_filled_again(client, db):
    """One released place is refilled in time; a place added later has no reuse deadline."""
    leaver = admitted_application(client, db)
    admin = login(client, ADMIN)
    assert withdraw(client, admin, leaver.id).status_code == 201
    replacement = make_application(db)
    assert decide(client, admin, replacement.id).status_code == 201
    assert places(client, admin)["released_free_places"] == 0
    start_cohort(db, 200)
    plazas = current_plazas(db)
    assert change(client, admin, plazas + 1).status_code == 200
    newcomer = make_application(db)
    assert decide(client, admin, newcomer.id).status_code == 201


def test_adding_a_place_does_not_reopen_a_released_one(client, db):
    leaver = admitted_application(client, db)
    admin = login(client, ADMIN)
    assert withdraw(client, admin, leaver.id).status_code == 201
    start_cohort(db, 200)
    plazas = current_plazas(db)
    assert change(client, admin, plazas + 1).status_code == 200
    first, second = make_application(db), make_application(db)
    assert decide(client, admin, first.id).status_code == 201
    assert decide(client, admin, second.id).json()["code"] == "seat_reuse_closed"


def test_removing_a_free_place_takes_the_released_one_first(client, db):
    leaver = admitted_application(client, db)
    admin = login(client, ADMIN)
    assert withdraw(client, admin, leaver.id).status_code == 201
    state = places(client, admin)
    assert state["released_free_places"] == 1
    after = change(client, admin, state["occupied"]).json()
    assert (after["free_places"], after["released_free_places"]) == (0, 0)


def test_changing_the_places_promotes_nobody_and_the_overview_follows(client, db):
    admin = login(client, ADMIN)
    waiting = make_application(db, stage="lista_espera")
    before = current_plazas(db)
    assert change(client, admin, before + 3).status_code == 200
    assert stage_of(db, waiting) == "lista_espera" and enrollments_of(db, waiting) == []
    assert overview(client, admin)["plazas"] == before + 3


def test_removing_one_of_two_free_places_removes_the_released_one(client, db):
    """One released and one never-filled place: the one that stays is new, so it has no reuse deadline."""
    leaver = admitted_application(client, db)
    admin = login(client, ADMIN)
    assert withdraw(client, admin, leaver.id).status_code == 201
    assert change(client, admin, current_plazas(db) + 1).status_code == 200
    start_cohort(db, 200)
    after = change(client, admin, current_plazas(db) - 1).json()
    assert (after["free_places"], after["released_free_places"]) == (1, 0)
    assert decide(client, admin, make_application(db).id).status_code == 201


def test_a_departure_from_an_overfull_call_leaves_added_places_new(client, db):
    """Only inconsistent data can leave more people than places; a place added afterwards must still be new."""
    leaver = admitted_application(client, db)
    admin = login(client, ADMIN)
    occupied = places(client, admin)["occupied"]
    db.get(Call, IA_CALL).plazas = occupied - 1
    db.commit()
    assert withdraw(client, admin, leaver.id).status_code == 201
    after = change(client, admin, occupied).json()
    assert (after["free_places"], after["released_free_places"]) == (1, 0)


def test_the_first_vote_of_a_quorum_does_not_take_a_released_place(client, db):
    leaver = admitted_application(client, db)
    admin = login(client, ADMIN)
    assert withdraw(client, admin, leaver.id).status_code == 201
    db.get(Call, IA_CALL).selection_quorum = 2
    db.commit()
    candidate = make_application(db)
    assert decide(client, login(client, SEL_IA), candidate.id).status_code == 202
    assert places(client, admin)["released_free_places"] == 1
    assert decide(client, login(client, COORD), candidate.id).status_code == 201
    assert places(client, admin)["released_free_places"] == 0


def test_the_public_offer_shows_the_new_capacity_without_a_publication_step(client, db):
    admin = login(client, ADMIN)
    before = current_plazas(db)
    version = db.get(Call, IA_CALL).publication_version
    assert change(client, admin, before + 4).status_code == 200
    public = client.get(f"/api/v1/public/courses/{IA_CALL}")
    assert public.status_code == 200, public.text
    assert public.json()["capacity"] == before + 4
    db.expire_all()
    assert db.get(Call, IA_CALL).publication_version == version
