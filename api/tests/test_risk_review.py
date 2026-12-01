import pytest
from sqlalchemy import func, select

from app.modules.audit.models import AuditEvent
from app.modules.identity.models import Person, RoleAssignment, User
from app.modules.learning.models import Enrollment
from app.modules.risk.models import Intervention
from tests.conftest import CODER, COORD, DOCENTE, login
from tests.test_risk_evidence_models import evidence

PATH = "/api/v1/cohorts/COH-IA/risk-alerts"


def setup_alert(db, cohort):
    enrollment = db.scalar(select(Enrollment).where(Enrollment.cohort_id == cohort))
    alert = evidence(db, enrollment_id=enrollment.id)
    db.add(alert)
    db.commit()
    return alert, enrollment


def test_human_review_has_a_history_and_never_changes_enrollment(client, db):
    alert, enrollment = setup_alert(db, "COH-IA")
    initial = enrollment.estado
    teacher = login(client, DOCENTE)
    path = f"{PATH}/{alert.id}"
    response = client.get(PATH, headers=teacher, params={"state": "pending"})
    assert response.status_code == 200 and response.json()["total"] == 1
    assert response.json()["items"][0]["experimental_support_signal"] is None
    note = "Synthetic tutor support note"
    first = client.post(path + "/interventions", headers=teacher,
                        json={"kind": "support", "note": note, "expected_state": "pending"})
    assert first.status_code == 201 and first.json()["review_state"] == "in_review"
    assert first.json()["assigned_to"]
    stale = client.post(path + "/interventions", headers=teacher,
                        json={"kind": "closure", "note": note, "expected_state": "pending"})
    assert stale.status_code == 409
    after_stale_response = client.get(path, headers=teacher)
    assert after_stale_response.status_code == 200
    after_stale = after_stale_response.json()
    assert after_stale['alert']['review_state'] == 'in_review'
    assert [row['kind'] for row in after_stale['interventions']] == ['support']
    closed = client.post(path + "/interventions", headers=teacher,
                         json={"kind": "closure", "note": note, "expected_state": "in_review"})
    assert closed.status_code == 201 and closed.json()["review_state"] == "closed"
    history = client.get(path, headers=teacher).json()
    assert [row["kind"] for row in history["interventions"]] == ["support", "closure"]
    assert all(row["actor"] for row in history["interventions"])
    assert client.get(PATH, headers=teacher, params={"state": "pending"}).json()["total"] == 0
    db.refresh(enrollment)
    assert enrollment.estado == initial
    assert all(note not in str(event.meta) for event in db.scalars(select(AuditEvent)))


def test_cohort_scope_and_synthetic_boundary(client, db):
    own, _ = setup_alert(db, "COH-IA")
    foreign, enrollment = setup_alert(db, "COH-DATA")
    owner_id = db.scalar(select(User.id).where(User.email == DOCENTE))
    db.query(RoleAssignment).filter(RoleAssignment.user_id == owner_id, RoleAssignment.scope_id == "COH-DATA").delete()
    db.commit()
    teacher = login(client, DOCENTE)
    assert client.get(PATH).status_code == 401
    for account in (COORD, CODER):
        assert client.get(PATH, headers=login(client, account)).status_code == 403
    assert client.get("/api/v1/cohorts/COH-DATA/risk-alerts", headers=teacher).status_code == 403
    assert client.get(f"{PATH}/{foreign.id}", headers=teacher).status_code == 404
    assert client.post(f"{PATH}/{foreign.id}/interventions", headers=teacher,
                       json={"kind": "closure", "note": "Synthetic", "expected_state": "pending"}).status_code == 404
    assert client.post(f"{PATH}/{own.id}/interventions", headers=teacher,
                       json={"kind": "expel", "note": "Synthetic", "expected_state": "pending"}).status_code == 422
    db.get(Person, enrollment.person_id).is_synthetic = False
    db.commit()
    admin = login(client, "admin@gistar.example")
    assert client.get("/api/v1/cohorts/COH-DATA/risk-alerts", headers=admin).json()["total"] == 0

def test_denied_closure_leaves_no_intervention_or_enrollment_change(client, db):
    alert, enrollment = setup_alert(db, "COH-IA")
    initial_enrollment_state = enrollment.estado
    teacher_id = db.scalar(select(User.id).where(User.email == DOCENTE))
    db.query(RoleAssignment).filter(
        RoleAssignment.user_id == teacher_id,
        RoleAssignment.scope_id == "COH-IA",
    ).delete()
    db.commit()

    path = f"{PATH}/{alert.id}/interventions"
    payload = {"kind": "closure", "note": "Synthetic denied closure", "expected_state": "pending"}
    assert client.post(path, json=payload).status_code == 401
    for account in (DOCENTE, COORD, CODER):
        assert client.post(path, headers=login(client, account), json=payload).status_code == 403

    db.refresh(alert)
    db.refresh(enrollment)
    assert alert.review_state == "pending"
    assert enrollment.estado == initial_enrollment_state
    assert db.scalar(select(func.count()).select_from(Intervention)) == 0


def test_scoring_import_is_synthetic_scoped_and_preserves_review_on_retry(client, db):
    from app.modules.risk.models import RiskAlert
    from scripts.import_dropout_alerts import EXPERIMENTAL_FLAGS, SIGNALS, import_alerts

    enrollment = db.scalar(select(Enrollment).where(Enrollment.cohort_id == "COH-IA", Enrollment.estado == "activa"))
    source = "synthetic-person-00001-enrollment"
    batch = {
        **EXPERIMENTAL_FLAGS, "model_version": "synthetic-dropout-v2", "model_hash": "a" * 64,
        "rows": [{
            **EXPERIMENTAL_FLAGS, "model_hash": "a" * 64, "enrollment_id": source,
            "person_id": "synthetic-person-00001", "cohort_id": "synthetic-test-1",
            "cutoff": "2026-07-25T00:00:00+00:00", "status": "scored", "synthetic_proxy_score": .8,
            "experimental_support_signal": True, "abstention_reason": None,
            "signals": [{"feature": signal, "observed_value": None} for signal in SIGNALS],
        }],
    }
    mapping = {source: enrollment.id}
    with pytest.raises(ValueError, match="active synthetic enrollment"):
        import_alerts(db, batch, "COH-DATA", mapping)
    db.get(Person, enrollment.person_id).is_synthetic = False
    db.flush()
    with pytest.raises(ValueError, match="active synthetic enrollment"):
        import_alerts(db, batch, "COH-IA", mapping)
    db.get(Person, enrollment.person_id).is_synthetic = True
    db.flush()
    with pytest.raises(ValueError, match="synthetic evidence"):
        import_alerts(db, {**batch, "validated_for_people": True}, "COH-IA", mapping)

    assert import_alerts(db, batch, "COH-IA", mapping) == 1
    db.commit()
    teacher = login(client, DOCENTE)
    response = client.get(PATH, headers=teacher, params={"state": "pending", "limit": 1})
    assert response.status_code == 200 and response.json()["total"] == 1
    [alert] = response.json()["items"]
    assert alert["model_version"] == "synthetic-dropout-v2"
    assert alert["experimental_support_signal"] is True
    assert client.post(f"{PATH}/{alert['id']}/interventions", headers=teacher, json={
        "kind": "closure", "note": "Cierre sintético", "expected_state": "pending",
    }).status_code == 201
    assert import_alerts(db, batch, "COH-IA", mapping) == 0
    db.commit()
    assert db.scalar(select(func.count()).select_from(RiskAlert)) == 1
    assert client.get(PATH, headers=teacher, params={"state": "pending"}).json()["total"] == 0
