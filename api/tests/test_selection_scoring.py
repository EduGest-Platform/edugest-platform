"""KAN-48: evaluation criteria per call, a 1-5 score per evaluator and criterion, and scores required before voting.

The scores order the discussion; the decision is still the human vote with its quorum.
"""

from concurrent.futures import ThreadPoolExecutor
from queue import Queue
from threading import Event
from time import monotonic, sleep

import pytest
from sqlalchemy import func, select, text

from app.modules.admissions.models import Application
from app.modules.audit.models import AuditEvent
from app.modules.catalog.models import Call
from app.modules.selection import scoring, service
from app.modules.selection.models import SelectionApproval, SelectionCriterion, SelectionScore
from app.modules.selection.scoring import DEFAULT_CRITERIA, add_default_criteria
from tests.conftest import ADMIN, CAPT_IA, COORD, SEL_IA, login
from tests.test_selection_decisions import IA_CALL, decide, make_application, make_cohort


@pytest.fixture
def ready(db):
    make_cohort(db)
    call = db.get(Call, IA_CALL)
    call.plazas = 999
    add_default_criteria(db, IA_CALL)  # conftest removes the demo criteria; scoring needs them back
    db.commit()
    return make_application(db, stage="evaluacion_en_curso")


def scores_path(application) -> str:
    return f"/api/v1/applications/{application.id}/selection-scores"


def criteria(client, headers) -> list[dict]:
    r = client.get(f"/api/v1/calls/{IA_CALL}/selection-criteria", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["criteria"]


def score_all(client, headers, application, value=4) -> dict:
    body = {"scores": [{"criterion_id": c["id"], "value": value, "comment": "Bien preparada"} for c in criteria(client, headers)]}
    r = client.put(scores_path(application), headers=headers, json=body)
    assert r.status_code == 200, r.text
    return r.json()


def test_every_call_starts_with_the_default_criteria_and_a_one_to_five_scale(client, ready):
    sel = login(client, SEL_IA)
    r = client.get(f"/api/v1/calls/{IA_CALL}/selection-criteria", headers=sel)
    body = r.json()
    assert [c["name"] for c in body["criteria"]] == [name for name, _ in DEFAULT_CRITERIA]
    assert [level["value"] for level in body["scale"]] == [1, 2, 3, 4, 5]
    assert body["scale"][0]["label"] == "Muy bajo" and body["scale"][-1]["label"] == "Excelente"
    assert body["can_edit"] is False
    assert client.get(f"/api/v1/calls/{IA_CALL}/selection-criteria", headers=login(client, ADMIN)).json()["can_edit"] is True


def test_a_new_call_gets_the_default_criteria(client, db):
    admin = login(client, ADMIN)
    r = client.post("/api/v1/admin/calls", headers=admin, json={
        "program_id": db.scalar(select(Call.program_id).where(Call.id == IA_CALL)), "nombre": "Convocatoria con criterios",
        "code": "CRIT1", "opens_on": "2026-12-01", "closes_on": "2027-01-31", "plazas": 20,
    })
    assert r.status_code == 201, r.text
    assert db.scalar(select(func.count()).select_from(SelectionCriterion).where(SelectionCriterion.call_id == r.json()["id"])) == len(DEFAULT_CRITERIA)


def test_voting_needs_your_scores_on_every_criterion(client, db, ready):
    sel = login(client, SEL_IA)
    refused = decide(client, sel, ready.id)
    assert refused.status_code == 409 and refused.json()["code"] == "scores_required"
    first = criteria(client, sel)[0]
    client.put(scores_path(ready), headers=sel, json={"scores": [{"criterion_id": first["id"], "value": 3}]})
    assert decide(client, sel, ready.id).json()["code"] == "scores_required"  # one criterion is not enough
    score_all(client, sel, ready)
    assert decide(client, sel, ready.id).status_code == 202  # the vote still needs the quorum
    db.expire_all()
    assert db.get(Application, ready.id).stage == "pendiente_decision_humana"


def test_scores_never_decide_the_vote_does(client, db, ready):
    sel, coord = login(client, SEL_IA), login(client, COORD)
    score_all(client, sel, ready, value=5)
    score_all(client, coord, ready, value=5)
    assert db.scalar(select(func.count()).select_from(SelectionApproval).where(SelectionApproval.application_id == ready.id)) == 0
    db.expire_all()
    assert db.get(Application, ready.id).stage == "evaluacion_en_curso"
    assert decide(client, sel, ready.id).status_code == 202
    assert decide(client, coord, ready.id).status_code == 201


def test_others_scores_show_only_after_giving_your_own(client, ready):
    sel, coord = login(client, SEL_IA), login(client, COORD)
    score_all(client, sel, ready, value=2)
    before = client.get(scores_path(ready), headers=coord).json()
    assert before["revealed"] is False and before["others"] == [] and before["summary"] == [] and before["overall"] is None
    after = score_all(client, coord, ready, value=4)
    assert after["complete"] is True and after["revealed"] is True
    assert len(after["others"]) == 1 and {s["value"] for s in after["others"][0]["scores"]} == {2}
    first = after["summary"][0]
    assert first["average"] == 3 and first["lowest"] == 2 and first["highest"] == 4 and first["count"] == 2
    assert after["overall"] == 3


def test_scores_are_one_to_five_and_can_be_corrected(client, db, ready):
    sel = login(client, SEL_IA)
    first = criteria(client, sel)[0]["id"]
    for bad in (0, 6):
        r = client.put(scores_path(ready), headers=sel, json={"scores": [{"criterion_id": first, "value": bad}]})
        assert r.status_code == 422
    client.put(scores_path(ready), headers=sel, json={"scores": [{"criterion_id": first, "value": 2}]})
    client.put(scores_path(ready), headers=sel, json={"scores": [{"criterion_id": first, "value": 5, "comment": "  "}]})
    rows = db.scalars(select(SelectionScore).where(SelectionScore.application_id == ready.id)).all()
    assert len(rows) == 1 and rows[0].value == 5 and rows[0].comment is None


def wait_for_blocked_request(db, blocker_pid, request):
    deadline = monotonic() + 5
    while monotonic() < deadline and not request.done():
        if db.scalar(text(
            "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE :pid = ANY(pg_blocking_pids(pid)))"
        ), {"pid": blocker_pid}):
            return
        sleep(0.02)
    pytest.fail("The overlapping score request did not wait for the existing transaction")


def test_overlapping_first_saves_by_one_evaluator_are_serialized(client, db, ready, monkeypatch):
    sel = login(client, SEL_IA)
    criterion_id = criteria(client, sel)[0]["id"]
    path = scores_path(ready)
    first_read = Queue()
    release = Event()
    original = scoring._my_scores

    def pause_first_read(session, actor, application_id):
        scores = original(session, actor, application_id)
        if not scores:
            first_read.put(session.scalar(text("SELECT pg_backend_pid()")))
            assert release.wait(10)
        return scores

    monkeypatch.setattr(scoring, "_my_scores", pause_first_read)

    def save(value):
        return client.put(path, headers=sel, json={"scores": [{"criterion_id": criterion_id, "value": value}]})

    with ThreadPoolExecutor(2) as pool:
        first = pool.submit(save, 2)
        try:
            blocker_pid = first_read.get(timeout=5)
            second = pool.submit(save, 5)
            wait_for_blocked_request(db, blocker_pid, second)
        finally:
            release.set()
        assert first.result(timeout=10).status_code == 200
        assert second.result(timeout=10).status_code == 200

    rows = db.scalars(select(SelectionScore).where(SelectionScore.application_id == ready.id)).all()
    assert len(rows) == 1 and rows[0].value == 5


def test_score_write_waiting_on_a_final_decision_cannot_change_closed_scores(client, db, ready, monkeypatch):
    sel, coord = login(client, SEL_IA), login(client, COORD)
    score_all(client, sel, ready)
    score_all(client, coord, ready)
    criterion_id = criteria(client, sel)[0]["id"]
    application_id = ready.id
    path = scores_path(ready)
    assert decide(client, sel, application_id).status_code == 202
    voting = Queue()
    release = Event()
    original = service.require_complete_scores

    def pause_final_vote(session, actor, application):
        original(session, actor, application)
        voting.put(session.scalar(text("SELECT pg_backend_pid()")))
        assert release.wait(10)

    monkeypatch.setattr(service, "require_complete_scores", pause_final_vote)

    with ThreadPoolExecutor(2) as pool:
        decision = pool.submit(decide, client, coord, application_id)
        try:
            blocker_pid = voting.get(timeout=5)
            save = pool.submit(client.put, path, headers=sel, json={
                "scores": [{"criterion_id": criterion_id, "value": 1}],
            })
            wait_for_blocked_request(db, blocker_pid, save)
        finally:
            release.set()
        assert decision.result(timeout=10).status_code == 201
        response = save.result(timeout=10)

    assert response.status_code == 409 and response.json()["code"] == "scoring_closed"
    assert set(db.scalars(select(SelectionScore.value).where(SelectionScore.application_id == application_id))) == {4}


def test_only_people_who_decide_can_score_and_only_during_selection(client, db, ready):
    r = client.put(scores_path(ready), headers=login(client, CAPT_IA),
                   json={"scores": [{"criterion_id": criteria(client, login(client, SEL_IA))[0]["id"], "value": 3}]})
    assert r.status_code == 403
    closed = make_application(db, stage="enviada")
    sel = login(client, SEL_IA)
    r = client.put(scores_path(closed), headers=sel, json={"scores": [{"criterion_id": criteria(client, sel)[0]["id"], "value": 3}]})
    assert r.status_code == 409 and r.json()["code"] == "scoring_closed"


def test_only_administration_changes_the_criteria_and_retired_ones_keep_their_scores(client, db, ready):
    sel, admin = login(client, SEL_IA), login(client, ADMIN)
    current = criteria(client, admin)
    score_all(client, sel, ready)
    body = {"criteria": [{"id": current[0]["id"], "name": "Motivación", "description": "Por qué quiere formarse"},
                         {"name": "Experiencia previa", "description": ""}]}
    assert client.put(f"/api/v1/calls/{IA_CALL}/selection-criteria", headers=sel, json=body).status_code == 403
    r = client.put(f"/api/v1/calls/{IA_CALL}/selection-criteria", headers=admin, json=body)
    assert r.status_code == 200, r.text
    assert [c["name"] for c in r.json()["criteria"]] == ["Motivación", "Experiencia previa"]
    # The retired criteria and their scores stay; the new one has to be scored before the next vote.
    assert db.scalar(select(func.count()).select_from(SelectionCriterion).where(SelectionCriterion.active.is_(False))) == len(DEFAULT_CRITERIA) - 1
    assert db.scalar(select(func.count()).select_from(SelectionScore).where(SelectionScore.application_id == ready.id)) == len(DEFAULT_CRITERIA)
    assert decide(client, sel, ready.id).json()["code"] == "scores_required"
    actions = list(db.scalars(select(AuditEvent.action).where(AuditEvent.target_id == IA_CALL)))
    assert "call.selection_criteria_updated" in actions


def test_criteria_names_must_be_distinct(client):
    admin = login(client, ADMIN)
    r = client.put(f"/api/v1/calls/{IA_CALL}/selection-criteria", headers=admin,
                   json={"criteria": [{"name": "Motivación"}, {"name": "motivación"}]})
    assert r.status_code == 409 and r.json()["code"] == "duplicate_criterion"


def test_the_audit_log_keeps_no_comment_text(client, db, ready):
    score_all(client, login(client, SEL_IA), ready)
    meta = db.scalar(select(AuditEvent.meta).where(AuditEvent.action == "selection.scored"))
    assert meta == {"criteria": len(DEFAULT_CRITERIA)}
