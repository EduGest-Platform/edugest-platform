"""KAN-63: conversation, grounded answers written by a chat model, and the extractive fallback.

A FakeChat replaces the real model: no network. Each test scripts what the model would answer and checks that the
API only uses it when it is grounded in the retrieved passages, and falls back to the extractive answer otherwise.
"""

import json
import uuid
from datetime import date

import pytest
from sqlalchemy import select, text

from app.core.config import settings
from app.modules.assistant import router as assistant_router
from app.modules.assistant.llm import FakeChat, LlmError
from app.modules.audit.models import AuditEvent
from app.modules.knowledge.ingest import run_ingest
from app.modules.knowledge.retrieval import Hit, Retrieval
from tests.conftest import CODER, DOCENTE, login

URL = "/api/v1/assistant/ask"
LATE_RECIPE = "Si entrego el Recetario un día tarde, ¿me lo aceptan?"  # answered from A1 in keyword mode
PRESENTIAL = "¿Qué días tengo clase presencial?"


@pytest.fixture(autouse=True)
def corpus(db, monkeypatch):
    monkeypatch.setattr(settings, "rag_embed", False)
    monkeypatch.setattr(assistant_router, "today", lambda: date(2026, 12, 1))
    db.execute(text("TRUNCATE knowledge_chunk, knowledge_document"))
    db.commit()
    run_ingest(db, settings.corpus_path)


def use_chat(monkeypatch, *replies) -> FakeChat:
    chat = FakeChat(list(replies))
    monkeypatch.setattr(assistant_router, "build_chat", lambda: (chat, None))
    return chat


def understood(question, kind="question", reply=""):
    return {"kind": kind, "standalone_question": question, "reply": reply}


def ask(client, headers, question, **extra):
    return client.post(URL, json={"question": question, **extra}, headers=headers)


def last_audit(db):
    return list(db.scalars(select(AuditEvent).where(AuditEvent.action == "assistant.ask")))[-1]


def test_grounded_answer_is_written_by_the_model_with_its_citation(client, db, monkeypatch):
    use_chat(monkeypatch, understood(LATE_RECIPE),
             {"support": "full", "answer": "Sí: se acepta hasta 24 horas después y queda como tardía [A1].",
              "citations": ["A1"]})
    body = ask(client, login(client, CODER), LATE_RECIPE).json()
    assert body["status"] == "answered" and body["mode"] == "generated" and body["model"] == "fake-chat-v1"
    assert body["fallback"] is None and body["answer"].endswith("[A1].")
    assert [c["source_key"] for c in body["citations"]] == ["A1"]
    meta = last_audit(db).meta
    assert meta["mode"] == "generated" and meta["documents"] == ["A1"] and meta["support"] == "full"
    assert "Recetario" not in json.dumps(meta, ensure_ascii=False)


def test_an_invented_citation_is_discarded_for_the_extractive_answer(client, monkeypatch):
    use_chat(monkeypatch, understood(LATE_RECIPE),
             {"support": "full", "answer": "Sí, según el reglamento interno [Z9].", "citations": ["Z9"]})
    body = ask(client, login(client, CODER), LATE_RECIPE).json()
    assert body["mode"] == "extractive" and body["fallback"] == "rejected_unknown_citation"
    assert body["citations"][0]["source_key"] == "A1" and "reglamento" not in body["answer"]


def test_a_provider_error_falls_back_to_the_extractive_answer(client, monkeypatch):
    use_chat(monkeypatch, understood(LATE_RECIPE), LlmError("http_503"))
    body = ask(client, login(client, CODER), LATE_RECIPE).json()
    assert body["mode"] == "extractive" and body["fallback"] == "http_503" and body["status"] == "answered"


def test_personal_data_never_reaches_the_model_or_the_search(client, db, monkeypatch):
    chat = use_chat(monkeypatch)
    body = ask(client, login(client, CODER), "Soy ana.demo@example.test, ¿cuándo entrego el proyecto?").json()
    assert body["status"] == "no_source" and body["source_kind"] == "conversation"
    assert body["fallback"] == "personal_data" and chat.calls == []
    assert "example.test" not in json.dumps(last_audit(db).meta)


def test_personal_data_in_the_history_is_dropped_before_the_model(client, monkeypatch):
    chat = use_chat(monkeypatch, understood(PRESENTIAL), LlmError("http_503"))
    history = [{"role": "user", "text": "Mi teléfono es 612 345 678"}, {"role": "assistant", "text": "No puedo usarlo."}]
    ask(client, login(client, CODER), PRESENTIAL, history=history)
    _, messages = chat.calls[0]
    assert all("612" not in m.text for m in messages) and [m.role for m in messages] == ["model", "user"]


def test_a_follow_up_is_answered_with_the_context_of_the_conversation(client, monkeypatch):
    chat = use_chat(monkeypatch, understood("¿En qué aula son las clases presenciales?"),
                    {"support": "full", "answer": "En el aula 2 [A2].", "citations": ["A2"]})
    history = [{"role": "user", "text": PRESENTIAL}, {"role": "assistant", "text": "Lunes y martes [A2]."}]
    body = ask(client, login(client, CODER), "¿Y en qué aula?", history=history).json()
    assert body["mode"] == "generated" and body["citations"][0]["source_key"] == "A2"
    _, understand_messages = chat.calls[0]
    assert [m.text for m in understand_messages] == [PRESENTIAL, "Lunes y martes [A2].", "¿Y en qué aula?"]


def test_greetings_work_without_a_model_and_say_so(client):
    body = ask(client, login(client, CODER), "Hola").json()
    assert body["status"] == "answered" and body["source_kind"] == "conversation" and body["mode"] == "template"
    assert body["model"] is None and body["fallback"] == "llm_disabled" and body["citations"] == []


def test_with_the_model_on_a_greeting_is_instant_and_labelled_automatic(client, monkeypatch):
    chat = use_chat(monkeypatch)
    body = ask(client, login(client, CODER), "Hola").json()
    assert body["source_kind"] == "conversation" and body["model"] is None and body["fallback"] is None
    assert chat.calls == []


def test_when_the_model_is_busy_the_answer_says_so(client, monkeypatch):
    use_chat(monkeypatch, LlmError("http_503"), LlmError("http_503"))
    body = ask(client, login(client, CODER), PRESENTIAL).json()
    assert body["mode"] == "extractive" and body["fallback"] == "http_503"


def test_each_cited_document_shows_a_single_source_card(client, monkeypatch):
    # Retrieval is scripted so the test does not depend on how the corpus is split or on keyword ranking.
    def hit(key, ordinal, text):
        return Hit(uuid.uuid4(), key, "Normas de asistencia", "v1", date(2026, 11, 1), None, ordinal, text, 1.0, 1.0, None)

    hits = [hit("A4", 3, "Con 3 faltas sin justificar hay tutoría."), hit("A4", 1, "No asistir cuenta como 1 falta.")]
    monkeypatch.setattr(assistant_router, "retrieve", lambda *args, **kwargs: Retrieval(hits=hits, mode="keyword"))
    use_chat(monkeypatch, understood("¿Cuánto puedo faltar?"),
             {"support": "full", "answer": "No hay baja automática [A4]; con 3 faltas hay tutoría [A4].", "citations": ["A4"]})
    body = ask(client, login(client, CODER), "¿Cuánto puedo faltar?").json()
    assert body["mode"] == "generated"
    assert [(c["source_key"], c["excerpt"]) for c in body["citations"]] == [("A4", "Con 3 faltas sin justificar hay tutoría.")]


def test_unsupported_model_text_is_never_shown(client, monkeypatch):
    use_chat(monkeypatch, understood(LATE_RECIPE),
             {"support": "none", "answer": "No consta, pero normalmente se permiten 5 faltas.", "citations": []})
    body = ask(client, login(client, CODER), LATE_RECIPE).json()
    assert body["status"] == "no_source" and body["citations"] == []
    assert body["answer"].startswith("No consta en los documentos de tu ámbito.") and "5 faltas" not in body["answer"]


def test_help_lists_the_documents_the_person_can_ask_about(client):
    body = ask(client, login(client, CODER), "¿Qué puedes hacer?").json()
    assert body["source_kind"] == "conversation"
    assert "Normas de asistencia" in body["answer"] and "Detector de plagas" not in body["answer"]


def test_off_topic_gets_a_kind_reply_without_course_data(client, monkeypatch):
    use_chat(monkeypatch, understood("receta", kind="off_topic",
                                     reply="Solo puedo ayudarte con tu formación. ¿Tienes alguna duda del curso?"))
    body = ask(client, login(client, CODER), "Dame una receta de tortilla de patatas").json()
    assert body["source_kind"] == "conversation" and body["citations"] == []
    assert "Recetario" not in body["answer"]


def test_without_a_source_the_answer_says_who_to_ask(client):
    body = ask(client, login(client, CODER), "¿Cuándo se entrega el proyecto de las plagas?").json()
    assert body["status"] == "no_source" and "No consta" in body["answer"]
    assert "equipo docente" in body["answer"] and "Normas de asistencia" in body["answer"]


def test_figures_stay_deterministic_even_with_a_model(client, monkeypatch):
    chat = use_chat(monkeypatch, understood("¿Cuántas faltas hay en la cohorte?"))
    body = ask(client, login(client, DOCENTE), "¿Cuántas faltas hay en la cohorte?", cohort_id="COH-IA").json()
    assert body["source_kind"] == "records" and body["mode"] == "template" and len(chat.calls) == 1


def test_stream_delivers_the_generated_answer(client, monkeypatch):
    use_chat(monkeypatch, understood(LATE_RECIPE),
             {"support": "full", "answer": "Sí, hasta 24 horas después [A1].", "citations": ["A1"]})
    response = client.post(f"{URL}/stream", headers=login(client, CODER), json={"question": LATE_RECIPE})
    frames = [frame.splitlines() for frame in response.text.strip().split("\n\n")]
    events = [(lines[0].removeprefix("event: "), json.loads(lines[1].removeprefix("data: "))) for lines in frames]
    answer = events[-1][1]
    assert events[-1][0] == "answer" and answer["mode"] == "generated"
    assert "".join(data["text"] for event, data in events if event == "delta") == answer["answer"]
