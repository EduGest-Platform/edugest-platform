"""KAN-106: applying needs no account, and nothing the sender holds afterwards opens the application.

PO decision (17/11/2026): the receipt code identifies the file but authorises nothing. Secure recovery is a later
task, so these tests describe what must stay true until it exists. Linking by a human decision is covered by
`test_identity_review.py`.
"""

import uuid

import pytest
from sqlalchemy import func, select

from app.modules.admissions.models import Application
from app.modules.identity.models import AuthSession, User
from tests.conftest import ADMIN, ASPIRANTE, CODER, login, new_application
from tests.test_contract import PUBLIC

OWN_LIST = "/api/v1/me/applications"
# KAN-42 adds only the orientative level of the course test: no credential, no session, no personal data.
RECEIPT_FIELDS = {"id", "codigo", "call_id", "stage", "created_at", "prueba_nivel"}
OTHER_CALL = "CONV-DATA-2027A"


def submit(client, headers: dict | None = None, **over) -> dict:
    response = client.post("/api/v1/applications", json=new_application(**over), headers=headers or {})
    assert response.status_code == 201, response.text
    return response.json()


def dossier_path(application_id: str) -> str:
    return f"/api/v1/applications/{application_id}"


def outcome_path(application_id: str) -> str:
    return f"{OWN_LIST}/{application_id}/selection-outcome"


def own_ids(client, headers: dict) -> list[str]:
    response = client.get(OWN_LIST, headers=headers)
    assert response.status_code == 200, response.text
    return [item["id"] for item in response.json()]


def without_request_id(response) -> dict:
    return {key: value for key, value in response.json().items() if key != "request_id"}


def test_anonymous_receipt_carries_no_credential_and_starts_no_session(client, db):
    sessions_before = db.scalar(select(func.count()).select_from(AuthSession))
    response = client.post("/api/v1/applications", json=new_application())
    assert response.status_code == 201, response.text
    assert set(response.json()) == RECEIPT_FIELDS
    assert "set-cookie" not in response.headers and "authorization" not in response.headers
    assert db.scalar(select(func.count()).select_from(AuthSession)) == sessions_before


@pytest.mark.parametrize("receipt_value", ["codigo", "id"])
def test_receipt_values_do_not_work_as_a_credential_in_any_transport(client, receipt_value):
    receipt = submit(client)
    value = receipt[receipt_value]
    attempts = [
        {},
        {"headers": {"Authorization": f"Bearer {value}"}},
        {"headers": {"Authorization": f"Basic {value}"}},
        {"headers": {"Cookie": f"session={value}; access_token={value}"}},
        {"params": {"access_token": value}},
        {"params": {"token": value, "codigo": value}},
    ]
    reads = [
        (OWN_LIST, {}),
        (outcome_path(receipt["id"]), {}),
        (dossier_path(receipt["id"]), {}),
        ("/api/v1/applications", {"q": value}),
    ]
    for path, search in reads:
        for attempt in attempts:
            query = {**search, **attempt.get("params", {})}
            response = client.get(path, params=query, headers=attempt.get("headers"))
            assert response.status_code == 401, f"{path} {attempt} answered {response.status_code}"


def test_anonymous_operations_are_a_reviewed_closed_list():
    """A recovery route is a new anonymous surface, so it must change this list in a reviewed diff.

    `test_public_routes_auth.py` requires a 401 from every documented operation outside `PUBLIC`.
    """
    assert PUBLIC == {
        ("/health", "get"),
        ("/api/v1/auth/login", "post"),
        ("/api/v1/calls", "get"),
        ("/api/v1/public/courses", "get"),
        ("/api/v1/public/courses/{course_id}", "get"),
        ("/api/v1/applications", "post"),
        ("/api/v1/public/calls/{call_id}/knowledge-check", "get"),  # KAN-42: questions only, no answers, no personal data
        ("/api/v1/public/application-status/requests", "post"),  # KAN-42: same answer always, throttled
        ("/api/v1/public/application-status/view", "post"),  # KAN-42: read-only, needs a private 24 h link
    }


@pytest.mark.parametrize("account", [ASPIRANTE, CODER])
def test_a_signed_in_person_sees_their_own_application_and_not_an_anonymous_one(client, account):
    foreign = submit(client)
    headers = login(client, account)
    own = submit(client, headers=headers, email=account, call_id=OTHER_CALL)

    listed = own_ids(client, headers)
    assert own["id"] in listed and foreign["id"] not in listed
    known_to_session = client.get("/api/v1/auth/me", headers=headers).json()["application_ids"]
    assert own["id"] in known_to_session and foreign["id"] not in known_to_session

    assert client.get(outcome_path(own["id"]), headers=headers).status_code == 200
    denied = client.get(outcome_path(foreign["id"]), headers=headers)
    assert denied.status_code == 404 and denied.json()["code"] == "application_not_found"
    assert client.get(dossier_path(foreign["id"]), headers=headers).status_code == 403
    assert client.get("/api/v1/applications", params={"q": foreign["codigo"]}, headers=headers).status_code == 403
    unchanged = client.get(OWN_LIST, params={"codigo": foreign["codigo"], "application_id": foreign["id"]}, headers=headers)
    assert [item["id"] for item in unchanged.json()] == listed


@pytest.mark.parametrize("path_for, expected_status", [(outcome_path, 404), (dossier_path, 403)])
def test_an_applicant_cannot_tell_a_foreign_application_from_an_unknown_one(client, path_for, expected_status):
    foreign = submit(client)
    headers = login(client, ASPIRANTE)
    answer_foreign = client.get(path_for(foreign["id"]), headers=headers)
    answer_unknown = client.get(path_for(str(uuid.uuid4())), headers=headers)
    assert answer_foreign.status_code == answer_unknown.status_code == expected_status
    assert without_request_id(answer_foreign) == without_request_id(answer_unknown)


def test_matching_email_alone_does_not_hand_an_anonymous_application_to_an_account(client, db):
    """The form does not prove who typed the email, so submitting it must not give that account the file."""
    account_person_id = db.scalar(select(User.person_id).where(User.email == ASPIRANTE))
    receipt = submit(client, email=ASPIRANTE)
    assert db.scalar(select(Application.person_id).where(Application.id == receipt["id"])) != account_person_id
    headers = login(client, ASPIRANTE)
    assert receipt["id"] not in own_ids(client, headers)
    denied = client.get(outcome_path(receipt["id"]), headers=headers)
    assert denied.status_code == 404 and denied.json()["code"] == "application_not_found"


def test_a_taken_email_blocks_a_second_intake_from_everyone_including_its_owner(client):
    """Current behaviour behind ADR 0009 P1/P2, recorded so a change to it is a deliberate one."""
    submit(client, email=ASPIRANTE)
    again = new_application(email=ASPIRANTE)
    assert client.post("/api/v1/applications", json=again).status_code == 409
    assert client.post("/api/v1/applications", json=again, headers=login(client, ASPIRANTE)).status_code == 409
    manual = {key: value for key, value in again.items() if key != "acepta_datos_sinteticos"}
    manual |= {"origin_channel": "telefono", "confirma_datos_sinteticos": True}
    assert client.post("/api/v1/manual-intake/applications", json=manual, headers=login(client, ADMIN)).status_code == 409
