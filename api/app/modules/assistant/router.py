"""RAG assistant over the course documents (ADR-0005, KAN-130 DA6, KAN-151, KAN-63).

The scope comes from the server (knowledge_scope), never from the question or the conversation. Each message:
1. Personal data in the question stops it: nothing is searched or sent to the chat model.
2. The conversation layer reads the message in context (small talk, help, off topic or a question, and rewrites
   follow-ups as a standalone question). Without a chat model, fixed rules do the minimum.
3. Questions about figures go to the read-only record tools (deterministic, no model). The rest go to retrieval.
4. With a chat model, the answer is written ONLY from the retrieved passages and checked (conversation.check).
   Without it, or when it fails or breaks a rule, the answer is extractive: the passage found, or an abstention.
The audit keeps the outcome, the modes and the documents used, never the text of the question or the history.
"""

import json
import logging
from collections.abc import Iterator, Sequence
from datetime import date
from zoneinfo import ZoneInfo

from fastapi import APIRouter, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from app.core import audit
from app.core.db import utcnow
from app.core.deps import DB, CurrentPrincipal
from app.core.errors import UserFacingError
from app.modules.assistant import conversation as talk
from app.modules.assistant import records
from app.modules.assistant.llm import ChatModel, LlmError, build_chat
from app.modules.assistant.schemas import AskIn, AskOut, Citation, HistoryTurn, RecordSource
from app.modules.catalog.models import Cohort
from app.modules.identity.models import Person
from app.modules.knowledge.embedder import GeminiEmbedder
from app.modules.knowledge.ingest import build_embedder
from app.modules.knowledge.privacy import find_personal_data
from app.modules.knowledge.retrieval import Hit, eligible_titles, retrieve
from app.modules.knowledge.scope import KnowledgeScope, knowledge_scope

router = APIRouter(prefix="/assistant", tags=["assistant"])
logger = logging.getLogger(__name__)

MADRID = ZoneInfo("Europe/Madrid")
CHOOSE_COHORT = "Tienes varias cohortes. Indica cuál (por ejemplo, COH-IA) para consultar los registros."
PERSONAL_DATA = ("Por tu seguridad, no proceso mensajes con datos personales (correos, teléfonos, DNI o nombres de "
                 "personas). Vuelve a escribir la pregunta sin ellos.")
CONTEXT_PASSAGES = 5  # passages the chat model may read; the extractive answer still uses only the first one
EXAMPLES = {
    "learner": ("¿Qué días tengo clase presencial?", "¿Cómo justifico una falta?", "¿Qué hay que entregar en el proyecto?"),
    "docente": ("¿Qué nivel necesita un coder para aprobar?", "¿En cuántos días hay que dar el feedback?",
                "¿Qué hago si un coder acumula faltas?"),
    "staff": ("¿Cuándo es el demo day?", "¿Cómo se evalúan las competencias?", "¿Qué dicen las normas de asistencia?"),
}


def today() -> date:
    """The cut-off date for document validity: today in the platform's time zone (tests replace it)."""
    return utcnow().astimezone(MADRID).date()


def _forbidden(db: DB, p: CurrentPrincipal, message: str) -> UserFacingError:
    audit.record(db, p, "assistant.ask", "knowledge", None, result="forbidden")
    db.commit()
    return UserFacingError(status.HTTP_403_FORBIDDEN, "assistant_forbidden", message)


def _excerpt(hit: Hit) -> str:
    """Chunks start with «title[ · section]: »; the citation already carries the title."""
    cut = hit.text.find(": ", len(hit.title)) if hit.text.startswith(hit.title) else -1
    return hit.text[cut + 2:] if cut != -1 else hit.text


def _citation(hit: Hit) -> Citation:
    return Citation(source_key=hit.source_key, title=hit.title, version=hit.version, valid_from=hit.valid_from,
                    valid_until=hit.valid_until, excerpt=_excerpt(hit))


def _learner(p: CurrentPrincipal) -> bool:
    """A coder: a person without internal roles, who reads documents through an active enrollment."""
    return p.user.person_id is not None and not p.roles


def _audience(p: CurrentPrincipal) -> str:
    if "docente" in p.roles:
        return "docente"
    return "learner" if _learner(p) else "staff"


def _records_answer(db: DB, p: CurrentPrincipal, topic: records.Topic, cohorts: list[str], *,
                    model: str | None = None) -> AskOut:
    """KAN-195: figures come from the read-only tools (#97), never from the documents, a chat model or free SQL."""
    as_of = today()
    if len(cohorts) > 1:
        audit.record(db, p, "assistant.ask", "knowledge", None, result="no_source", mode="template", source_kind="records",
                     topic=topic, reason="cohort_required")
        db.commit()
        return AskOut(status="no_source", mode="template", retrieval=None, answer=CHOOSE_COHORT, citations=[], as_of=as_of,
                      scope_cohorts=cohorts, source_kind="records", model=model)
    found = records.answer(db, p, topic, cohorts[0])
    result = "answered" if found.has_data else "no_source"
    audit.record(db, p, "assistant.ask", "cohort", cohorts[0], result=result, mode="template", source_kind="records",
                 tool=found.tool, aggregate_only=found.aggregate_only)
    db.commit()
    return AskOut(
        status=result, mode="template", retrieval=None, answer=found.text, citations=[], as_of=as_of, scope_cohorts=cohorts,
        source_kind="records", model=model,
        record=RecordSource(tool=found.tool, source=found.source, rule=found.rule, generated_at=found.generated_at,
                            aggregate_only=found.aggregate_only),
    )


def _authorized_scope(body: AskIn, p: CurrentPrincipal, db: DB) -> KnowledgeScope:
    scope = knowledge_scope(db, p)
    if body.cohort_id is not None:
        if body.cohort_id not in scope.cohorts:
            raise _forbidden(db, p, "No tienes acceso a los documentos de esa cohorte.")
        cohort = db.get(Cohort, body.cohort_id)
        scope = KnowledgeScope(cohorts=frozenset({cohort.id}), programs=frozenset({cohort.program_id}))
    if scope.is_empty:
        raise _forbidden(db, p, "Todavía no hay documentos del asistente para tu perfil.")

    return scope


def _records_request(db: DB, p: CurrentPrincipal, question: str,
                     scope: KnowledgeScope) -> tuple[records.Topic, list[str]] | None:
    topic = records.topic_of(question)
    if topic is None:
        return None
    cohorts = records.record_cohorts(db, p, topic, scope.cohorts)
    return (topic, cohorts) if cohorts else None


def _known_names(db: DB) -> list[str]:
    return list(db.scalars(select(Person.display_name)))


def _history(turns: Sequence[HistoryTurn], names: list[str]) -> list[talk.Turn]:
    """Earlier turns for the chat model, without any turn that carries personal data."""
    return [talk.Turn(t.role, t.text) for t in turns if not find_personal_data(t.text, names)]


def _conversation_answer(db: DB, p: CurrentPrincipal, scope: KnowledgeScope, as_of: date, answer: str, *,
                         kind: str, model: str | None, fallback: str | None, abstain: bool = False) -> AskOut:
    """Small talk, help, off topic or a refused message: no course data, no citations."""
    result = "no_source" if abstain else "answered"
    audit.record(db, p, "assistant.ask", "knowledge", None, result=result, mode="template", source_kind="conversation",
                 kind=kind, model=model, fallback=fallback)
    db.commit()
    return AskOut(status=result, mode="template", retrieval=None, answer=answer, citations=[], as_of=as_of,
                  scope_cohorts=sorted(scope.cohorts), source_kind="conversation", model=model, fallback=fallback)


def _documents_answer(db: DB, p: CurrentPrincipal, scope: KnowledgeScope, as_of: date, question: str,
                      history: list[talk.Turn], chat: ChatModel | None, fallback: str | None, *,
                      understood_by: str | None) -> AskOut:
    embedder, _ = build_embedder(dry_run=False)
    try:
        result = retrieve(db, scope, question, today=as_of, embedder=embedder, k=CONTEXT_PASSAGES)
    finally:
        if isinstance(embedder, GeminiEmbedder):
            embedder.close()

    titles = eligible_titles(db, scope, as_of)
    guidance = talk.guidance_for(p.roles, _learner(p))
    if chat is not None:
        passages = [talk.Passage(h.source_key, h.title, _excerpt(h)) for h in result.hits]
        try:
            composed = talk.compose(chat, history, question, passages, guidance, titles)
        except LlmError as exc:
            fallback = exc.code
        except talk.InvalidAnswer as exc:
            fallback = f"rejected_{exc.code}"
        else:
            # One source card per document: its best-ranked passage. Hits are already ordered by relevance.
            best = {h.source_key: h for h in reversed(result.hits)}
            cited = [best[key] for key in composed.cited if key in best]
            outcome = "no_source" if composed.support == "none" else "answered"
            # Without support the model's own words are never shown: they cite nothing, so nothing can back them.
            answer = talk.no_source_reply(guidance, titles) if outcome == "no_source" else composed.answer
            audit.record(db, p, "assistant.ask", "knowledge", None, result=outcome, mode="generated",
                         retrieval=result.mode, documents=sorted({h.source_key for h in cited}), support=composed.support,
                         model=chat.model, embedding_error=result.embedding_error)
            db.commit()
            return AskOut(status=outcome, mode="generated", retrieval=result.mode, answer=answer,
                          citations=[_citation(h) for h in cited], as_of=as_of, scope_cohorts=sorted(scope.cohorts),
                          model=chat.model)

    top = result.hits[0] if result.hits else None
    audit.record(db, p, "assistant.ask", "knowledge", None, result="answered" if top else "no_source", mode="extractive",
                 retrieval=result.mode, documents=sorted({h.source_key for h in result.hits[:3]}),
                 embedding_error=result.embedding_error, fallback=fallback)
    db.commit()
    return AskOut(
        status="answered" if top else "no_source", mode="extractive", retrieval=result.mode,
        answer=f"Según «{top.title}» ({top.version}): {_excerpt(top)}" if top else talk.no_source_reply(guidance, titles),
        citations=[_citation(top)] if top else [], as_of=as_of, scope_cohorts=sorted(scope.cohorts),
        model=understood_by, fallback=fallback,
    )


def _answer(body: AskIn, p: CurrentPrincipal, db: DB, scope: KnowledgeScope) -> AskOut:
    as_of = today()
    names = _known_names(db)
    if find_personal_data(body.question, names):
        return _conversation_answer(db, p, scope, as_of, PERSONAL_DATA, kind="personal_data", model=None,
                                    fallback="personal_data", abstain=True)
    chat, fallback = build_chat()
    try:
        history = _history(body.history, names)
        understanding = talk.understand(chat, history, body.question)
        fallback = fallback or understanding.error
        model = chat.model if chat is not None and understanding.by_model else None
        if understanding.kind == "help":
            titles = eligible_titles(db, scope, as_of)
            return _conversation_answer(db, p, scope, as_of, talk.help_reply(titles, EXAMPLES[_audience(p)]),
                                        kind="help", model=model, fallback=fallback)
        if understanding.kind != "question":
            return _conversation_answer(db, p, scope, as_of, understanding.reply or talk.GREETING_REPLY,
                                        kind=understanding.kind, model=model, fallback=fallback)
        request = _records_request(db, p, understanding.standalone, scope)
        if request:
            return _records_answer(db, p, *request, model=model)
        return _documents_answer(db, p, scope, as_of, understanding.standalone, history, chat, fallback,
                                 understood_by=model)
    finally:
        if chat is not None and hasattr(chat, "close"):
            chat.close()


@router.post("/ask", response_model=AskOut, responses={403: {"description": "Sin documentos en tu ámbito o cohorte ajena"}},
             summary="Preguntar al asistente: respuesta citada, redactada con IA cuando está activa, o «no consta»")
def ask(body: AskIn, p: CurrentPrincipal, db: DB) -> AskOut:
    scope = _authorized_scope(body, p, db)
    return _answer(body, p, db, scope)


def _event(name: str, data: dict) -> str:
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post(
    "/ask/stream",
    response_class=StreamingResponse,
    responses={
        200: {"content": {"text/event-stream": {"schema": {
            "type": "string",
            "description": "SSE: phase ({source_kind}), delta ({text}), answer (AskOut) o error ({code}). answer y error cierran el flujo.",
        }}}},
        401: {"description": "Sesión no válida"},
        403: {"description": "Sin documentos en tu ámbito o cohorte ajena"},
    },
    summary="Consultar el asistente con progreso y respuesta mediante eventos SSE",
)
def ask_stream(body: AskIn, p: CurrentPrincipal, db: DB) -> StreamingResponse:
    scope = _authorized_scope(body, p, db)
    # First guess for the progress message only; the conversation layer can still reroute the question.
    first = "records" if _records_request(db, p, body.question, scope) else "documents"

    def events() -> Iterator[str]:
        yield _event("phase", {"source_kind": first})
        try:
            result = _answer(body, p, db, scope)
        except Exception as exc:
            # Database/provider errors can contain the question. Keep only the exception class.
            logger.error("Assistant stream failed (%s)", type(exc).__name__)
            yield _event("error", {"code": "assistant_unavailable"})
            return

        for start in range(0, len(result.answer), 120):
            yield _event("delta", {"text": result.answer[start:start + 120]})
        yield _event("answer", result.model_dump(mode="json"))

    return StreamingResponse(events(), media_type="text/event-stream", headers={
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
    })
