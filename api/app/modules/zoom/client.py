"""Server-side Zoom transport; no credentials or provider response bodies in errors."""
from datetime import UTC, datetime
from threading import Lock
from time import monotonic
from typing import Literal
from urllib.parse import quote, urlsplit
from uuid import UUID

import httpx
from pydantic import SecretStr

from app.core.config import Settings

AuthenticationMode = Literal["open", "authenticated", "institutional"]


class ZoomError(RuntimeError):
    pass


class ZoomCreateRejected(ZoomError):
    """The provider could not have created a meeting for this request."""


class ZoomHTTPError(ZoomError):
    def __init__(self, status: int):
        super().__init__(f"Zoom rejected request ({status})")
        self.status = status


def meeting_reference(operation_id: UUID) -> str:
    return f"EduGest operation {operation_id}"


def verified_meeting_link(meeting_id: str, join_url: str) -> dict[str, str]:
    parsed = urlsplit(join_url)
    if (not meeting_id.isascii() or not meeting_id.isdecimal() or len(meeting_id) > 32
        or len(join_url) > 2048 or parsed.scheme != "https" or not parsed.hostname
        or not (parsed.hostname == "zoom.us" or parsed.hostname.endswith(".zoom.us"))
        or parsed.username or parsed.password):
        raise ValueError("Invalid Zoom meeting link")
    return {"id": meeting_id, "join_url": join_url}


def meeting_settings(mode: AuthenticationMode, profile_id: str | None = None) -> dict:
    if mode == "open":
        return {"meeting_authentication": False}
    if mode == "authenticated":
        return {"meeting_authentication": True}
    if mode == "institutional" and profile_id and profile_id.strip():
        return {"meeting_authentication": True, "authentication_option": profile_id}
    raise ValueError("Unsupported authentication mode or missing institutional profile")


class ZoomTokenCache:
    """One process-local token, scoped to its exact credential set."""

    def __init__(self):
        self.lock = Lock()
        self.credentials: tuple[SecretStr, SecretStr, SecretStr] | None = None
        self.token: str | None = None
        self.expires_at = 0.0

    def invalidate(self, token: str) -> None:
        with self.lock:
            if self.token == token:
                self.token = None


class ZoomClient:
    def __init__(self, config: Settings, transport: httpx.Client, token_cache: ZoomTokenCache | None = None):
        self.config = config
        self.transport = transport
        self.token_cache = token_cache if token_cache is not None else ZoomTokenCache()

    def _request(self, method: str, url: str, **kwargs) -> httpx.Response:
        try:
            response = self.transport.request(method, url, timeout=15, follow_redirects=False, **kwargs)
        except httpx.HTTPError:
            raise ZoomError("Zoom request failed; outcome may be unknown") from None
        if not 200 <= response.status_code < 300:
            raise ZoomHTTPError(response.status_code)
        return response

    def _token(self) -> str:
        c = self.config
        account, client_id, secret = c.zoom_account_id, c.zoom_client_id, c.zoom_client_secret
        if not c.zoom_enabled or not account or not client_id or not secret:
            raise ZoomError("Zoom integration unavailable")
        credentials = (account, client_id, secret)
        cache = self.token_cache
        with cache.lock:
            now = monotonic()
            if cache.credentials == credentials and cache.token and now < cache.expires_at:
                return cache.token
            response = self._request(
                "POST", "https://zoom.us/oauth/token",
                data={"grant_type": "account_credentials", "account_id": account.get_secret_value()},
                auth=(client_id.get_secret_value(), secret.get_secret_value()),
            )
            try:
                data = response.json()
                token = data["access_token"]
                if not isinstance(token, str) or not token:
                    raise ValueError()
            except (ValueError, KeyError, TypeError):
                raise ZoomError("Invalid Zoom token response") from None
            ttl = data.get("expires_in")
            if type(ttl) is int and ttl > 60:
                cache.credentials = credentials
                cache.token = token
                cache.expires_at = now + min(ttl, 3600) - 60
            else:
                cache.token = None
            return token

    def _authenticated_request(self, method: str, path: str, token: str, **kwargs) -> httpx.Response:
        try:
            return self._request(method, "https://api.zoom.us/v2" + path,
                                 headers={"Authorization": "Bearer " + token}, **kwargs)
        except ZoomHTTPError as exc:
            if exc.status == 401:
                self.token_cache.invalidate(token)
            raise

    def _api(self, method: str, path: str, **kwargs) -> httpx.Response:
        return self._authenticated_request(method, path, self._token(), **kwargs)

    def create_meeting(self, topic: str, start_time: str, duration: int,
                       mode: AuthenticationMode, profile_id: str | None = None, *, host_id: str,
                       operation_id: UUID | None = None) -> dict:
        if not host_id.strip() or host_id.strip().lower() == "me":
            raise ValueError("Explicit Zoom host required")
        try:
            token = self._token()
        except ZoomError:
            raise ZoomCreateRejected("Zoom authentication failed before creating a meeting") from None
        try:
            response = self._authenticated_request(
                "POST", "/users/" + quote(host_id, safe="") + "/meetings", token,
                json={
                    "topic": topic, "type": 2, "start_time": start_time, "duration": duration,
                    **({"agenda": meeting_reference(operation_id)} if operation_id else {}),
                    "settings": {**meeting_settings(mode, profile_id), "join_before_host": False, "waiting_room": True},
                },
            )
        except ZoomHTTPError as exc:
            if exc.status in (400, 401, 403, 404, 422):
                raise ZoomCreateRejected("Zoom refused to create the meeting") from None
            raise
        try:
            data = response.json()
            return verified_meeting_link(str(data["id"]), data["join_url"])
        except (ValueError, KeyError, TypeError, AttributeError):
            raise ZoomError("Invalid meeting response; reconcile before retrying") from None

    def recover_meeting(
        self, meeting_id: str, operation_id: UUID, host_id: str,
        start_at: datetime, duration_minutes: int, *,
        mode: AuthenticationMode, profile_id: str | None = None,
    ) -> dict[str, str]:
        if not meeting_id.isascii() or not meeting_id.isdecimal() or len(meeting_id) > 32:
            raise ValueError("Invalid meeting ID")
        response = self._api("GET", "/meetings/" + meeting_id)
        try:
            data = response.json()
            if (str(data["id"]) != meeting_id or data["agenda"] != meeting_reference(operation_id)
                or data["host_id"] != host_id or data["duration"] != duration_minutes
                or datetime.fromisoformat(data["start_time"]) != start_at.astimezone(UTC).replace(microsecond=0)):
                raise ValueError("Meeting does not match the original operation")
            settings = data["settings"]
            expected = meeting_settings(mode, profile_id)
            if (settings["meeting_authentication"] is not expected["meeting_authentication"]
                or settings["waiting_room"] is not True
                or ("authentication_option" in expected
                    and settings["authentication_option"] != expected["authentication_option"])):
                raise ValueError("Meeting settings do not match the original operation")
            return verified_meeting_link(meeting_id, data["join_url"])
        except (ValueError, KeyError, TypeError, AttributeError):
            raise ZoomError("Zoom could not verify the original operation") from None

    def update_authentication(self, meeting_id: str, mode: AuthenticationMode,
                              profile_id: str | None = None) -> None:
        if not meeting_id.isascii() or not meeting_id.isdecimal():
            raise ValueError("Invalid meeting ID")
        self._api("PATCH", "/meetings/" + meeting_id,
                  json={"settings": meeting_settings(mode, profile_id)})

    def delete_meeting(self, meeting_id: str) -> None:
        if not meeting_id.isascii() or not meeting_id.isdecimal():
            raise ValueError("Invalid meeting ID")
        self._api("DELETE", "/meetings/" + meeting_id)

    def participant_report(self, meeting_id: str, *, page_limit: int = 100) -> list[dict]:
        # Non-recurring meetings only; occurrence UUID support is a separate concern.
        if not meeting_id.isascii() or not meeting_id.isdecimal():
            raise ValueError("Invalid meeting ID")
        participants = []
        cursor = ""
        seen = set()
        for _ in range(page_limit):
            response = self._api("GET", "/report/meetings/" + meeting_id + "/participants",
                                 params={"page_size": 300, "next_page_token": cursor})
            try:
                data = response.json()
                rows = data["participants"]
                cursor = data.get("next_page_token", "")
                if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows) or not isinstance(cursor, str):
                    raise ValueError()
            except (KeyError, ValueError, TypeError, AttributeError):
                raise ZoomError("Invalid participant report") from None
            participants.extend(rows)
            if not cursor:
                return participants
            if cursor in seen:
                break
            seen.add(cursor)
        raise ZoomError("Incomplete participant report")
