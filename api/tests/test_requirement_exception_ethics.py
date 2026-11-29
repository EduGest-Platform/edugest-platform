"""KAN-154 · exceptional requirement conditions and the ethical record they leave behind.

Complements test_requirement_reviews.py and test_preselection_review_journey.py: closing or revoking an
exception, who may do it, two people resolving it at once, and where its free-text reason must not appear.
"""

import logging
import time
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text

from app.core.db import SessionLocal
from app.main import app
from app.modules.audit.models import AuditEvent
from app.modules.identity.models import RoleAssignment, User
from app.modules.requirements.models import RequirementReview
from tests.conftest import ADMIN, ASPIRANTE, CAPT_DATA, CAPT_IA, CODER, COORD, DOCENTE, SEL_IA, login, new_application
from tests.test_admission_outcome_journeys import invite, mutation_snapshot, request

CALL = "CONV-IA-2027A"
COHORT = "COH-IA-2027A"  # fed by CALL
REF = "exception-document-v1"
OPENING_REASON = "Synthetic-restricted-opening-7731"
CLOSING_REASON = "Synthetic-restricted-closing-8842"


@pytest.fixture
def candidate(client):
    """A new application whose call has one required requirement."""
    request(client, "POST", f"/calls/{CALL}/requirements", login(client, ADMIN), {
        "ref": REF, "code": "exception-document", "label": "Synthetic document", "kind": "required",
    }, expected=201)
    receipt = request(client, "POST", "/applications", body=new_application(), expected=201)
    return receipt, f"/applications/{receipt['id']}"


def review_path(path: str) -> str:
    return f"{path}/requirement-reviews/{REF}"


def open_exception(client, path, actor) -> dict:
    return request(client, "PUT", review_path(path), actor,
                   {"result": "exception_under_review", "reason": OPENING_REASON}, expected=201)


def change(client, path, actor, result, version, expected=200, reason=CLOSING_REASON) -> dict:
    body = {"result": result, "reason": reason, "expected_version": version}
    return request(client, "PUT", review_path(path), actor, body, expected=expected)


def history(client, path, actor) -> list[dict]:
    return request(client, "GET", f"{review_path(path)}/history", actor)["items"]


def review_audit(db, receipt) -> list[AuditEvent]:
    db.expire_all()
    return db.scalars(select(AuditEvent).where(
        AuditEvent.target_id == receipt["id"],
        AuditEvent.action.in_(["requirement_review.created", "requirement_review.revised"]),
    ).order_by(AuditEvent.id)).all()


def attribution(entry: dict) -> tuple:
    return entry["result"], entry["reviewer"], entry["reason"], entry["reviewed_at"]


def test_rejecting_an_exception_keeps_both_human_entries_and_rejects_nobody(client, db, candidate):
    receipt, path = candidate
    recruiter, selector = login(client, CAPT_IA), login(client, SEL_IA)
    before = mutation_snapshot(db, receipt)

    opened = open_exception(client, path, recruiter)
    rejected = change(client, path, selector, "not_met", version=1)

    entries = history(client, path, selector)
    assert [attribution(entry) for entry in entries] == [attribution(opened), attribution(rejected)]
    assert opened["reviewer"] != rejected["reviewer"]
    assert mutation_snapshot(db, receipt) == before
    assert [(row.meta["from_result"], row.meta["result"]) for row in review_audit(db, receipt)] == [
        (None, "exception_under_review"), ("exception_under_review", "not_met"),
    ]
    evaluation = request(client, "POST", f"{path}/requirement-prefilter", selector, {"requirement_refs": [REF]})
    assert evaluation["unresolved_required_refs"] == [REF]
    assert evaluation["human_review_required"] is True
    assert evaluation["proposed_action"] == "human_review"


def test_revoking_an_approved_exception_does_not_erase_the_approval(client, db, candidate):
    receipt, path = candidate
    recruiter, selector, admin = login(client, CAPT_IA), login(client, SEL_IA), login(client, ADMIN)
    before = mutation_snapshot(db, receipt)

    opened = open_exception(client, path, recruiter)
    approved = change(client, path, selector, "exception_approved", version=1)
    change(client, path, selector, "exception_under_review", version=2, expected=409)  # no silent reopening
    revoked = change(client, path, admin, "not_met", version=2, reason="Synthetic approval withdrawn")

    entries = history(client, path, admin)
    assert [attribution(entry) for entry in entries] == [attribution(item) for item in (opened, approved, revoked)]
    assert [entry["reason"] for entry in entries] == [OPENING_REASON, CLOSING_REASON, "Synthetic approval withdrawn"]
    assert len({entry["reviewer"] for entry in entries}) == 3
    assert [row.meta["revision"] for row in review_audit(db, receipt)] == [1, 2, 3]
    assert mutation_snapshot(db, receipt) == before


def assign_to_the_candidates_cohort(db, teacher_email) -> None:
    """The seeded teacher works on other cohorts: give it the one this candidate's call feeds."""
    teacher = db.scalar(select(User).where(User.email == teacher_email))
    db.add(RoleAssignment(user_id=teacher.id, role="docente", scope_type="cohort", scope_id=COHORT))
    db.commit()


# PO 27/11/2026: coordination and teachers hold the exception permission, so they may also undo an
# exception, leaving the requirement as not met. Outside an exception they cannot record met / not met.
@pytest.mark.parametrize("approved_first", [False, True], ids=["under-review", "approved"])
@pytest.mark.parametrize("email", [COORD, DOCENTE], ids=["coordination", "teacher"])
def test_exception_only_roles_may_undo_an_exception_but_not_review_the_requirement(client, db, candidate, email, approved_first):
    receipt, path = candidate
    if email == DOCENTE:
        assign_to_the_candidates_cohort(db, email)
    actor, selector = login(client, email), login(client, SEL_IA)
    open_exception(client, path, selector)
    version = 1
    if approved_first:
        version = change(client, path, selector, "exception_approved", version=version)["version"]

    undone = change(client, path, actor, "not_met", version=version)
    change(client, path, actor, "met", version=undone["version"], expected=403)
    change(client, path, actor, "not_met", version=undone["version"], expected=403)

    assert history(client, path, selector)[-1]["reviewer"] == undone["reviewer"]
    assert len(review_audit(db, receipt)) == undone["version"]


def test_out_of_scope_and_anonymous_users_cannot_resolve_an_open_exception(client, db, candidate):
    receipt, path = candidate
    selector = login(client, SEL_IA)
    open_exception(client, path, selector)
    before = review_audit(db, receipt)

    for email in (DOCENTE, CAPT_DATA, ASPIRANTE, CODER):
        outsider = login(client, email)
        for result in ("exception_approved", "not_met"):
            change(client, path, outsider, result, version=1, expected=403)
    for result in ("exception_approved", "not_met"):
        body = {"result": result, "reason": CLOSING_REASON, "expected_version": 1}
        request(client, "PUT", review_path(path), body=body, expected=401)

    assert [entry["result"] for entry in history(client, path, selector)] == ["exception_under_review"]
    assert [row.id for row in review_audit(db, receipt)] == [row.id for row in before]


def _wait_until_both_requests_are_blocked(observer, pending, timeout_seconds=30) -> None:
    waiting = text("SELECT count(*) FROM pg_stat_activity "
                   "WHERE datname = current_database() AND wait_event_type = 'Lock'")
    deadline = time.monotonic() + timeout_seconds
    while observer.scalar(waiting) < 2:
        for future in pending:
            if future.done():
                early = future.result()
                pytest.fail(f"a resolution answered without waiting: {early.status_code} {early.text}")
        assert time.monotonic() < deadline, "the two resolutions never waited on the review row"
        observer.rollback()
        time.sleep(0.05)


def test_two_people_resolving_the_same_exception_at_once_leave_one_decision(client, db, candidate):
    receipt, path = candidate
    selector, admin = login(client, SEL_IA), login(client, ADMIN)
    open_exception(client, path, selector)

    def resolve(actor, result):
        with TestClient(app) as own_client:
            body = {"result": result, "reason": CLOSING_REASON, "expected_version": 1}
            return own_client.put(f"/api/v1{review_path(path)}", headers=actor, json=body)

    with SessionLocal() as lock_holder, SessionLocal() as observer, ThreadPoolExecutor(max_workers=2) as pool:
        lock_holder.execute(select(RequirementReview).with_for_update()).scalars().one()
        try:
            pending = [pool.submit(resolve, selector, "exception_approved"), pool.submit(resolve, admin, "not_met")]
            _wait_until_both_requests_are_blocked(observer, pending)
        finally:
            lock_holder.rollback()
        responses = [future.result(timeout=30) for future in pending]

    assert sorted(response.status_code for response in responses) == [200, 409]
    winner = next(response.json() for response in responses if response.status_code == 200)
    loser = next(response.json() for response in responses if response.status_code == 409)
    # The stale-version conflict, not the forbidden-transition one that also answers 409.
    assert loser["detail"].startswith("La revisión ha cambiado")
    entries = history(client, path, selector)
    assert [entry["revision"] for entry in entries] == [1, 2]
    assert attribution(entries[-1]) == attribution(winner)
    assert [row.meta["result"] for row in review_audit(db, receipt)] == ["exception_under_review", winner["result"]]


def test_exception_reason_stays_out_of_logs_errors_and_the_handoff_record(client, db, candidate, caplog):
    receipt, path = candidate
    recruiter, outsider = login(client, CAPT_IA), login(client, CAPT_DATA)
    caplog.set_level(logging.INFO)

    open_exception(client, path, recruiter)
    refused = [
        change(client, path, outsider, "exception_approved", version=1, expected=403),
        change(client, path, recruiter, "exception_approved", version=7, expected=409),
        change(client, path, recruiter, "met", version=1, expected=409),
        # Reason too long, and a body without `result`: both would echo the reason if 422 returned inputs.
        request(client, "PUT", review_path(path), recruiter,
                {"result": "exception_approved", "reason": CLOSING_REASON + "x" * 500, "expected_version": 1}, expected=422),
        request(client, "PUT", review_path(path), recruiter,
                {"reason": CLOSING_REASON, "expected_version": 1}, expected=422),
    ]
    invitation = invite(client, path, recruiter)
    change(client, path, recruiter, "exception_approved", version=1)
    saved = [entry["reason"] for entry in history(client, path, recruiter)]
    handoff = request(client, "GET", f"{path}/preselection-decisions", recruiter)

    assert saved == [OPENING_REASON, CLOSING_REASON]
    assert "/requirement-reviews/{requirement_ref}" in caplog.text  # the access log did capture these requests
    assert invitation["evidence"] == {"unresolved_requirement_reviews": 1}
    assert handoff["items"] == [invitation]
    audit_meta = [row.meta for row in db.scalars(select(AuditEvent).where(AuditEvent.target_id == receipt["id"]))]
    assert len([meta for meta in audit_meta if "requirement_ref" in meta and "revision" in meta]) == 2
    for exposed in (caplog.text, str(refused), str(handoff), str(audit_meta)):
        assert OPENING_REASON not in exposed
        assert CLOSING_REASON not in exposed
