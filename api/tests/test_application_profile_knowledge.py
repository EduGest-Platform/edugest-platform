"""KAN-42 / KAN-231: extended public form and the course knowledge check.

Covers both sides of every rule: what is stored and shown, and what is refused or hidden.
"""

import uuid

import pytest
from sqlalchemy import func, select

from app.modules.admissions.knowledge_check import BANKS, level_for
from app.modules.admissions.models import Application, ApplicationKnowledgeCheck, ApplicationProfile
from app.modules.audit.models import AuditEvent
from tests.conftest import CAPT_IA, SEL_IA, login, new_application

CHECK = "/api/v1/public/calls/{}/knowledge-check"
PROTECTED = ("nacionalidad", "pais_nacimiento", "genero", "situacion")


def profile(**over) -> dict:
    body = {
        "telefono": "+34 600 000 000",
        "anio_nacimiento": 1998,
        "provincia": "Madrid",
        "horas_semanales": 20,
        "experiencia_programacion": "Un curso online de Python.",
        "acceso_ordenador": "propio",
        "nacionalidad": "es",
        "pais_nacimiento": "MA",
        "genero": "prefiero_no_decirlo",
        "situacion": ["desempleo_larga_duracion"],
        "acepta_terminos": True,
    }
    body.update(over)
    return body


def answers(correct: int, program: str = "P-IA") -> dict[str, str]:
    """The first `correct` questions right, the rest «don't know»."""
    questions = BANKS[program].questions
    return {q.id: (q.answer if i < correct else "no_lo_se") for i, q in enumerate(questions)}


def apply(client, **over):
    return client.post("/api/v1/applications", json=new_application(perfil=profile(), prueba_nivel=answers(3), **over))


def count(db, model):
    return db.scalar(select(func.count()).select_from(model))


# --- The questions -----------------------------------------------------------------------------------------------

def test_the_check_of_an_open_call_never_sends_the_correct_answers(client):
    r = client.get(CHECK.format("CONV-IA-2027A"))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["ejemplo"] is True and len(body["preguntas"]) == 5
    assert all(q["opciones"][-1] == {"id": "no_lo_se", "texto": "Todavía no lo sé"} for q in body["preguntas"])
    assert "answer" not in r.text and "correct" not in r.text


@pytest.mark.parametrize("call_id", ["CONV-IA-2026B", "NO-EXISTE"])
def test_closed_or_unknown_calls_have_no_check(client, call_id):
    assert client.get(CHECK.format(call_id)).status_code == 404


def test_each_course_has_its_own_questions(client):
    ia = {q["id"] for q in client.get(CHECK.format("CONV-IA-2027A")).json()["preguntas"]}
    data = {q["id"] for q in client.get(CHECK.format("CONV-DATA-2027A")).json()["preguntas"]}
    assert ia and data and not ia & data


# --- Levels --------------------------------------------------------------------------------------------------------

@pytest.mark.parametrize(("correct", "level"), [(0, "inicial"), (2, "inicial"), (3, "intermedio"), (4, "intermedio"), (5, "avanzado")])
def test_levels_are_orientative_bands(correct, level):
    assert level_for(correct, 5) == level


@pytest.mark.parametrize("correct", [0, 5])
def test_the_level_never_changes_the_stage(client, db, correct):
    r = client.post("/api/v1/applications", json=new_application(perfil=profile(), prueba_nivel=answers(correct)))
    assert r.status_code == 201, r.text
    assert r.json()["stage"] == "enviada"


# --- Storing -------------------------------------------------------------------------------------------------------

def test_the_extended_form_stores_profile_and_check_and_returns_only_the_level(client, db):
    r = apply(client)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["prueba_nivel"] == {"level": "intermedio", "correct": 3, "total": 5}
    app_id = uuid.UUID(body["id"])
    stored = db.get(ApplicationProfile, app_id)
    assert stored.telefono == "+34600000000" and stored.nacionalidad == "ES" and stored.terminos_aceptados_at is not None
    assert db.get(ApplicationKnowledgeCheck, app_id).bank_id == "P-IA-ejemplo-v1"
    for field in ("telefono", "nacionalidad", "genero", "situacion"):
        assert field not in r.text or field == "telefono" and "+346" not in r.text


def test_the_audit_log_records_no_profile_data(client, db):
    assert apply(client).status_code == 201
    event = db.scalar(select(AuditEvent).where(AuditEvent.action == "application.created"))
    assert not set(event.meta) & {"telefono", "provincia", *PROTECTED, "prueba_nivel"}


def test_the_old_short_form_still_works_and_shows_no_profile(client, db):
    r = client.post("/api/v1/applications", json=new_application())
    assert r.status_code == 201 and r.json()["prueba_nivel"] is None
    detail = client.get(f"/api/v1/applications/{r.json()['id']}", headers=login(client, SEL_IA)).json()
    assert detail["perfil"] is None and detail["prueba_nivel"] is None


# --- Refusals: nothing is stored ---------------------------------------------------------------------------------

@pytest.mark.parametrize("bad", [
    {"perfil": profile(acepta_terminos=False)},
    {"perfil": profile(telefono="600000000")},
    {"perfil": profile(situacion=["ninguna", "discapacidad"])},
    {"perfil": profile(situacion=[])},
    {"perfil": profile(nacionalidad="España")},
    {"perfil": profile(horas_semanales=0)},
    {"prueba_nivel": {"ia1": "b"}},
    {"prueba_nivel": {**answers(5), "ia1": "z"}},
])
def test_invalid_extended_data_stores_no_application(client, db, bad):
    before = count(db, Application)
    body = new_application(perfil=profile(), prueba_nivel=answers(3))
    body.update(bad)
    r = client.post("/api/v1/applications", json=body)
    assert r.status_code == 422, r.text
    assert count(db, Application) == before and count(db, ApplicationProfile) == 0 and count(db, ApplicationKnowledgeCheck) == 0


def test_answers_for_the_wrong_course_are_refused(client, db):
    r = client.post("/api/v1/applications", json=new_application(call_id="CONV-DATA-2027A", prueba_nivel=answers(5, "P-IA")))
    assert r.status_code == 422 and count(db, ApplicationKnowledgeCheck) == 0


# --- Who sees what -----------------------------------------------------------------------------------------------

def test_selection_sees_the_protected_groups_in_the_detail(client):
    app_id = apply(client).json()["id"]
    detail = client.get(f"/api/v1/applications/{app_id}", headers=login(client, SEL_IA)).json()
    perfil = detail["perfil"]
    assert perfil["protegidos_visibles"] is True and perfil["genero"] == "prefiero_no_decirlo" and perfil["situacion"] == ["desempleo_larga_duracion"]
    assert perfil["horas_semanales"] == 20 and detail["prueba_nivel"]["level"] == "intermedio"


def test_recruitment_sees_contact_data_but_not_the_protected_groups(client):
    app_id = apply(client).json()["id"]
    detail = client.get(f"/api/v1/applications/{app_id}", headers=login(client, CAPT_IA)).json()
    perfil = detail["perfil"]
    assert perfil["protegidos_visibles"] is False and perfil["telefono"] == "+34600000000"
    assert all(perfil[field] is None for field in PROTECTED)


def test_listings_never_carry_the_extended_data(client):
    apply(client)
    listing = client.get("/api/v1/applications", headers=login(client, SEL_IA))
    assert listing.status_code == 200
    assert not any(word in listing.text for word in ("prefiero_no_decirlo", "desempleo_larga_duracion", "+34600000000", "prueba_nivel"))
