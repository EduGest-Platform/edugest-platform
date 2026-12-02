"""KAN-49 (PO 01/12/2026): admitted → waiting for acceptance → place accepted → coder access.

The admission takes the place but creates no enrollment. Only selection or administration record that the person
accepted it, which creates the enrollment once. No coder access before that; a resignation is still possible.
"""

import pytest
from sqlalchemy import func, select

from app.core.config import settings
from app.modules.admissions.models import ApplicationEvent
from app.modules.audit.models import AuditEvent
from app.modules.catalog.models import Call
from app.modules.learning.models import Enrollment
from app.modules.selection import acceptance, withdrawal_service
from app.modules.selection.models import AdmissionWithdrawal
from app.modules.selection.places import occupied_places
from tests.conftest import ADMIN, CAPT_IA, COORD, DOCENTE, SEL_IA, login, new_application
from tests.test_admission_withdrawal import while_paused_at

COHORT = "COH-IA-2027A"
REASON = "Synthetic decision for the place acceptance"


@pytest.fixture(autouse=True)
def demo_accounts_on(monkeypatch):
    monkeypatch.setattr(settings, "demo_learner_password", "synthetic-provisional-learner-key")


def post(client, path, actor, body=None, expected=201):
    response = client.post(f"/api/v1{path}", headers=actor, json=body)
    assert response.status_code == expected, response.text
    return response.json()


def admitted(client, email="place.acceptance@example.test"):
    """Same human journey as the product: invitation, then two different people agree on «admitida»."""
    receipt = post(client, "/applications", {}, new_application(email=email))
    path = f"/applications/{receipt['id']}"
    post(client, f"{path}/preselection-decisions", login(client, CAPT_IA), {"decision": "convocada", "reason": REASON})
    vote = {"decision": "admitida", "reason": REASON, "cohort_id": COHORT}
    post(client, f"{path}/selection-decisions", login(client, SEL_IA), vote, 202)
    post(client, f"{path}/selection-decisions", login(client, ADMIN), vote)
    return receipt["id"]


def detail(client, application_id):
    return client.get(f"/api/v1/applications/{application_id}", headers=login(client, SEL_IA)).json()


def enrollments(db, application_id):
    return db.scalar(select(func.count()).select_from(Enrollment).where(Enrollment.application_id == application_id))


def test_the_full_flow_admitted_pending_accepted_then_coder_access(client, db):
    application_id = admitted(client)
    assert detail(client, application_id)["plaza"] == "pendiente_aceptacion"
    assert enrollments(db, application_id) == 0

    accepted = post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA))
    assert accepted["cohort_id"] == COHORT and enrollments(db, application_id) == 1
    assert detail(client, application_id)["plaza"] == "aceptada"
    post(client, f"/applications/{application_id}/learner-account", login(client, ADMIN), expected=200)


def test_no_coder_access_before_the_place_is_accepted(client, db):
    application_id = admitted(client)
    refused = post(client, f"/applications/{application_id}/learner-account", login(client, ADMIN), expected=409)
    assert refused["code"] == "place_not_accepted"
    assert enrollments(db, application_id) == 0


def history_lines(db, application_id):
    return db.scalar(select(func.count()).select_from(ApplicationEvent).where(ApplicationEvent.application_id == application_id))


def test_a_retry_returns_the_same_acceptance_without_duplicating_anything(client, db):
    application_id = admitted(client)
    first = post(client, f"/applications/{application_id}/place-acceptance", login(client, ADMIN))
    lines = history_lines(db, application_id)
    audits = db.scalar(select(func.count()).select_from(AuditEvent).where(AuditEvent.action == "admission.place_accepted"))
    again = post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA), expected=200)
    assert again == first and enrollments(db, application_id) == 1
    assert history_lines(db, application_id) == lines
    assert db.scalar(select(func.count()).select_from(AuditEvent).where(AuditEvent.action == "admission.place_accepted")) == audits


def test_two_simultaneous_acceptances_create_one_enrollment(db):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as setup:
        application_id = admitted(setup)
    with TestClient(app) as one, TestClient(app) as two:
        headers = [login(one, SEL_IA), login(two, ADMIN)]
        gate = Barrier(2)

        def attempt(client, who):
            gate.wait()
            return client.post(f"/api/v1/applications/{application_id}/place-acceptance", headers=who)

        with ThreadPoolExecutor(2) as pool:
            responses = list(pool.map(attempt, [one, two], headers))
    assert sorted(r.status_code for r in responses) == [200, 201]
    assert responses[0].json()["enrollment_id"] == responses[1].json()["enrollment_id"]
    db.expire_all()
    assert enrollments(db, application_id) == 1


@pytest.mark.parametrize("account", [CAPT_IA, COORD, DOCENTE])
def test_only_selection_and_administration_record_the_acceptance(client, db, account):
    application_id = admitted(client)
    post(client, f"/applications/{application_id}/place-acceptance", login(client, account), expected=403)
    assert enrollments(db, application_id) == 0


def test_an_anonymous_request_is_rejected(client):
    application_id = admitted(client)
    assert client.post(f"/api/v1/applications/{application_id}/place-acceptance").status_code == 401


def test_the_acceptance_is_audited_with_a_fixed_history_line(client, db):
    application_id = admitted(client)
    post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA))
    event = db.scalar(select(AuditEvent).where(AuditEvent.action == "admission.place_accepted"))
    assert event is not None and event.actor_user_id is not None and event.at is not None
    lines = db.scalars(select(ApplicationEvent.resumen).where(ApplicationEvent.application_id == application_id)).all()
    assert f"Plaza aceptada: matrícula creada en la cohorte {COHORT}" in lines


def test_a_person_who_does_not_accept_resigns_and_frees_the_place(client, db):
    application_id = admitted(client)
    call_id = db.scalar(select(Call.id).where(Call.id == new_application()["call_id"]))
    before = occupied_places(db, call_id)

    withdrawal = post(client, f"/applications/{application_id}/admission-withdrawals", login(client, SEL_IA),
                      {"reason": "No acepta la plaza"})
    assert withdrawal["kind"] == "renuncia" and withdrawal["enrollment_id"] is None
    db.expire_all()
    assert occupied_places(db, call_id) == before - 1
    assert db.scalar(select(AdmissionWithdrawal.cohort_id).where(AdmissionWithdrawal.application_id == application_id)) == COHORT
    assert detail(client, application_id)["stage"] == "retirada"

    refused = post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA), expected=409)
    assert refused["code"] == "place_withdrawn"
    assert enrollments(db, application_id) == 0


@pytest.mark.parametrize("acceptance_first", [True, False])
def test_acceptance_and_resignation_serialize_and_release_one_place(client, db, monkeypatch, acceptance_first):
    application_id = admitted(client)
    call_id = new_application()["call_id"]
    occupied_before = occupied_places(db, call_id)
    released_before = db.get(Call, call_id).released_places_open
    lines_before = history_lines(db, application_id)
    selection, admin = login(client, SEL_IA), login(client, ADMIN)
    path = f"/api/v1/applications/{application_id}"

    def accept(session):
        return session.post(f"{path}/place-acceptance", headers=selection)

    def resign(session):
        return session.post(f"{path}/admission-withdrawals", headers=admin, json={"reason": "Renuncia sintética"})

    if acceptance_first:
        accepted, withdrawal, waited = while_paused_at(monkeypatch, acceptance, "_lock", accept, resign)
    else:
        withdrawal, accepted, waited = while_paused_at(monkeypatch, withdrawal_service, "_lock_application", resign, accept)
    assert waited
    assert withdrawal.status_code == 201 and withdrawal.json()["kind"] == "renuncia"
    db.expire_all()
    departure = db.scalars(select(AdmissionWithdrawal).where(AdmissionWithdrawal.application_id == application_id)).one()
    registrations = db.scalars(select(Enrollment).where(Enrollment.application_id == application_id)).all()
    if acceptance_first:
        assert accepted.status_code == 201
        registration, = registrations
        assert str(registration.id) == accepted.json()["enrollment_id"]
        assert registration.id == departure.enrollment_id and registration.estado == "baja_voluntaria"
    else:
        assert accepted.status_code == 409 and accepted.json()["code"] == "place_withdrawn"
        assert registrations == [] and departure.enrollment_id is None
    assert detail(client, application_id)["stage"] == "retirada"
    assert occupied_places(db, call_id) == occupied_before - 1
    assert db.get(Call, call_id).released_places_open == released_before + 1
    assert history_lines(db, application_id) == lines_before + 1 + int(acceptance_first)
    assert db.scalars(select(AuditEvent.action).where(
        AuditEvent.target_id == application_id, AuditEvent.action.in_(["admission.place_accepted", "admission.withdrawn"]),
    ).order_by(AuditEvent.id)).all() == (
        ["admission.place_accepted", "admission.withdrawn"] if acceptance_first else ["admission.withdrawn"]
    )


def test_the_status_page_tells_the_applicant_to_confirm_then_that_the_place_is_accepted(client, db):
    from app.modules.admissions.models import Application
    from app.modules.admissions.status_view import PENDING_ACCEPTANCE, PLACE_ACCEPTED, status_view

    application_id = admitted(client)
    application = db.get(Application, application_id)
    assert status_view(db, application).mensaje == PENDING_ACCEPTANCE
    post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA))
    db.expire_all()
    view = status_view(db, db.get(Application, application_id))
    assert view.mensaje == PLACE_ACCEPTED
    assert "reason" not in view.model_dump_json() and REASON not in view.model_dump_json()


# ---------- deadline and expiry ----------

def overdue(db, application_id):
    """Moves the offer deadline to the past, as if the days had gone by."""
    from datetime import timedelta

    from app.core.db import utcnow
    from app.modules.selection.acceptance import admitted_cohort

    decision = admitted_cohort(db, application_id)
    decision.acceptance_deadline = utcnow() - timedelta(minutes=1)
    db.commit()


def test_the_offer_gets_the_deadline_of_its_call_seven_days_by_default(client, db):
    from datetime import timedelta

    from app.modules.selection.acceptance import admitted_cohort

    application_id = admitted(client)
    decision = admitted_cohort(db, application_id)
    assert decision.acceptance_deadline - decision.occurred_at == timedelta(days=7)
    assert detail(client, application_id)["plaza_plazo"] is not None


def test_administration_can_change_the_days_and_only_new_offers_use_them(client, db):
    from datetime import timedelta

    from app.modules.selection.acceptance import admitted_cohort

    first = admitted(client, "first.offer@example.test")
    call_id = new_application()["call_id"]
    policy = client.get(f"/api/v1/calls/{call_id}/selection-policy", headers=login(client, ADMIN)).json()
    assert policy["acceptance_days"] == 7
    updated = client.put(f"/api/v1/calls/{call_id}/selection-policy", headers=login(client, ADMIN),
                         json={"selection_quorum": policy["selection_quorum"], "acceptance_days": 14})
    assert updated.status_code == 200 and updated.json()["acceptance_days"] == 14
    second = admitted(client, "second.offer@example.test")
    db.expire_all()
    days = lambda application_id: (lambda d: d.acceptance_deadline - d.occurred_at)(admitted_cohort(db, application_id))  # noqa: E731
    assert days(first) == timedelta(days=7) and days(second) == timedelta(days=14)


def test_an_overdue_offer_cannot_be_accepted_and_its_expiry_releases_the_place(client, db):
    application_id = admitted(client)
    call_id = new_application()["call_id"]
    before = occupied_places(db, call_id)
    early = post(client, f"/applications/{application_id}/place-acceptance-expiry", login(client, SEL_IA), expected=409)
    assert early["code"] == "offer_not_expired"

    overdue(db, application_id)
    refused = post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA), expected=409)
    assert refused["code"] == "acceptance_expired" and enrollments(db, application_id) == 0

    expired = post(client, f"/applications/{application_id}/place-acceptance-expiry", login(client, ADMIN))
    assert expired["cohort_id"] == COHORT
    db.expire_all()
    assert occupied_places(db, call_id) == before - 1
    assert detail(client, application_id)["stage"] == "retirada"
    assert db.scalar(select(AdmissionWithdrawal.kind).where(AdmissionWithdrawal.application_id == application_id)) == "vencida"
    lines = history_lines(db, application_id)
    post(client, f"/applications/{application_id}/place-acceptance-expiry", login(client, ADMIN))
    assert history_lines(db, application_id) == lines  # a retry records nothing new
    again = post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA), expected=409)
    assert again["code"] == "acceptance_expired"


def test_acceptance_waits_for_expiry_and_never_uses_the_released_place(client, db, monkeypatch):
    application_id = admitted(client)
    overdue(db, application_id)
    call_id = new_application()["call_id"]
    occupied_before = occupied_places(db, call_id)
    released_before = db.get(Call, call_id).released_places_open
    lines_before = history_lines(db, application_id)
    selection, admin = login(client, SEL_IA), login(client, ADMIN)
    path = f"/api/v1/applications/{application_id}/place-acceptance"

    expired, accepted, waited = while_paused_at(
        monkeypatch, acceptance, "_lock",
        lambda session: session.post(f"{path}-expiry", headers=admin),
        lambda session: session.post(path, headers=selection),
    )
    assert waited
    assert expired.status_code == 201 and expired.json()["cohort_id"] == COHORT
    assert accepted.status_code == 409 and accepted.json()["code"] == "acceptance_expired"
    db.expire_all()
    departure = db.scalars(select(AdmissionWithdrawal).where(AdmissionWithdrawal.application_id == application_id)).one()
    assert departure.kind == "vencida" and departure.enrollment_id is None
    assert enrollments(db, application_id) == 0
    assert detail(client, application_id)["stage"] == "retirada"
    assert occupied_places(db, call_id) == occupied_before - 1
    assert db.get(Call, call_id).released_places_open == released_before + 1
    assert history_lines(db, application_id) == lines_before + 1
    assert db.scalars(select(AuditEvent.action).where(
        AuditEvent.target_id == application_id, AuditEvent.action.in_(["admission.place_accepted", "admission.offer_expired"]),
    )).all() == ["admission.offer_expired"]


@pytest.mark.parametrize("account", [CAPT_IA, COORD, DOCENTE])
def test_only_selection_and_administration_record_the_expiry(client, db, account):
    application_id = admitted(client)
    overdue(db, application_id)
    post(client, f"/applications/{application_id}/place-acceptance-expiry", login(client, account), expected=403)


def test_an_accepted_place_cannot_expire(client, db):
    application_id = admitted(client)
    post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA))
    overdue(db, application_id)
    refused = post(client, f"/applications/{application_id}/place-acceptance-expiry", login(client, SEL_IA), expected=409)
    assert refused["code"] == "offer_not_pending"


# ---------- enrollments created before this change ----------

def test_an_existing_enrollment_counts_as_accepted_with_unknown_actor_and_date(client, db):
    """Simulates the migration: an admission that already had its enrollment, with no acceptance recorded."""
    from app.modules.selection.acceptance import admitted_cohort

    application_id = admitted(client)
    post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA))
    decision = admitted_cohort(db, application_id)
    decision.accepted_at = decision.accepted_by_user_id = decision.acceptance_deadline = None
    db.commit()
    assert detail(client, application_id)["plaza"] == "aceptada"
    replay = post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA), expected=200)
    assert replay["accepted_at"] is None  # unknown, never invented


# ---------- formalisation: place accepted AND documentation accredited (KAN-49, PO 01/12/2026) ----------

def documentation(client, enrollment_id, action, version, actor, expected=200):
    response = client.post(f"/api/v1/enrollments/{enrollment_id}/documentation/{action}", headers=actor,
                           json={"expected_version": version})
    assert response.status_code == expected, response.text
    return response.json()


def test_accepted_with_documentation_pending_is_not_formalised(client, db):
    from app.modules.admissions.models import Application
    from app.modules.admissions.status_view import PLACE_ACCEPTED, status_view

    application_id = admitted(client)
    accepted = post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA))
    summary = detail(client, application_id)["matricula"]
    assert summary == {"enrollment_id": accepted["enrollment_id"], "estado": "activa", "documentacion": "pending",
                       "documentacion_version": 1, "formalizada": False}
    assert status_view(db, db.get(Application, application_id)).mensaje == PLACE_ACCEPTED
    post(client, f"/applications/{application_id}/learner-account", login(client, ADMIN), expected=200)  # option A


def test_accepted_with_documentation_accredited_is_formalised_and_revoking_undoes_it(client, db):
    from app.modules.admissions.models import Application
    from app.modules.admissions.status_view import ENROLLMENT_FORMALISED, PLACE_ACCEPTED, status_view

    application_id = admitted(client)
    enrollment_id = post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA))["enrollment_id"]
    documentation(client, enrollment_id, "accredit", 1, login(client, ADMIN))
    summary = detail(client, application_id)["matricula"]
    assert summary["documentacion"] == "accredited" and summary["formalizada"] is True
    db.expire_all()
    assert status_view(db, db.get(Application, application_id)).mensaje == ENROLLMENT_FORMALISED

    documentation(client, enrollment_id, "revoke", 2, login(client, ADMIN))
    assert detail(client, application_id)["matricula"]["formalizada"] is False
    db.expire_all()
    assert status_view(db, db.get(Application, application_id)).mensaje == PLACE_ACCEPTED


def test_a_stale_version_or_another_role_cannot_change_the_documentation(client):
    application_id = admitted(client)
    enrollment_id = post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA))["enrollment_id"]
    documentation(client, enrollment_id, "accredit", 1, login(client, SEL_IA), expected=403)
    documentation(client, enrollment_id, "accredit", 1, login(client, ADMIN))
    stale = documentation(client, enrollment_id, "accredit", 1, login(client, ADMIN), expected=409)
    assert stale["code"] == "documentation_version_conflict"
    assert detail(client, application_id)["matricula"]["documentacion_version"] == 2


def test_no_enrollment_summary_before_the_place_is_accepted(client):
    application_id = admitted(client)
    assert detail(client, application_id)["matricula"] is None


def test_a_formalised_enrollment_that_leaves_is_a_baja_and_frees_the_place_once(client, db):
    application_id = admitted(client)
    call_id = new_application()["call_id"]
    enrollment_id = post(client, f"/applications/{application_id}/place-acceptance", login(client, SEL_IA))["enrollment_id"]
    documentation(client, enrollment_id, "accredit", 1, login(client, ADMIN))
    before = occupied_places(db, call_id)
    left = post(client, f"/applications/{application_id}/admission-withdrawals", login(client, SEL_IA), {"reason": "Deja el curso"})
    assert left["kind"] == "baja"
    again = client.post(f"/api/v1/applications/{application_id}/admission-withdrawals", headers=login(client, SEL_IA),
                        json={"reason": "Deja el curso"})
    assert again.status_code in (200, 409)
    db.expire_all()
    assert occupied_places(db, call_id) == before - 1
    summary = detail(client, application_id)["matricula"]
    assert summary is None or summary["formalizada"] is False
