"""KAN-143: every stage/decision pair, cohort and call scope limits, teacher role limits and the board's stage filter."""

import pytest
from sqlalchemy import select

from app.core.db import utcnow
from app.modules.admissions.models import STAGES
from app.modules.identity.models import RoleAssignment, User
from app.modules.preselection.models import DECISIONS
from tests.conftest import ADMIN, CAPT_IA, DOCENTE, SEL_IA, login
from tests.test_preselection_closure import (
    DATA_CALL,
    IA_CALL,
    IA_CLOSED_CALL,
    decide,
    history,
    make_application,
    silent_for,
    snapshot,
    stage_of,
)

# ---------- every stage against every pre-selection decision ----------

# Written out by hand on purpose: deriving it from the service constants would only repeat the implementation.
# Each cell is (HTTP status, resulting stage) when allowed, or (409, error code) when refused.
ENDED = (409, "preselection_ended")
AFTER_ADMISSION = (409, "withdrawal_after_admission")
NO_WITHDRAWAL = (409, "withdrawal_not_available")


def _open_stage(stage: str) -> dict:
    return {
        "convocada": (201, "convocada"),
        "retirada_expresa": (201, "retirada"),
        "silencio_confirmado": (201, "retirada"),
        "silencio_reprogramado": (201, stage),
    }


def _closed_stage(withdrawal: tuple) -> dict:
    return {"convocada": ENDED, "retirada_expresa": withdrawal, "silencio_confirmado": ENDED, "silencio_reprogramado": ENDED}


TRANSITIONS = {
    "enviada": _open_stage("enviada"),
    "requisitos_en_revision": _open_stage("requisitos_en_revision"),
    "convocada": _closed_stage((201, "retirada")),
    "evaluacion_en_curso": _closed_stage((201, "retirada")),
    "pendiente_decision_humana": _closed_stage((201, "retirada")),
    "admitida": _closed_stage(AFTER_ADMISSION),
    "lista_espera": _closed_stage(NO_WITHDRAWAL),
    "no_admitida": _closed_stage(NO_WITHDRAWAL),
    "retirada": _closed_stage(NO_WITHDRAWAL),
}
CELLS = [(stage, decision) for stage, row in TRANSITIONS.items() for decision in row]


def test_the_transition_table_covers_every_stage_and_decision():
    """A new stage or decision must be classified here before the suite passes again."""
    assert set(TRANSITIONS) == set(STAGES)
    assert all(set(row) == set(DECISIONS) for row in TRANSITIONS.values())


@pytest.mark.parametrize(("stage", "decision"), CELLS)
def test_each_stage_accepts_or_refuses_each_decision(client, db, stage, decision):
    target = make_application(db, stage=stage)
    silent_for(db, target)  # enough evidence, so a refusal can only come from the stage
    before = snapshot(db, target)
    expected_status, expected = TRANSITIONS[stage][decision]

    response = decide(client, login(client, ADMIN), target.id, decision)

    assert response.status_code == expected_status, response.text
    if expected_status == 409:
        assert response.json()["code"] == expected
        assert snapshot(db, target) == before
        return
    assert (response.json()["from_stage"], response.json()["to_stage"]) == (stage, expected)
    assert stage_of(db, target) == expected
    # One decision, one CRM entry and one audit row.
    assert snapshot(db, target)[1:] == tuple(count + 1 for count in before[1:])


# ---------- cohort scope: a teacher reaches only the calls that feed their current cohorts ----------

DATA_CLOSED_CALL = "CONV-DATA-2026B"
COHORT_OF_CALL = {IA_CLOSED_CALL: "COH-IA", DATA_CLOSED_CALL: "COH-DATA"}


def revoke_cohort(db, email: str, cohort_id: str) -> None:
    assignment = db.scalar(
        select(RoleAssignment)
        .join(User, User.id == RoleAssignment.user_id)
        .where(
            User.email == email,
            RoleAssignment.scope_type == "cohort",
            RoleAssignment.scope_id == cohort_id,
            RoleAssignment.revoked_at.is_(None),
        )
    )
    assert assignment is not None
    assignment.revoked_at = utcnow()
    db.commit()


def preselection_reads(client, headers, call_id: str, application_id) -> list:
    return [
        history(client, headers, application_id),
        client.get(f"/api/v1/calls/{call_id}/silence-review", headers=headers),
        client.get(f"/api/v1/calls/{call_id}/preselection-policy", headers=headers),
    ]


@pytest.mark.parametrize("revoked_call", COHORT_OF_CALL)
def test_revoking_a_cohort_closes_its_preselection_on_the_same_session(client, db, revoked_call):
    """Teachers read and decide pre-selection through their cohorts (PO decision, docs/reports/KAN-153-preselection-closure.md)."""
    kept_call = next(call_id for call_id in COHORT_OF_CALL if call_id != revoked_call)
    targets = {call_id: make_application(db, call_id) for call_id in COHORT_OF_CALL}
    unassigned = make_application(db, IA_CALL)  # same program as COH-IA, but it feeds a cohort the teacher does not have
    teacher = login(client, DOCENTE)
    for call_id, target in targets.items():
        assert [r.status_code for r in preselection_reads(client, teacher, call_id, target.id)] == [200, 200, 200]
    assert [r.status_code for r in preselection_reads(client, teacher, IA_CALL, unassigned.id)] == [403, 403, 403]

    revoke_cohort(db, DOCENTE, COHORT_OF_CALL[revoked_call])

    revoked, kept = targets[revoked_call], targets[kept_call]
    before = snapshot(db, revoked)
    refused = preselection_reads(client, teacher, revoked_call, revoked.id)
    refused += [decide(client, teacher, revoked.id, decision) for decision in DECISIONS]
    assert [r.status_code for r in refused] == [403] * len(refused)
    assert {r.json()["code"] for r in refused} == {"no_scope_permission"}
    assert snapshot(db, revoked) == before

    assert [r.status_code for r in preselection_reads(client, teacher, kept_call, kept.id)] == [200, 200, 200]
    assert decide(client, teacher, kept.id).status_code == 201


@pytest.mark.parametrize("call_id", COHORT_OF_CALL)
def test_cohort_scope_never_opens_the_dossier_or_the_shared_board(client, db, call_id):
    """Deciding on pre-selection through a cohort does not grant `applications.read` or `applications.crm`.

    The reminder routes are the ones that matter here: they do resolve cohort scopes, so they would open
    if the teacher role gained either permission. The dossier, list and inbox ignore cohort scopes.
    """
    target = make_application(db, call_id)
    teacher = login(client, DOCENTE)
    dossier = f"/api/v1/applications/{target.id}"
    reminder = {"task_ref": "synthetic-docs-v1", "kind": "documentation", "due_at": "2026-01-01T09:00:00Z", "synthetic_only": True}

    assert client.get(f"{dossier}/simulated-reminders", headers=teacher).status_code == 403  # applications.read
    assert client.post(f"{dossier}/simulated-reminders", headers=teacher, json=reminder).status_code == 403  # applications.crm
    assert client.get(dossier, headers=teacher).status_code == 403
    assert client.get("/api/v1/applications", headers=teacher).status_code == 403
    assert client.get("/api/v1/recruitment/inbox", headers=teacher).status_code == 403


def test_a_teacher_in_scope_cannot_take_the_admission_decision_or_change_policies(client, db):
    """Other suites refuse the teacher on calls outside their cohorts; this call is inside one.

    On the three selection routes the 403 comes from the role itself. The two policy routes ignore cohort
    scopes, so there it only shows that a cohort-only teacher cannot change them.
    """
    target = make_application(db, IA_CLOSED_CALL, stage="pendiente_decision_humana")
    teacher = login(client, DOCENTE)
    assert history(client, teacher, target.id).status_code == 200  # positive control: the call is in scope
    before = snapshot(db, target)
    decisions = f"/api/v1/applications/{target.id}/selection-decisions"
    call = f"/api/v1/calls/{IA_CLOSED_CALL}"
    silence_policy = {"silence_days": 7, "silence_max_contacts": 2, "silence_warning_contacts": 1}
    admission = {"decision": "admitida", "reason": "Synthetic forbidden admission", "cohort_id": "COH-IA"}

    refused = [
        client.post(decisions, headers=teacher, json=admission),
        client.get(decisions, headers=teacher),
        client.get(f"{call}/selection-overview", headers=teacher),
        client.put(f"{call}/selection-policy", headers=teacher, json={"selection_quorum": 1}),
        client.put(f"{call}/preselection-policy", headers=teacher, json=silence_policy),
    ]

    assert [r.status_code for r in refused] == [403] * len(refused), [r.text for r in refused]
    assert snapshot(db, target) == before


def test_a_call_scope_does_not_reach_another_call_of_the_same_program(client, db):
    """Selección is assigned to one call; captación, scoped to the program, is the positive control."""
    target = make_application(db, IA_CLOSED_CALL)
    outsider = login(client, SEL_IA)
    dossier = f"/api/v1/applications/{target.id}"
    before = snapshot(db, target)

    refused = [client.get(dossier, headers=outsider), history(client, outsider, target.id), decide(client, outsider, target.id)]

    assert [r.status_code for r in refused] == [403, 403, 403]
    assert snapshot(db, target) == before
    assert client.get(dossier, headers=login(client, CAPT_IA)).status_code == 200


# ---------- shared board: filtering by stage never widens the scope ----------


def board(client, headers, **params) -> dict:
    response = client.get("/api/v1/applications", headers=headers, params={"limit": 200, **params})
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("account", [CAPT_IA, SEL_IA])
@pytest.mark.parametrize("stage", STAGES)
def test_stage_filter_never_lists_or_counts_foreign_applications(client, db, account, stage):
    own = make_application(db, IA_CALL, stage=stage)
    sibling = make_application(db, IA_CLOSED_CALL, stage=stage)  # same program, another call
    foreign = make_application(db, DATA_CALL, stage=stage)
    # Captación is scoped to the program; selección only to one of its calls.
    visible, hidden = ([own, sibling], [foreign]) if account == CAPT_IA else ([own], [sibling, foreign])
    headers = login(client, account)

    listed = board(client, headers, stage=stage)

    ids = {item["id"] for item in listed["items"]}
    assert {str(a.id) for a in visible} <= ids and ids.isdisjoint(str(a.id) for a in hidden)
    assert listed["total"] == len(listed["items"])
    assert {(item["program_id"], item["stage"]) for item in listed["items"]} == {("P-IA", stage)}
    # Positive control: the search does find what is in scope.
    assert [item["id"] for item in board(client, headers, stage=stage, q=own.codigo)["items"]] == [str(own.id)]
    for application in hidden:
        for narrower in ({"call_id": application.call_id}, {"q": application.codigo}):
            assert board(client, headers, stage=stage, **narrower) == {"items": [], "total": 0}, narrower
