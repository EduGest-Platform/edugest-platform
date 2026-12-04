"""KAN-164: resignation or voluntary withdrawal of an admitted person. It releases exactly one place and keeps history."""

import threading
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import date, timedelta
from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.core import audit
from app.core.config import settings
from app.core.db import utcnow
from app.core.errors import UserFacingError
from app.core.security import hash_password
from app.main import app
from app.modules.admissions.models import Application, ApplicationEvent
from app.modules.attendance.models import AttendanceRecord, AttendanceSession
from app.modules.attendance.schemas import RecordWrite
from app.modules.attendance import service as attendance_service
from app.modules.attendance.service import save_record
from app.modules.audit.models import AuditEvent
from app.modules.catalog.models import Cohort
from app.modules.competencies import service as competencies_service
from app.modules.competencies.models import CohortCompetencyFramework, Competency, CompetencyAssessment, CompetencyFramework
from app.modules.identity.models import RoleAssignment, User
from app.modules.learning import documentation_service
from app.modules.learning.models import Enrollment
from app.modules.selection import service as selection_service
from app.modules.selection import withdrawal_service
from app.modules.selection.models import AdmissionWithdrawal, SelectionDecision
from app.modules.selection.places import add_months
from app.modules.submissions import service as submissions_service
from app.modules.submissions.models import Assignment, Submission
from tests.conftest import ADMIN, ASPIRANTE, CAPT_IA, CODER, COORD, DOCENTE, SEL_IA, login
from tests.test_selection_decisions import (  # noqa: F401  (the autouse fixture sets quorum 1 for single-person admissions)
    accept_place,
    IA_CALL,
    IA_COHORT,
    _single_signature_calls,
    decide,
    enrollments_of,
    leave_one_place,
    make_application,
    make_cohort,
    stage_of,
)

REASON = "Motivo sintético reservado de la salida"


def withdraw(client, who, application_id, reason=REASON, **extra):
    return client.post(f"/api/v1/applications/{application_id}/admission-withdrawals", json={"reason": reason, **extra}, headers=who)


def overview(client, who):
    return client.get(f"/api/v1/calls/{IA_CALL}/selection-overview", headers=who).json()


def admitted_application(client, db, headers=None):
    """A synthetic admission in the test cohort, taking the last free place of the call."""
    cohort = make_cohort(db)
    # Relative to today, so the period to refill a released place never expires with the calendar.
    cohort.inicio = date.today() + timedelta(days=30)
    cohort.fin = cohort.inicio + timedelta(days=180)
    leave_one_place(db)
    application = make_application(db)
    response = decide(client, headers or login(client, ADMIN), application.id)
    assert response.status_code == 201, response.text
    accept_place(client, application.id)
    return application


def accreditation(client, db, application, action):
    (enrollment,) = enrollments_of(db, application)
    response = client.post(
        f"/api/v1/enrollments/{enrollment.id}/documentation/{action}",
        json={"expected_version": enrollment.documentation_version}, headers=login(client, ADMIN),
    )
    assert response.status_code == 200, response.text


def make_user(db, role=None, scope_type=None, scope_id=None, person_id=None) -> str:
    email = f"kan164.{uuid4().hex}@example.test"
    user = User(email=email, display_name="Cuenta Sintética", password_hash=hash_password(settings.demo_password), person_id=person_id)
    db.add(user)
    db.flush()
    if role:
        db.add(RoleAssignment(user_id=user.id, role=role, scope_type=scope_type, scope_id=scope_id))
    db.commit()
    return email


def count(db, model, *conditions) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(model).where(*conditions))


def state_of(db, application) -> tuple:
    """Everything a rejected or repeated request must leave untouched."""
    return (
        stage_of(db, application),
        [e.estado for e in enrollments_of(db, application)],
        count(db, AdmissionWithdrawal),
        count(db, ApplicationEvent, ApplicationEvent.application_id == application.id),
        count(db, AuditEvent, AuditEvent.action == "admission.withdrawn"),
    )


def in_parallel(*requests):
    """Runs each request(client) on its own client, all released at the same moment."""
    barrier = threading.Barrier(len(requests))

    def run(request):
        with TestClient(app) as client:
            barrier.wait()
            return request(client)

    with ThreadPoolExecutor(max_workers=len(requests)) as pool:
        return list(pool.map(run, requests))


def held_together(monkeypatch, module, name, parties=2):
    """Holds each request right after `module.name`. With the row locks the others cannot get there, so the gate breaks."""
    original = getattr(module, name)
    gate = threading.Barrier(parties, timeout=2)

    def held(*args, **kwargs):
        result = original(*args, **kwargs)
        try:
            gate.wait()
        except threading.BrokenBarrierError:
            pass  # expected with the locks
        return result

    monkeypatch.setattr(module, name, held)


def while_paused_at(monkeypatch, module, name, first, second):
    """Pauses `first` after `module.name`, while it holds its locks, and reports whether `second` had to wait for it."""
    original = getattr(module, name)
    reached, resume = threading.Event(), threading.Event()

    def paused(*args, **kwargs):
        result = original(*args, **kwargs)
        if not reached.is_set():
            reached.set()
            assert resume.wait(20)
        return result

    monkeypatch.setattr(module, name, paused)
    with TestClient(app) as one, TestClient(app) as two, ThreadPoolExecutor(max_workers=2) as pool:
        running_first = pool.submit(first, one)
        assert reached.wait(20)
        running_second = pool.submit(second, two)
        done, _ = wait([running_second], timeout=2)
        resume.set()
        return running_first.result(20), running_second.result(20), not done


# ---------- the two kinds of leaving ----------


def test_resignation_before_formalisation_cancels_the_admission_and_keeps_its_history(client, db):
    application = admitted_application(client, db)
    response = withdraw(client, login(client, SEL_IA), application.id)
    assert response.status_code == 201, response.text
    body = response.json()
    assert (body["kind"], body["cohort_id"], body["reason"]) == ("renuncia", IA_COHORT, REASON)
    assert stage_of(db, application) == "retirada"
    (enrollment,) = enrollments_of(db, application)
    assert enrollment.estado == "baja_voluntaria" and str(enrollment.id) == body["enrollment_id"]
    assert count(db, SelectionDecision, SelectionDecision.application_id == application.id) == 1


@pytest.mark.parametrize("actions", [["accredit"], ["accredit", "revoke"]], ids=["accredited", "revoked_later"])
def test_leaving_after_formalisation_is_a_withdrawal_that_keeps_the_admission(client, db, actions):
    application = admitted_application(client, db)
    for action in actions:
        accreditation(client, db, application, action)
    response = withdraw(client, login(client, COORD), application.id)
    assert response.status_code == 201, response.text
    assert response.json()["kind"] == "baja"
    assert stage_of(db, application) == "admitida"
    assert [e.estado for e in enrollments_of(db, application)] == ["baja_voluntaria"]


@pytest.mark.parametrize("formalised", [False, True], ids=["resignation", "withdrawal"])
def test_exactly_one_place_is_released(client, db, formalised):
    application = admitted_application(client, db)
    admin = login(client, ADMIN)
    first, second = make_application(db), make_application(db)
    assert decide(client, admin, first.id).json()["code"] == "no_places_left"
    if formalised:
        accreditation(client, db, application, "accredit")
    before = overview(client, admin)
    assert withdraw(client, admin, application.id).status_code == 201
    after = overview(client, admin)
    assert (before["free_places"], after["free_places"]) == (0, 1)
    assert after["occupied"] == before["occupied"] - 1
    assert decide(client, admin, first.id).status_code == 201
    assert decide(client, admin, second.id).json()["code"] == "no_places_left"


def test_the_team_gets_one_vacancy_notice_and_nobody_is_promoted(client, db):
    application = admitted_application(client, db)
    waiting = make_application(db, stage="lista_espera")
    admin = login(client, ADMIN)
    for _ in range(2):
        withdraw(client, admin, application.id)
    body = overview(client, login(client, SEL_IA))
    (notice,) = body["vacancies"]
    assert (notice["application_id"], notice["kind"], notice["cohort_id"]) == (str(application.id), "renuncia", IA_COHORT)
    assert notice["reusable_until"] == add_months(db.get(Cohort, IA_COHORT).inicio, 3).isoformat()
    assert body["seat_reuse_months"] == 3
    assert REASON not in str(body)
    assert stage_of(db, waiting) == "lista_espera" and enrollments_of(db, waiting) == []


def test_reason_stays_out_of_crm_and_audit(client, db):
    application = admitted_application(client, db)
    assert withdraw(client, login(client, SEL_IA), application.id).status_code == 201
    db.expire_all()
    events = list(db.scalars(select(ApplicationEvent).where(ApplicationEvent.application_id == application.id)))
    assert any(e.resumen.startswith("Renuncia a la plaza") for e in events)
    assert all(REASON not in e.resumen for e in events)
    row = db.scalars(select(AuditEvent).where(AuditEvent.action == "admission.withdrawn")).one()
    assert row.meta["kind"] == "renuncia" and REASON not in str(row.meta)


def test_nothing_changes_when_the_audit_cannot_be_written(client, db, monkeypatch):
    application = admitted_application(client, db)
    admin = login(client, ADMIN)
    before = state_of(db, application)

    def fail(*args, **kwargs):
        raise RuntimeError("synthetic audit failure")

    monkeypatch.setattr(audit, "record", fail)
    assert withdraw(client, admin, application.id).status_code == 500
    assert state_of(db, application) == before


# ---------- idempotency and concurrency ----------


def test_a_repeated_request_returns_the_first_record_and_changes_nothing(client, db):
    application = admitted_application(client, db)
    admin = login(client, ADMIN)
    first = withdraw(client, admin, application.id)
    before = state_of(db, application)
    repeat = withdraw(client, login(client, COORD), application.id, reason="Otro motivo sintético")
    assert (first.status_code, repeat.status_code) == (201, 200)
    assert repeat.json() == first.json()
    assert state_of(db, application) == before


def test_reading_the_record_through_a_repeat_is_audited_without_the_reason(client, db):
    application = admitted_application(client, db)
    withdraw(client, login(client, ADMIN), application.id)
    teacher = make_user(db, "docente", "cohort", IA_COHORT)
    assert withdraw(client, login(client, teacher), application.id, reason="Lectura sintética").status_code == 200
    db.expire_all()
    row = db.scalars(select(AuditEvent).where(AuditEvent.action == "admission.withdrawal_viewed")).one()
    assert row.actor_user_id == db.scalar(select(User.id).where(User.email == teacher))
    assert REASON not in str(row.meta) and "Lectura sintética" not in str(row.meta)


def test_simultaneous_requests_release_one_place_and_leave_one_trace(client, db, monkeypatch):
    application = admitted_application(client, db)
    headers = login(client, ADMIN)
    free_before = overview(client, headers)["free_places"]
    held_together(monkeypatch, withdrawal_service, "_check_can_leave")
    responses = in_parallel(*[lambda c: withdraw(c, headers, application.id)] * 2)
    assert sorted(r.status_code for r in responses) == [200, 201]
    assert len({r.json()["id"] for r in responses}) == 1
    assert state_of(db, application)[2] == 1 and state_of(db, application)[4] == 1
    after = overview(client, headers)
    assert after["free_places"] == free_before + 1 and len(after["vacancies"]) == 1


def test_two_admissions_cannot_both_take_the_released_place(client, db, monkeypatch):
    application = admitted_application(client, db)
    headers = login(client, ADMIN)
    assert withdraw(client, headers, application.id).status_code == 201
    candidates = [make_application(db).id, make_application(db).id]
    held_together(monkeypatch, selection_service, "check_free_place")
    responses = in_parallel(*[lambda c, i=i: decide(c, headers, i) for i in candidates])
    assert sorted(r.status_code for r in responses) == [201, 409]
    assert overview(client, headers)["free_places"] == 0


def test_an_admission_waits_for_a_release_in_progress_and_then_takes_the_place(client, db, monkeypatch):
    application = admitted_application(client, db)
    headers = login(client, ADMIN)
    candidate = make_application(db).id
    release, admission, waited = while_paused_at(
        monkeypatch, withdrawal_service, "_apply",
        lambda c: withdraw(c, headers, application.id), lambda c: decide(c, headers, candidate),
    )
    assert waited
    assert (release.status_code, admission.status_code) == (201, 201)
    body = overview(client, headers)
    assert (body["free_places"], body["occupied"]) == (0, body["plazas"])


def test_accreditation_waits_for_a_release_in_progress_and_is_refused(client, db, monkeypatch):
    application = admitted_application(client, db)
    headers = login(client, ADMIN)
    (enrollment,) = enrollments_of(db, application)
    path = f"/api/v1/enrollments/{enrollment.id}/documentation/accredit"
    release, accredit, waited = while_paused_at(
        monkeypatch, withdrawal_service, "_apply",
        lambda c: withdraw(c, headers, application.id),
        lambda c: c.post(path, json={"expected_version": 1}, headers=headers),
    )
    assert waited
    assert (release.json()["kind"], accredit.status_code) == ("renuncia", 409)
    assert stage_of(db, application) == "retirada"


def test_a_release_waits_for_an_accreditation_in_progress_and_is_a_withdrawal(client, db, monkeypatch):
    application = admitted_application(client, db)
    headers = login(client, ADMIN)
    (enrollment,) = enrollments_of(db, application)
    path = f"/api/v1/enrollments/{enrollment.id}/documentation/accredit"
    accredit, release, waited = while_paused_at(
        monkeypatch, documentation_service, "require_accreditation_eligibility",
        lambda c: c.post(path, json={"expected_version": 1}, headers=headers),
        lambda c: withdraw(c, headers, application.id),
    )
    assert waited
    assert (accredit.status_code, release.json()["kind"]) == (200, "baja")
    assert stage_of(db, application) == "admitida"


# ---------- permissions ----------


@pytest.mark.parametrize("account", [ADMIN, SEL_IA, COORD])
def test_profiles_with_permission_in_scope_record_it(client, db, account):
    application = admitted_application(client, db)
    assert withdraw(client, login(client, account), application.id).status_code == 201


def test_the_teacher_of_the_cohort_records_it(client, db):
    application = admitted_application(client, db)
    teacher = make_user(db, "docente", "cohort", IA_COHORT)
    assert withdraw(client, login(client, teacher), application.id).status_code == 201


@pytest.mark.parametrize("account", [CAPT_IA, DOCENTE, ASPIRANTE, CODER])
def test_profiles_without_permission_change_nothing(client, db, account):
    application = admitted_application(client, db)
    who = login(client, account)
    before = state_of(db, application)
    response = withdraw(client, who, application.id)
    assert (response.status_code, response.json()["code"]) == (403, "no_scope_permission")
    assert state_of(db, application) == before


@pytest.mark.parametrize("role, scope_type, scope_id", [
    ("seleccion", "call", "CONV-DATA-2027A"), ("coordinacion", "program", "P-DATA"), ("docente", "cohort", "COH-DATA"),
])
def test_another_scope_is_denied_even_after_the_record_exists(client, db, role, scope_type, scope_id):
    application = admitted_application(client, db)
    outsider = login(client, make_user(db, role, scope_type, scope_id))
    assert withdraw(client, outsider, application.id).status_code == 403
    assert withdraw(client, login(client, ADMIN), application.id).status_code == 201
    replay = withdraw(client, outsider, application.id)
    assert replay.status_code == 403 and REASON not in replay.text


def test_staff_cannot_record_their_own_admission(client, db):
    application = admitted_application(client, db)
    own_account = make_user(db, "admin", "global", None, person_id=application.person_id)
    before = state_of(db, application)
    assert withdraw(client, login(client, own_account), application.id).status_code == 403
    assert state_of(db, application) == before


def test_a_session_is_required(client, db):
    application = admitted_application(client, db)
    assert withdraw(client, {}, application.id).status_code == 401


# ---------- requests that are refused ----------


@pytest.mark.parametrize("stage", ["pendiente_decision_humana", "lista_espera", "no_admitida", "retirada", "admitida"])
def test_without_an_admission_with_its_enrollment_there_is_nothing_to_leave(client, db, stage):
    application = make_application(db, stage=stage)
    response = withdraw(client, login(client, ADMIN), application.id)
    assert (response.status_code, response.json()["code"]) == (409, "withdrawal_needs_admission")
    assert count(db, AdmissionWithdrawal) == 0


@pytest.mark.parametrize("estado", ["finalizada", "baja_voluntaria"])
def test_an_enrollment_that_is_no_longer_active_is_not_withdrawn_again(client, db, estado):
    application = admitted_application(client, db)
    (enrollment,) = enrollments_of(db, application)
    enrollment.estado = estado
    db.commit()
    before = state_of(db, application)
    response = withdraw(client, login(client, ADMIN), application.id)
    assert (response.status_code, response.json()["code"]) == (409, "enrollment_not_active")
    assert state_of(db, application) == before


def test_unknown_application_and_invalid_bodies(client, db):
    admin = login(client, ADMIN)
    assert withdraw(client, admin, uuid4()).status_code == 404
    application = admitted_application(client, db, admin)
    for response in (withdraw(client, admin, application.id, reason="   "), withdraw(client, admin, application.id, reason="x" * 501),
                     withdraw(client, admin, application.id, kind="baja")):
        assert response.status_code == 422
    assert count(db, AdmissionWithdrawal) == 0


def test_preselection_points_to_the_admission_withdrawal(client, db):
    application = admitted_application(client, db)
    response = client.post(
        f"/api/v1/applications/{application.id}/preselection-decisions",
        json={"decision": "retirada_expresa", "reason": REASON}, headers=login(client, ADMIN),
    )
    assert response.json()["code"] == "withdrawal_after_admission"
    assert "renuncia o baja de su admisión" in response.text


# ---------- what the applicant sees ----------


def test_after_resigning_the_applicant_still_sees_the_applied_decision(client, db):
    application = admitted_application(client, db)
    owner = login(client, make_user(db, person_id=application.person_id))
    path = f"/api/v1/me/applications/{application.id}/selection-outcome"
    assert withdraw(client, login(client, ADMIN), application.id).status_code == 201
    body = client.get(path, headers=owner).json()
    assert (body["stage"], body["outcome"]) == ("retirada", "admitida")
    assert body["enrollment"]["status"] == "baja_voluntaria"
    assert REASON not in str(body)


def test_a_retired_application_without_a_resignation_shows_no_outcome(client, db):
    application = admitted_application(client, db)
    db.get(Application, application.id).stage = "retirada"
    db.commit()
    owner = login(client, make_user(db, person_id=application.person_id))
    body = client.get(f"/api/v1/me/applications/{application.id}/selection-outcome", headers=owner).json()
    assert body["outcome"] is None and body["enrollment"] is None


def test_no_first_attendance_is_saved_with_a_stale_active_enrollment(client, db):
    application = admitted_application(client, db)
    (enrollment,) = enrollments_of(db, application)
    cohort = db.get(Cohort, IA_COHORT)
    session = AttendanceSession(cohort_id=IA_COHORT, session_date=date(2020, 1, 15), shift="manana", duration_fraction=Decimal("0.5"),
                                created_by=db.scalar(select(User.id).where(User.email == ADMIN)))
    db.add(session)
    db.commit()
    stale = db.get(Enrollment, enrollment.id)
    assert stale.estado == "activa"
    assert withdraw(client, login(client, ADMIN), application.id).status_code == 201
    body = RecordWrite(status="presente", modality="presencial")
    with pytest.raises(UserFacingError) as refused:
        save_record(db, None, cohort, session, stale, body)
    assert refused.value.code == "enrollment_not_active"
    db.rollback()
    assert count(db, AttendanceRecord, AttendanceRecord.enrollment_id == enrollment.id) == 0


@pytest.mark.parametrize("formalised", [False, True], ids=["resignation", "withdrawal"])
def test_leaving_ends_academic_access_without_deleting_the_enrollment(client, db, formalised):
    application = admitted_application(client, db)
    if formalised:
        accreditation(client, db, application, "accredit")
    owner = login(client, make_user(db, person_id=application.person_id))
    (enrollment,) = enrollments_of(db, application)
    path = f"/api/v1/enrollments/{enrollment.id}/submissions"
    assert client.get(path, headers=owner).status_code == 200
    assert withdraw(client, login(client, ADMIN), application.id).status_code == 201
    assert client.get(path, headers=owner).status_code in (403, 404)
    assert count(db, Enrollment, Enrollment.person_id == application.person_id) == 1


# ---------- the enrollment route, for teachers ----------


def withdraw_by_enrollment(client, who, enrollment_id, reason=REASON):
    return client.post(f"/api/v1/enrollments/{enrollment_id}/admission-withdrawals", json={"reason": reason}, headers=who)


def test_a_cohort_teacher_finds_the_enrollment_and_records_the_departure_without_dossier_access(client, db):
    application = admitted_application(client, db)
    teacher = login(client, make_user(db, "docente", "cohort", IA_COHORT))
    summary = client.get(f"/api/v1/cohorts/{IA_COHORT}/attendance-summary", headers=teacher)
    assert summary.status_code == 200, summary.text
    (enrollment,) = enrollments_of(db, application)
    assert str(enrollment.id) in summary.text
    response = withdraw_by_enrollment(client, teacher, enrollment.id)
    assert response.status_code == 201, response.text
    assert (response.json()["kind"], stage_of(db, application)) == ("renuncia", "retirada")
    replay = withdraw_by_enrollment(client, teacher, enrollment.id)
    assert replay.status_code == 200
    for answer in (response, replay):
        assert str(application.id) not in answer.text and "application_id" not in answer.json()
    assert client.get(f"/api/v1/applications/{application.id}", headers=teacher).status_code == 403


@pytest.mark.parametrize("account", [CAPT_IA, DOCENTE, ASPIRANTE, CODER])
def test_the_enrollment_route_denies_other_profiles_and_cohorts(client, db, account):
    application = admitted_application(client, db)
    (enrollment,) = enrollments_of(db, application)
    who = login(client, account)
    before = state_of(db, application)
    response = withdraw_by_enrollment(client, who, enrollment.id)
    assert (response.status_code, response.json()["code"]) == (403, "no_scope_permission")
    assert state_of(db, application) == before


def test_the_enrollment_route_needs_a_session_a_known_enrollment_and_an_application(client, db):
    admin = login(client, ADMIN)
    assert withdraw_by_enrollment(client, {}, uuid4()).status_code == 401
    assert withdraw_by_enrollment(client, admin, uuid4()).json()["code"] == "enrollment_not_found"
    unlinked = db.scalars(select(Enrollment).where(Enrollment.application_id.is_(None))).first()
    assert withdraw_by_enrollment(client, admin, unlinked.id).json()["code"] == "withdrawal_needs_admission"
    assert withdraw_by_enrollment(client, login(client, CAPT_IA), unlinked.id).status_code == 403
    assert count(db, AdmissionWithdrawal) == 0


def test_a_documented_enrollment_is_a_withdrawal_through_the_enrollment_route(client, db):
    application = admitted_application(client, db)
    accreditation(client, db, application, "accredit")
    (enrollment,) = enrollments_of(db, application)
    response = withdraw_by_enrollment(client, login(client, ADMIN), enrollment.id)
    assert (response.status_code, response.json()["kind"]) == (201, "baja")


def test_both_routes_at_once_record_a_single_departure(client, db, monkeypatch):
    application = admitted_application(client, db)
    headers = login(client, ADMIN)
    (enrollment,) = enrollments_of(db, application)
    enrollment_id, application_id = enrollment.id, application.id
    held_together(monkeypatch, withdrawal_service, "_check_can_leave")
    responses = in_parallel(
        lambda c: withdraw(c, headers, application_id), lambda c: withdraw_by_enrollment(c, headers, enrollment_id),
    )
    assert sorted(r.status_code for r in responses) == [200, 201]
    assert state_of(db, application)[2] == 1 and state_of(db, application)[4] == 1


# ---------- no new academic records after leaving ----------


def learner_with_a_task(client, db):
    """An admitted person with a published assignment and a competency in their cohort."""
    application = admitted_application(client, db)
    (enrollment,) = enrollments_of(db, application)
    author = db.scalar(select(User.id).where(User.email == ADMIN))
    assignment = Assignment(cohort_id=IA_COHORT, title="Actividad sintética", description="Prueba", rubric=[],
                            due_at=utcnow(), status="published", created_by=author)
    framework = CompetencyFramework(program_id="P-IA", version=900, estado="borrador", created_by=author)
    db.add_all([assignment, framework])
    db.flush()
    competency = Competency(framework_id=framework.id, codigo="C1", nombre="Competencia sintética", orden=1,
                            level_1="Nivel 1", level_2="Nivel 2", level_3="Nivel 3")
    db.add(competency)
    db.flush()
    framework.estado, framework.published_at = "publicada", utcnow()  # competencies are frozen once published
    db.flush()
    db.add(CohortCompetencyFramework(cohort_id=IA_COHORT, framework_id=framework.id, assigned_by=author))
    db.commit()
    return application, enrollment.id, assignment.id, competency.id


def deliver(client, who, assignment_id, enrollment_id, link="https://github.com/synthetic-org/synthetic-repo"):
    return client.put(f"/api/v1/assignments/{assignment_id}/submissions/{enrollment_id}", json={"portfolio_url": link}, headers=who)


def assess_competency(client, who, enrollment_id, competency_id):
    return client.post(f"/api/v1/enrollments/{enrollment_id}/assessments",
                       json={"competency_id": str(competency_id), "level": 2, "evidence": "Evidencia sintética"}, headers=who)


@pytest.mark.parametrize("first_delivery_before_leaving", [False, True], ids=["new_delivery", "resubmission"])
def test_no_new_submission_or_assessment_after_leaving_and_history_stays(client, db, first_delivery_before_leaving):
    application, enrollment_id, assignment_id, competency_id = learner_with_a_task(client, db)
    teacher = login(client, make_user(db, "docente", "cohort", IA_COHORT))
    if first_delivery_before_leaving:
        assert deliver(client, teacher, assignment_id, enrollment_id).status_code == 200
        assert assess_competency(client, teacher, enrollment_id, competency_id).status_code == 201
    history = (count(db, Submission), count(db, CompetencyAssessment))
    assert withdraw_by_enrollment(client, teacher, enrollment_id).status_code == 201
    delivery = deliver(client, teacher, assignment_id, enrollment_id, "https://github.com/synthetic-org/other-repo")
    assessment = assess_competency(client, teacher, enrollment_id, competency_id)
    for response in (delivery, assessment):
        assert (response.status_code, response.json()["code"]) == (409, "enrollment_withdrawn")
    assert (count(db, Submission), count(db, CompetencyAssessment)) == history


def test_a_finished_enrollment_is_not_affected_by_the_withdrawn_rule(client, db):
    _, enrollment_id, assignment_id, competency_id = learner_with_a_task(client, db)
    db.get(Enrollment, enrollment_id).estado = "finalizada"
    db.commit()
    teacher = login(client, make_user(db, "docente", "cohort", IA_COHORT))
    assert deliver(client, teacher, assignment_id, enrollment_id).status_code == 200
    assert assess_competency(client, teacher, enrollment_id, competency_id).status_code == 201


# record kind -> (module that takes the shared lock, function it calls, status when the record goes first)
ACADEMIC_WRITES = {
    "delivery": (submissions_service, "require_not_withdrawn", 200),
    "assessment": (competencies_service, "require_not_withdrawn", 201),
    "attendance": (attendance_service, "reread_enrollment_locked", 200),
}


def academic_write(db, kind, enrollment_id, assignment_id, competency_id):
    """Returns the request a teacher sends to create the first record of that kind."""
    if kind == "delivery":
        return lambda c, who: deliver(c, who, assignment_id, enrollment_id)
    if kind == "assessment":
        return lambda c, who: assess_competency(c, who, enrollment_id, competency_id)
    session = AttendanceSession(cohort_id=IA_COHORT, session_date=date(2020, 1, 15), shift="manana", duration_fraction=Decimal("0.5"),
                                created_by=db.scalar(select(User.id).where(User.email == ADMIN)))
    db.add(session)
    db.commit()
    path = f"/api/v1/attendance-sessions/{session.id}/records/{enrollment_id}"
    return lambda c, who: c.put(path, json={"status": "presente", "modality": "presencial"}, headers=who)


@pytest.mark.parametrize("kind", ACADEMIC_WRITES)
def test_a_new_record_waits_for_a_departure_in_progress_and_is_refused(client, db, monkeypatch, kind):
    _, enrollment_id, assignment_id, competency_id = learner_with_a_task(client, db)
    write = academic_write(db, kind, enrollment_id, assignment_id, competency_id)
    teacher, admin = login(client, make_user(db, "docente", "cohort", IA_COHORT)), login(client, ADMIN)
    release, record, waited = while_paused_at(
        monkeypatch, withdrawal_service, "_apply",
        lambda c: withdraw_by_enrollment(c, admin, enrollment_id), lambda c: write(c, teacher),
    )
    assert waited
    assert (release.status_code, record.status_code) == (201, 409), record.text
    assert (count(db, Submission), count(db, CompetencyAssessment), count(db, AttendanceRecord, AttendanceRecord.enrollment_id == enrollment_id)) == (0, 0, 0)


@pytest.mark.parametrize("kind", ACADEMIC_WRITES)
def test_a_departure_waits_for_a_record_in_progress(client, db, monkeypatch, kind):
    _, enrollment_id, assignment_id, competency_id = learner_with_a_task(client, db)
    write = academic_write(db, kind, enrollment_id, assignment_id, competency_id)
    teacher, admin = login(client, make_user(db, "docente", "cohort", IA_COHORT)), login(client, ADMIN)
    module, function, created = ACADEMIC_WRITES[kind]
    record, release, waited = while_paused_at(
        monkeypatch, module, function,
        lambda c: write(c, teacher), lambda c: withdraw_by_enrollment(c, admin, enrollment_id),
    )
    assert waited
    assert (record.status_code, release.status_code) == (created, 201), record.text


def test_no_feedback_is_generated_edited_or_approved_after_leaving_and_drafts_stay(client, db):
    _, enrollment_id, assignment_id, _ = learner_with_a_task(client, db)
    teacher = login(client, make_user(db, "docente", "cohort", IA_COHORT))
    delivered = client.put(
        f"/api/v1/assignments/{assignment_id}/submissions/{enrollment_id}", headers=teacher,
        json={"portfolio_url": "https://github.com/synthetic-org/synthetic-repo", "check_results": {"passed": 1, "total": 2}},
    )
    assert delivered.status_code == 200, delivered.text
    drafts = f"/api/v1/submissions/{delivered.json()['id']}/feedback-drafts"
    first = client.post(drafts, headers=teacher)
    assert first.status_code == 201, first.text
    assert withdraw_by_enrollment(client, teacher, enrollment_id).status_code == 201
    draft = first.json()
    for response in (
        client.post(drafts, headers=teacher),
        client.put(f"/api/v1/feedback-drafts/{draft['id']}", headers=teacher,
                   json={"body": "Texto sintético posterior", "expected_version": draft["version"]}),
        client.post(f"/api/v1/feedback-drafts/{draft['id']}/approve", headers=teacher,
                    json={"expected_revision": draft["submission_revision"]}),
    ):
        assert (response.status_code, response.json()["code"]) == (409, "enrollment_withdrawn"), response.text
    kept = client.get(drafts, headers=teacher).json()["items"]
    assert [(item["version"], item["status"]) for item in kept] == [(draft["version"], "draft")]
