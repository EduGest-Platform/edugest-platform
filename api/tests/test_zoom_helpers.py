import hashlib
import hmac
from datetime import UTC, datetime
from unittest.mock import Mock
from uuid import uuid4

import httpx
import pytest

from app.core.config import Settings, settings
from app.modules.zoom.client import ZoomClient, ZoomError, ZoomHTTPError, ZoomTokenCache, meeting_reference, meeting_settings
from app.modules.zoom.webhooks import validation_response, verify_signature


def test_authentication_modes():
    assert meeting_settings("open") == {"meeting_authentication": False}
    assert meeting_settings("authenticated") == {"meeting_authentication": True}
    assert meeting_settings("institutional", "profile") == {
        "meeting_authentication": True, "authentication_option": "profile"
    }
    with pytest.raises(ValueError):
        meeting_settings("institutional")


@pytest.mark.parametrize(("mode", "profile_id", "provider_settings", "accepted"), [
    ("open", None, {"meeting_authentication": False, "waiting_room": True}, True),
    ("authenticated", None, {"meeting_authentication": True, "waiting_room": True}, True),
    ("institutional", "profile", {
        "meeting_authentication": True, "waiting_room": True, "authentication_option": "profile",
    }, True),
    ("institutional", "profile", {
        "meeting_authentication": True, "waiting_room": True, "authentication_option": "different-profile",
    }, False),
    ("authenticated", None, {"meeting_authentication": False, "waiting_room": True}, False),
    ("open", None, {"meeting_authentication": False, "waiting_room": False}, False),
    ("authenticated", None, {"meeting_authentication": True}, False),
    ("authenticated", None, {"meeting_authentication": 1, "waiting_room": True}, False),
])
def test_recovery_requires_matching_provider_settings(monkeypatch, mode, profile_id, provider_settings, accepted):
    client = ZoomClient(settings, Mock())
    operation_id = uuid4()
    start_at = datetime(2027, 1, 2, 12, tzinfo=UTC)
    meeting = {"id": "123", "join_url": "https://zoom.us/j/123"}
    lookup = Mock(return_value=httpx.Response(200, json={
        **meeting, "agenda": meeting_reference(operation_id), "host_id": "synthetic-host",
        "start_time": start_at.isoformat(), "duration": 60, "settings": provider_settings,
    }))
    monkeypatch.setattr(client, "_api", lookup)
    args = ("123", operation_id, "synthetic-host", start_at, 60)
    if accepted:
        assert client.recover_meeting(*args, mode=mode, profile_id=profile_id) == meeting
    else:
        with pytest.raises(ZoomError, match="could not verify"):
            client.recover_meeting(*args, mode=mode, profile_id=profile_id)
    lookup.assert_called_once_with("GET", "/meetings/123")


def test_webhook_signature():
    body = b'{"event":"meeting.ended"}'
    signature = "v0=" + hmac.new(b"secret", b"v0:1000:" + body, hashlib.sha256).hexdigest()
    assert verify_signature("secret", "1000", signature, body, now=1001)
    assert not verify_signature("secret", "1000", signature, body + b" ", now=1001)
    assert not verify_signature("secret", "1000", signature, body, now=1301)
    assert not verify_signature("secret", "invalid", signature, body, now=1001)
    assert not verify_signature("secret", "1000", "bad", body, now=1001)


def test_validation_response():
    expected = hmac.new(b"secret", b"challenge", hashlib.sha256).hexdigest()
    assert validation_response("secret", "challenge") == {
        "plainToken": "challenge", "encryptedToken": expected
    }


@pytest.mark.parametrize("now,accepted", [(700, True), (699, False), (1300, True), (1301, False)])
def test_webhook_timestamp_window(now, accepted):
    body = b'{"event":"meeting.ended"}'
    signature = "v0=" + hmac.new(b"secret", b"v0:1000:" + body, hashlib.sha256).hexdigest()
    assert verify_signature("secret", "1000", signature, body, now=now) is accepted


@pytest.mark.parametrize("timestamp", ["", "-1000", "1.0", "１０００", "1234567890123"])
def test_webhook_rejects_malformed_timestamp(timestamp):
    assert not verify_signature("secret", timestamp, "v0=" + "0" * 64, b"{}", now=1000)


@pytest.mark.parametrize("secret,token", [("", "challenge"), ("secret", "")])
def test_validation_requires_secret_and_token(secret, token):
    with pytest.raises(ValueError):
        validation_response(secret, token)


def test_oauth_cache_refreshes_on_expiry_and_rejection(monkeypatch):
    now = [100.0]
    monkeypatch.setattr("app.modules.zoom.client.monotonic", lambda: now[0])
    config = Settings(environment="local", zoom_enabled=True, zoom_account_id="account",
                      zoom_client_id="client", zoom_client_secret="synthetic", zoom_webhook_secret="synthetic")
    cache = ZoomTokenCache()
    transport = Mock()
    transport.request.side_effect = [
        httpx.Response(200, json={"access_token": "first", "expires_in": 120}),
        httpx.Response(200, json={"access_token": "second", "expires_in": 120}),
        httpx.Response(401),
        httpx.Response(200, json={"access_token": "third", "expires_in": 120}),
    ]
    assert ZoomClient(config, transport, cache)._token() == "first"
    now[0] = 159
    client = ZoomClient(config, transport, cache)
    assert client._token() == "first"
    now[0] = 160
    assert client._token() == "second"
    with pytest.raises(ZoomHTTPError):
        client._api("GET", "/meetings/123")
    assert transport.request.call_count == 3
    assert client._token() == "third"
