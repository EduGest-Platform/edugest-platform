"""KAN-42: applicants see their application on a read-only page, never on the dashboard.

Covers both sides of each rule: the right code + email gets a working link; anything else gets the same answer and no
link; links expire and are replaced; the view never carries internal data; a session only reaches its own applications.
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

import pytest
from sqlalchemy import select, update

from app.core.config import settings
from app.core.db import utcnow
from app.modules.admissions import status_view
from app.modules.selection.external_message import external_communication
from app.modules.admissions.models import Application, ApplicationStatusLink
from app.modules.audit.models import AuditEvent
from tests.conftest import ADMIN, ASPIRANTE, CAPT_IA, login, new_application
from tests.test_identity_review import DATA_CALL, EMAIL, IA_CALL, apply, person_of, same_person, url

REQUEST = "/api/v1/public/application-status/requests"
VIEW = "/api/v1/public/application-status/view"
VIEW_FIELDS = {"codigo", "curso", "enviada_at", "actualizada_at", "etapa", "pasos", "mensaje", "apoyo", "prueba_nivel"}


@pytest.fixture(autouse=True)
def _local_demo(monkeypatch):
    monkeypatch.setattr(settings, "environment", "local")
    status_view.reset_throttle()
    yield
    status_view.reset_throttle()


def submit(client, email="estado.persona@example.test") -> str:
    r = client.post("/api/v1/applications", json=new_application(email=email))
    assert r.status_code == 201, r.text
    return r.json()["codigo"]


def ask(client, codigo, email="estado.persona@example.test"):
    return client.post(REQUEST, json={"codigo": codigo, "email": email})


def view(client, clave):
    return client.post(VIEW, json={"clave": clave})


# --- Asking for the link --------------------------------------------------------------------------------------------

def test_the_right_code_and_email_give_a_link_that_opens_the_status(client):
    codigo = submit(client)
    r = ask(client, codigo.lower(), " Estado.Persona@Example.test ")
    assert r.status_code == 202, r.text
    clave = r.json()["clave_demo"]
    assert clave

    status = view(client, clave)
    assert status.status_code == 200, status.text
    body = status.json()
    assert set(body) == VIEW_FIELDS
    assert body["codigo"] == codigo and body["etapa"] == "enviada"
    assert [s["estado"] for s in body["pasos"]] == ["ahora", "pendiente", "pendiente", "pendiente", "pendiente"]


def test_a_wrong_email_or_code_gets_the_same_answer_and_no_link(client):
    codigo = submit(client)
    right = ask(client, codigo).json()
    for wrong in (ask(client, codigo, "otra.persona@example.test"), ask(client, "S-9999-ZZZ")):
        assert wrong.status_code == 202
        assert wrong.json() == {"mensaje": right["mensaje"], "clave_demo": None}


def test_outside_the_local_demo_recovery_is_unavailable(client, db, monkeypatch):
    codigo = submit(client)
    monkeypatch.setattr(settings, "environment", "staging")
    r = ask(client, codigo)
    assert r.status_code == 202 and r.json() == {"mensaje": status_view.DELIVERY_UNAVAILABLE, "clave_demo": None}
    assert ask(client, "S-9999-ZZZ").json() == r.json()
    assert db.scalar(select(ApplicationStatusLink.id)) is None


def test_a_local_demo_link_cannot_be_used_outside_local(client, monkeypatch):
    code = submit(client)
    key = ask(client, code).json()["clave_demo"]
    assert view(client, key).status_code == 200
    monkeypatch.setattr(settings, "environment", "staging")
    assert view(client, key).status_code == 410


def test_only_the_token_hash_is_stored_and_the_audit_has_no_email(client, db):
    codigo = submit(client)
    clave = ask(client, codigo).json()["clave_demo"]
    stored = db.scalars(select(ApplicationStatusLink.token_hash)).all()
    assert clave not in stored and len(stored) == 1
    event = db.scalar(select(AuditEvent).where(AuditEvent.action == "application.status_link_issued"))
    assert event is not None and "estado.persona" not in str(event.meta)


def test_too_many_requests_for_one_email_are_slowed_down(client):
    codigo = submit(client)
    for _ in range(status_view.MAX_PER_EMAIL):
        assert ask(client, codigo).status_code == 202
    r = ask(client, codigo)
    assert r.status_code == 429 and int(r.headers["Retry-After"]) > 0


# --- Using the link -------------------------------------------------------------------------------------------------

def test_a_new_link_replaces_the_previous_one(client):
    codigo = submit(client)
    first = ask(client, codigo).json()["clave_demo"]
    second = ask(client, codigo).json()["clave_demo"]
    assert view(client, first).status_code == 410
    assert view(client, second).status_code == 200


def test_identity_review_revokes_a_previously_issued_link(client, db):
    first = apply(client, IA_CALL)
    second = apply(client, DATA_CALL)
    code = second["codigo"]
    key = ask(client, code, EMAIL).json()["clave_demo"]
    assert view(client, key).status_code == 200

    linked = client.post(url(second), headers=login(client, ADMIN), json=same_person(person_of(db, first)))
    assert linked.status_code == 201, linked.text
    assert view(client, key).status_code == 410
    replacement = ask(client, code, EMAIL).json()["clave_demo"]
    assert view(client, replacement).status_code == 200


def test_concurrent_requests_leave_only_one_valid_link(client, db):
    code = submit(client)
    start = Barrier(2, timeout=5)

    def request():
        start.wait()
        response = ask(client, code)
        assert response.status_code == 202, response.text
        return response.json()["clave_demo"]

    with ThreadPoolExecutor(max_workers=2) as pool:
        requests = [pool.submit(request) for _ in range(2)]
        keys = [request.result(timeout=15) for request in requests]
    assert len(set(keys)) == 2
    assert sorted(view(client, key).status_code for key in keys) == [200, 410]
    assert len(db.scalars(select(ApplicationStatusLink.id).where(ApplicationStatusLink.revoked_at.is_(None))).all()) == 1


def test_an_expired_or_made_up_link_is_refused_kindly(client, db):
    codigo = submit(client)
    clave = ask(client, codigo).json()["clave_demo"]
    db.execute(update(ApplicationStatusLink).values(expires_at=utcnow() - timedelta(minutes=1)))
    db.commit()
    for r in (view(client, clave), view(client, "x" * 43)):
        assert r.status_code == 410
        assert r.json()["detail"] == status_view.INVALID_LINK


def test_the_view_shows_a_decision_without_internal_data(client, db):
    codigo = submit(client)
    db.execute(update(Application).where(Application.codigo == codigo).values(stage="no_admitida"))
    db.commit()
    body = view(client, ask(client, codigo).json()["clave_demo"]).json()
    assert [s["estado"] for s in body["pasos"]] == ["hecho"] * 5
    approved = external_communication("no_admitida")
    assert (body["mensaje"], body["apoyo"]) == (approved.message, approved.support_recommendation)
    for internal in ("nota", "puntuacion", "score", "crm", "@gistar.example"):
        assert internal not in str(body).lower()


@pytest.mark.parametrize(("stage", "current"), [
    ("requisitos_en_revision", 1), ("convocada", 2), ("evaluacion_en_curso", 3), ("pendiente_decision_humana", 3),
])
def test_every_stage_maps_to_one_current_step(stage, current):
    states = [s.estado for s in status_view.steps_for(stage)]
    assert states.index("ahora") == current and states.count("ahora") == 1
    assert states[:current] == ["hecho"] * current


def test_every_stage_has_a_public_message():
    stages = {stage for _, _, stages in status_view.STEPS for stage in stages}
    outcomes = {stage for stage in stages if external_communication(stage)}
    assert set(status_view.MESSAGES).isdisjoint(outcomes)
    assert stages == set(status_view.MESSAGES) | outcomes


# --- Signed-in applicants ---------------------------------------------------------------------------------------------

def test_a_signed_in_applicant_reads_only_their_own_status(client):
    foreign = client.post("/api/v1/applications", json=new_application(email="otra.persona@example.test")).json()["id"]
    headers = login(client, ASPIRANTE)
    own = client.post("/api/v1/applications", headers=headers,
                      json=new_application(email=ASPIRANTE, call_id="CONV-DATA-2027A")).json()["id"]

    r = client.get(f"/api/v1/me/applications/{own}/status", headers=headers)
    assert r.status_code == 200 and set(r.json()) == VIEW_FIELDS
    denied = client.get(f"/api/v1/me/applications/{foreign}/status", headers=headers)
    assert denied.status_code == 404 and denied.json()["code"] == "application_not_found"


def test_staff_without_own_applications_get_not_found(client, db):
    any_application = db.scalar(select(Application.id))
    headers = login(client, CAPT_IA)
    assert client.get(f"/api/v1/me/applications/{any_application}/status", headers=headers).status_code == 404


def test_the_own_status_needs_a_session(client, db):
    any_application = db.scalar(select(Application.id))
    assert client.get(f"/api/v1/me/applications/{any_application}/status").status_code == 401
