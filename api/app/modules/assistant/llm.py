"""Chat model used by the assistant to understand messages and to write answers (KAN-63).

The assistant depends only on the ChatModel protocol, so tests use FakeChat and never call the network.
The model always returns JSON that follows the schema we send, so the caller never parses free text.
Errors carry a short code that is safe to log and audit: never the API key, the prompt or the answer.
"""

from __future__ import annotations

import json
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from typing import Protocol

import httpx

from app.core.config import settings

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
RETRY_STATUS = frozenset({429, 500, 503})


class LlmError(RuntimeError):
    """The model gave no usable answer. `code` is the only detail: no secrets, no text."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class Message:
    role: str  # "user" or "model", as the Gemini API names them
    text: str


class ChatModel(Protocol):
    model: str

    def generate_json(self, system: str, messages: Sequence[Message], schema: dict) -> dict: ...


class GeminiChat:
    """Gemini generateContent with structured JSON output, low temperature and one retry on rate limits."""

    def __init__(self, api_key: str, model: str, client: httpx.Client | None = None, timeout: float = 20.0,
                 attempts: int = 2, sleep: Callable[[float], None] | None = None):
        if not api_key:
            raise LlmError("missing_api_key")
        self.model = model
        self._client = client or httpx.Client(timeout=timeout)
        self._headers = {"x-goog-api-key": api_key}
        self._attempts = attempts
        self._sleep = sleep or (lambda seconds: None)

    def close(self) -> None:
        self._client.close()

    def generate_json(self, system: str, messages: Sequence[Message], schema: dict) -> dict:
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": m.role, "parts": [{"text": m.text}]} for m in messages],
            "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json", "responseSchema": schema},
        }
        response = self._post(body)
        try:
            text = response.json()["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(text)
        except (ValueError, KeyError, IndexError, TypeError):
            raise LlmError("unexpected_response") from None
        if not isinstance(parsed, dict):
            raise LlmError("unexpected_response")
        return parsed

    def _post(self, body: dict) -> httpx.Response:
        code = "no_attempt"
        for attempt in range(1, self._attempts + 1):
            try:
                response = self._client.post(GEMINI_URL.format(model=self.model), json=body, headers=self._headers)
            except httpx.TimeoutException:
                raise LlmError("timeout") from None  # waiting again would double the delay for the person asking
            except httpx.TransportError:
                code = "network_error"
            else:
                if response.status_code == 200:
                    return response
                code = f"http_{response.status_code}"
                if response.status_code not in RETRY_STATUS:
                    raise LlmError(code)
            if attempt < self._attempts:
                self._sleep(attempt)
        raise LlmError(code)


@dataclass
class FakeChat:
    """Scripted answers for tests: each call pops the next reply (a dict, or an LlmError to raise)."""

    replies: list[dict | LlmError] = field(default_factory=list)
    model: str = "fake-chat-v1"
    calls: list[tuple[str, list[Message]]] = field(default_factory=list)

    def generate_json(self, system: str, messages: Sequence[Message], schema: dict) -> dict:
        self.calls.append((system, list(messages)))
        if not self.replies:
            raise LlmError("no_reply")
        reply = self.replies.pop(0)
        if isinstance(reply, LlmError):
            raise reply
        return reply

    def close(self) -> None:
        pass


def build_chat() -> tuple[ChatModel | None, str | None]:
    """The model, or None. The second value says why the assistant answers without it (safe to show and audit)."""
    if not settings.llm_enabled:
        return None, "llm_disabled"
    key = settings.gemini_api_key.get_secret_value() if settings.gemini_api_key else ""
    try:
        return GeminiChat(key, settings.llm_model, timeout=settings.llm_timeout_seconds), None
    except LlmError as exc:
        return None, exc.code
