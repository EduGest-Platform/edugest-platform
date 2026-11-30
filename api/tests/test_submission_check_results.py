"""KAN-56: a teacher records test results by hand; the delivery is untouched and old drafts cannot be published."""

import uuid
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy import select

from app.core.db import SessionLocal, utcnow
from app.modules.audit.models import AuditEvent
from app.modules.identity.models import RoleAssignment, User
from app.modules.learning.models import Enrollment
from app.modules.submissions.models import Submission
from tests.conftest import CAPT_IA, CODER, COORD, DOCENTE, login

COHORT = "COH-IA"
URL = "https://example.test/coder-delivery"


@pytest.fixture
def case(client, db):
    """A delivery sent by the coder, which therefore has no results yet (the coder can never report them)."""
    teacher = login(client, DOCENTE)
    coder = login(client, CODER)
    coder_user = db.scalars(select(User).where(User.email == CODER)).one()
    enrollment = db.scalars(select(Enrollment).where(Enrollment.person_id == coder_user.person_id,
                                                    Enrollment.cohort_id == COHORT, Enrollment.estado == "activa")).one()
    assignment = client.post(f"/api/v1/cohorts/{COHORT}/assignments", headers=teacher, json={
        "title": "Synthetic check results exercise", "due_at": (utcnow() + timedelta(days=1)).isoformat(),
        "rubric": ["Synthetic criterion"]})
    assert assignment.status_code == 201, assignment.text
    path = f"/api/v1/assignments/{assignment.json()['id']}/submissions/{enrollment.id}"
    sent = client.put(path, headers=coder, json={"portfolio_url": URL})
    assert sent.status_code == 200, sent.text
    return SimpleNamespace(teacher=teacher, coder=coder, enrollment_id=enrollment.id, delivery_path=path,
                           submission_id=sent.json()["id"], sent=sent.json())


def results_path(case):
    return f"/api/v1/submissions/{case.submission_id}/check-results"


def record(client, case, passed=7, total=10, revision=1, headers=None):
    return client.put(results_path(case), headers=case.teacher if headers is None else headers,
                      json={"passed": passed, "total": total, "expected_revision": revision})


def drafts_path(case):
    return f"/api/v1/submissions/{case.submission_id}/feedback-drafts"


def stored(db, case) -> Submission:
    db.expire_all()
    return db.get(Submission, uuid.UUID(case.submission_id))


def test_recording_results_unblocks_the_draft_and_leaves_the_delivery_untouched(client, db, case):
    blocked = client.post(drafts_path(case), headers=case.teacher)
    assert blocked.status_code == 409 and blocked.json()["code"] == "feedback_without_results"
    before = stored(db, case)
    kept = (before.portfolio_url, before.first_submitted_at, before.submitted_at, before.recorded_by, before.revision,
            before.status)

    response = record(client, case)
    assert response.status_code == 200, response.text
    assert response.json()["check_results"] == {"passed": 7, "total": 10}

    after = stored(db, case)
    assert (after.portfolio_url, after.first_submitted_at, after.submitted_at, after.recorded_by, after.revision,
            after.status) == kept
    assert client.post(drafts_path(case), headers=case.teacher).status_code == 201


def test_it_is_audited_with_author_and_counts_only(client, db, case):
    record(client, case)
    db.expire_all()
    [event] = db.scalars(select(AuditEvent).where(AuditEvent.action == "submission.check_results_recorded"))
    assert event.target_id == case.submission_id
    assert event.actor_user_id == db.scalars(select(User.id).where(User.email == DOCENTE)).one()
    assert event.meta == {"revision": 1, "passed": 7, "total": 10, "previous_passed": None, "previous_total": None}


def test_an_anonymous_request_is_rejected(client, db, case):
    assert record(client, case, headers={}).status_code == 401
    assert stored(db, case).check_results is None


@pytest.mark.parametrize("who", [CODER, COORD, CAPT_IA])
def test_only_who_reviews_the_cohort_can_record(client, db, case, who):
    """The coder owns the delivery and still cannot report their own results."""
    assert record(client, case, headers=login(client, who)).status_code == 403
    assert stored(db, case).check_results is None


def test_a_teacher_without_this_cohort_is_rejected(client, db, case):
    """Same account and same teacher role: only the assignment on this cohort is revoked."""
    role = db.scalars(select(RoleAssignment).join(User, User.id == RoleAssignment.user_id).where(
        User.email == DOCENTE, RoleAssignment.scope_id == COHORT)).one()
    role.revoked_at = utcnow()
    db.commit()
    assert record(client, case).status_code == 403
    assert stored(db, case).check_results is None


@pytest.mark.parametrize("body", [
    {"passed": 11, "total": 10, "expected_revision": 1},
    {"passed": -1, "total": 10, "expected_revision": 1},
    {"passed": 0, "total": 0, "expected_revision": 1},
    {"passed": 1, "total": 10001, "expected_revision": 1},
    {"passed": 1, "total": 10},
    {"passed": 1, "total": 10, "expected_revision": 1, "portfolio_url": URL},
])
def test_invalid_bodies_store_nothing(client, db, case, body):
    assert client.put(results_path(case), headers=case.teacher, json=body).status_code == 422
    assert stored(db, case).check_results is None


def test_an_unknown_delivery_is_not_found(client, case):
    case.submission_id = str(uuid.uuid4())
    response = record(client, case)
    assert response.status_code == 404 and response.json()["code"] == "submission_not_found"


def test_results_for_a_previous_revision_are_rejected(client, db, case):
    assert client.put(case.delivery_path, headers=case.coder, json={"portfolio_url": URL + "-v2"}).status_code == 200
    response = record(client, case, revision=1)
    assert response.status_code == 409 and response.json()["code"] == "stale_review"
    assert stored(db, case).check_results is None


def test_a_new_link_discards_the_recorded_results(client, db, case):
    record(client, case)
    assert client.put(case.delivery_path, headers=case.coder, json={"portfolio_url": URL + "-v2"}).status_code == 200
    assert stored(db, case).check_results is None


def test_a_reviewed_delivery_is_closed(client, db, case):
    record(client, case)
    reviewed = client.post(f"/api/v1/submissions/{case.submission_id}/review", headers=case.teacher,
                           json={"expected_revision": 1})
    assert reviewed.status_code == 200, reviewed.text
    response = record(client, case, passed=10)
    assert response.status_code == 409 and response.json()["code"] == "submission_reviewed"
    assert stored(db, case).check_results == {"passed": 7, "total": 10}


def test_nothing_is_recorded_for_a_person_who_has_left(client, db, case):
    db.get(Enrollment, case.enrollment_id).estado = "baja_voluntaria"
    db.commit()
    response = record(client, case)
    assert response.status_code == 409 and response.json()["code"] == "enrollment_withdrawn"
    assert stored(db, case).check_results is None


def test_a_draft_written_from_old_results_cannot_be_edited_or_published(client, case):
    record(client, case, passed=7)
    old = client.post(drafts_path(case), headers=case.teacher).json()
    assert record(client, case, passed=9).status_code == 200

    listed = client.get(drafts_path(case), headers=case.teacher).json()
    assert listed["current_check_results"] == {"passed": 9, "total": 10}
    assert listed["items"][0]["check_results"] == {"passed": 7, "total": 10}  # provenance is never rewritten

    edited = client.put(f"/api/v1/feedback-drafts/{old['id']}", headers=case.teacher,
                        json={"body": "Synthetic edit", "expected_version": 1})
    approved = client.post(f"/api/v1/feedback-drafts/{old['id']}/approve", headers=case.teacher,
                           json={"expected_revision": 1})
    for response in (edited, approved):
        assert response.status_code == 409 and response.json()["code"] == "feedback_results_changed"
    assert client.get(f"/api/v1/submissions/{case.submission_id}/feedback", headers=case.coder).json()["feedback"] is None

    fresh = client.post(drafts_path(case), headers=case.teacher).json()
    assert client.post(f"/api/v1/feedback-drafts/{fresh['id']}/approve", headers=case.teacher,
                       json={"expected_revision": 1}).status_code == 200


def test_the_list_says_when_there_are_no_results(client, case):
    assert client.get(drafts_path(case), headers=case.teacher).json()["current_check_results"] is None


def test_published_feedback_is_not_rewritten_by_a_later_correction(client, case):
    record(client, case, passed=7)
    draft = client.post(drafts_path(case), headers=case.teacher).json()
    client.post(f"/api/v1/feedback-drafts/{draft['id']}/approve", headers=case.teacher, json={"expected_revision": 1})
    assert record(client, case, passed=10).status_code == 200
    published = client.get(f"/api/v1/submissions/{case.submission_id}/feedback", headers=case.coder).json()["feedback"]
    assert published["body"] == draft["body"]


def test_a_correction_keeps_the_replaced_counts_in_the_audit(client, db, case):
    record(client, case, passed=7)
    record(client, case, passed=9)
    db.expire_all()
    events = db.scalars(select(AuditEvent).where(AuditEvent.action == "submission.check_results_recorded"))
    assert {(e.meta["previous_passed"], e.meta["passed"]) for e in events} == {(None, 7), (7, 9)}


def test_the_queue_flags_a_version_written_from_other_results(client, case):
    def entry():
        queue = client.get(f"/api/v1/cohorts/{COHORT}/feedback-queue?limit=100", headers=case.teacher).json()
        return next(item for item in queue["items"] if item["submission_id"] == case.submission_id)

    record(client, case, passed=7)
    assert entry()["latest_results_current"] is None
    client.post(drafts_path(case), headers=case.teacher)
    assert entry()["latest_results_current"] is True
    record(client, case, passed=9)
    assert entry()["latest_results_current"] is False


def test_the_list_says_when_results_are_closed_by_a_review(client, case):
    record(client, case)
    assert client.get(drafts_path(case), headers=case.teacher).json()["results_editable"] is True
    client.post(f"/api/v1/submissions/{case.submission_id}/review", headers=case.teacher, json={"expected_revision": 1})
    assert client.get(drafts_path(case), headers=case.teacher).json()["results_editable"] is False


def test_an_approval_waits_for_a_correction_in_progress_and_then_refuses(client, db, case):
    """Deterministic: this session holds the delivery row, so the approval has to wait for the correction to commit.

    Without the row lock the approval would finish at once with the old results; without the guard it would publish.
    """
    record(client, case, passed=7)
    draft = client.post(drafts_path(case), headers=case.teacher).json()
    with SessionLocal() as holder:
        held = holder.scalars(select(Submission).where(Submission.id == uuid.UUID(case.submission_id))
                              .with_for_update()).one()
        held.check_results = {"passed": 9, "total": 10}
        holder.flush()
        with ThreadPoolExecutor(max_workers=1) as pool:
            approval = pool.submit(client.post, f"/api/v1/feedback-drafts/{draft['id']}/approve",
                                   headers=case.teacher, json={"expected_revision": 1})
            finished, _ = wait([approval], timeout=1.5)
            waited = not finished
            holder.commit()
            response = approval.result(timeout=30)
    assert waited, "the approval did not wait for the delivery row"
    assert response.status_code == 409 and response.json()["code"] == "feedback_results_changed"
    assert client.get(f"/api/v1/submissions/{case.submission_id}/feedback", headers=case.coder).json()["feedback"] is None
