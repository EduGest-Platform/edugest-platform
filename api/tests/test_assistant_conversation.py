"""KAN-63: the conversation layer understands messages and only accepts grounded, correctly cited answers."""

import httpx
import pytest

from app.modules.assistant import conversation as talk
from app.modules.assistant.llm import FakeChat, GeminiChat, LlmError, Message

PASSAGES = [
    talk.Passage("A4", "Normas de asistencia", "Las faltas se justifican en un plazo de 48 horas."),
    talk.Passage("A2", "Calendario de la cohorte", "Clases presenciales: lunes y martes en el aula 2."),
]
ALLOWED = {"A4", "A2"}


@pytest.mark.parametrize("message,kind", [
    ("Hola", "smalltalk"),
    ("¡Buenas tardes!", "smalltalk"),
    ("Muchas gracias", "smalltalk"),
    ("¿Qué puedes hacer?", "help"),
    ("Hola, ¿cuándo se entrega el proyecto?", "question"),
    ("¿Cuánto puedo faltar?", "question"),
])
def test_rules_recognise_small_talk_and_help_without_a_model(message, kind):
    understanding = talk.understand(None, [], message)
    assert understanding.kind == kind and not understanding.by_model
    assert understanding.standalone == message


def test_model_rewrites_a_follow_up_as_a_standalone_question():
    chat = FakeChat([{"kind": "question", "standalone_question": "¿En qué aula son las clases presenciales?", "reply": ""}])
    history = [talk.Turn("user", "¿Qué días tengo clase presencial?"), talk.Turn("assistant", "Lunes y martes [A2].")]
    understanding = talk.understand(chat, history, "¿Y en qué aula?")
    assert understanding == talk.Understanding("question", "¿En qué aula son las clases presenciales?", None, by_model=True)
    _, messages = chat.calls[0]
    assert [m.role for m in messages] == ["user", "model", "user"] and messages[-1].text == "¿Y en qué aula?"


@pytest.mark.parametrize("reply,code", [(LlmError("http_503"), "http_503"), ({"kind": "dance"}, "rejected_malformed"),
                                        ({}, "rejected_malformed")])
def test_a_failing_or_malformed_model_falls_back_to_the_rules_and_says_why(reply, code):
    understanding = talk.understand(FakeChat([reply]), [], "¿Cuándo se entrega el proyecto?")
    assert understanding.kind == "question" and not understanding.by_model and understanding.error == code


@pytest.mark.parametrize("message", ["Hola", "Muchas gracias", "¿Qué puedes hacer?"])
def test_greetings_thanks_and_help_never_wait_for_the_model(message):
    chat = FakeChat([{"kind": "question", "standalone_question": "x", "reply": ""}])
    understanding = talk.understand(chat, [], message)
    assert not understanding.by_model and understanding.error is None and chat.calls == []


def test_a_timeout_is_not_retried():
    calls = []

    def handler(request):
        calls.append(request)
        raise httpx.ReadTimeout("slow", request=request)

    chat = GeminiChat("synthetic-key", "gemini-test", client=httpx.Client(transport=httpx.MockTransport(handler)),
                      sleep=lambda _: None)
    with pytest.raises(LlmError) as raised:
        chat.generate_json("s", [Message("user", "hola")], {"type": "OBJECT"})
    assert raised.value.code == "timeout" and len(calls) == 1


def test_a_busy_model_is_retried_once():
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(503, json={"error": {"status": "UNAVAILABLE"}})

    chat = GeminiChat("synthetic-key", "gemini-test", client=httpx.Client(transport=httpx.MockTransport(handler)),
                      sleep=lambda _: None)
    with pytest.raises(LlmError) as raised:
        chat.generate_json("s", [Message("user", "hola")], {"type": "OBJECT"})
    assert raised.value.code == "http_503" and len(calls) == 2


def test_off_topic_reply_never_carries_citations():
    chat = FakeChat([{"kind": "off_topic", "standalone_question": "receta", "reply": "Mira el Recetario [A1]."}])
    understanding = talk.understand(chat, [], "Dame una receta de tortilla")
    assert understanding.kind == "off_topic" and understanding.reply == talk.OFF_TOPIC_REPLY


@pytest.mark.parametrize("listed", [["[A2]"], ["A2 · v2"], ["A2"]])
def test_the_citation_list_may_be_written_loosely(listed):
    composed = talk.check({"support": "full", "answer": "Lunes y martes [A2].", "citations": listed}, ALLOWED)
    assert composed.cited == ("A2",)


def test_a_loosely_written_unknown_reference_is_still_rejected():
    with pytest.raises(talk.InvalidAnswer, match="unknown_citation"):
        talk.check({"support": "full", "answer": "Lunes y martes [A2].", "citations": ["[A9]"]}, ALLOWED)


def test_grounded_answer_keeps_its_citations_in_order():
    composed = talk.check({"support": "full", "answer": "En 48 horas [A4], en el aula 2 [A2].", "citations": ["A4", "A2"]},
                          ALLOWED)
    assert composed == talk.Composition("full", "En 48 horas [A4], en el aula 2 [A2].", ("A4", "A2"))


@pytest.mark.parametrize("data,code", [
    ({"support": "full", "answer": "Según el reglamento [A9].", "citations": ["A9"]}, "unknown_citation"),
    ({"support": "full", "answer": "En 48 horas.", "citations": ["A4"]}, "uncited_answer"),
    ({"support": "none", "answer": "No consta, pero son 48 horas [A4].", "citations": []}, "facts_without_support"),
    ({"support": "maybe", "answer": "x", "citations": []}, "malformed"),
    ({"support": "full", "answer": "", "citations": []}, "length"),
])
def test_answers_that_break_a_grounding_rule_are_rejected(data, code):
    with pytest.raises(talk.InvalidAnswer) as error:
        talk.check(data, ALLOWED)
    assert error.value.code == code


def test_compose_sends_only_the_retrieved_passages_and_the_guidance():
    chat = FakeChat([{"support": "none", "answer": "No consta en tus documentos. Pregunta a tu equipo docente.",
                      "citations": []}])
    composed = talk.compose(chat, [], "¿Hay prácticas?", PASSAGES, "Pregunta a tu equipo docente.", ["Normas"])
    assert composed.support == "none" and composed.cited == ()
    system, messages = chat.calls[0]
    assert "EXCLUSIVAMENTE" in system
    assert "[A4] Normas de asistencia" in messages[-1].text and "Pregunta a tu equipo docente." in messages[-1].text


def test_guidance_depends_on_who_asks():
    assert "equipo docente" in talk.guidance_for([], learner=True)
    assert "compártela" in talk.guidance_for(["docente"], learner=False)
    assert "equipo docente de la cohorte" in talk.guidance_for(["coordinacion"], learner=False)
