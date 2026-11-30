"""Coordination board: columns follow real stages, each profile sees only what it may, and nothing here decides admission."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import func, select

from app.modules.admissions.models import Application
from app.modules.audit.models import AuditEvent
from app.modules.board.service import board_column
from app.modules.selection.models import SelectionDecision
from tests.conftest import ADMIN, CAPT_DATA, CAPT_IA, CODER, COORD, DOCENTE, SEL_IA, login, new_application

REASON = "Synthetic board journey"


def apply(client, email="board.person@example.test"):
    response = client.post("/api/v1/applications", json=new_application(email=email))
    assert response.status_code == 201, response.text
    return response.json()


def invite(client, receipt):
    response = client.post(f"/api/v1/applications/{receipt['id']}/preselection-decisions", headers=login(client, CAPT_IA),
                           json={"decision": "convocada", "reason": REASON})
    assert response.status_code == 201, response.text


def vote(client, receipt, who, decision, expected):
    response = client.post(f"/api/v1/applications/{receipt['id']}/selection-decisions", headers=login(client, who),
                           json={"decision": decision, "reason": "Internal reason that must not travel"})
    assert response.status_code == expected, response.text


def board(client, who):
    response = client.get("/api/v1/board", headers=login(client, who))
    assert response.status_code == 200, response.text
    return {card["codigo"]: card for card in response.json()["cards"]}


def card_url(receipt, rest):
    return f"/api/v1/board/applications/{receipt['id']}/{rest}"


def mark(client, receipt, who, kind="tal_vez", detail="Synthetic missing document"):
    return client.put(card_url(receipt, f"marks/{kind}"), headers=login(client, who), json={"detail": detail})


@pytest.mark.parametrize(("stage", "marks", "column"), [
    ("enviada", set(), "aspirantes"), ("requisitos_en_revision", set(), "aspirantes"),
    ("convocada", set(), "entrevistados"), ("pendiente_decision_humana", set(), "entrevistados"),
    ("enviada", {"tal_vez"}, "tal_vez"), ("convocada", {"tal_vez"}, "tal_vez"),
    ("admitida", {"tal_vez"}, "admitidos"), ("lista_espera", {"tal_vez"}, "lista_espera"),
    ("no_admitida", set(), "esta_vez_no"), ("no_admitida", {"recomendacion"}, "recomendaciones"),
    ("retirada", set(), None),
])
def test_the_column_follows_the_real_stage(stage, marks, column):
    assert board_column(stage, marks) == column


def test_the_team_sees_the_cards_of_its_scope_only(client):
    receipt = apply(client)
    assert receipt["codigo"] in board(client, CAPT_IA)
    assert receipt["codigo"] not in board(client, CAPT_DATA)
    assert {card["call_id"] for card in board(client, CAPT_DATA).values()} == {"CONV-DATA-2027A"}
    assert receipt["codigo"] in board(client, COORD)


def test_a_teacher_sees_invited_people_of_every_call_without_private_details(client):
    waiting = apply(client, "not.invited@example.test")
    invited = apply(client)
    invite(client, invited)
    mark(client, invited, SEL_IA)
    vote(client, invited, SEL_IA, "lista_espera", 202)
    cards = board(client, DOCENTE)
    assert waiting["codigo"] not in cards
    card = cards[invited["codigo"]]
    assert card["column"] == "tal_vez" and card["marks"] == [{"kind": "tal_vez", "detail": None}]
    assert card["votes"] == [{"actor": "Selección IA (demo)", "decision": "lista_espera"}]
    assert card["next_action_owner"] is None and card["labels"] == []
    assert not card["can_edit"] and not card["can_open_dossier"]
    assert "example.test" not in str(card) and "Internal reason" not in str(card)


def test_a_teacher_still_cannot_open_the_dossier_or_mark_or_vote(client, db):
    receipt = apply(client)
    invite(client, receipt)
    teacher = login(client, DOCENTE)
    assert client.get(f"/api/v1/applications/{receipt['id']}", headers=teacher).status_code == 403
    assert mark(client, receipt, DOCENTE).status_code == 403
    vote(client, receipt, DOCENTE, "no_admitida", 403)


def test_the_limit_never_hides_a_card_the_caller_may_see(client, monkeypatch):
    mine = apply(client)
    for number in range(2):  # newer applications of the other call, outside this recruiter's scope
        response = client.post("/api/v1/applications", json=new_application(
            email=f"newer.{number}@example.test", call_id="CONV-DATA-2027A"))
        assert response.status_code == 201, response.text
    monkeypatch.setattr("app.modules.board.service.CARD_LIMIT", 1)
    assert list(board(client, CAPT_IA)) == [mine["codigo"]]


@pytest.mark.parametrize("who", [CAPT_DATA, CODER, None])
def test_nobody_outside_the_scope_writes_on_a_card(client, who):
    receipt = apply(client)
    headers = login(client, who) if who else {}
    attempts = [
        client.put(card_url(receipt, "marks/tal_vez"), headers=headers, json={"detail": "Synthetic"}),
        client.delete(card_url(receipt, "marks/tal_vez"), headers=headers),
        client.put(card_url(receipt, "labels/pendiente_de_llamada"), headers=headers),
        client.delete(card_url(receipt, "labels/pendiente_de_llamada"), headers=headers),
        client.post(card_url(receipt, "observations"), headers=headers,
                    json={"body": "Synthetic", "opinion": "a_favor"}),
        client.get(card_url(receipt, "observations"), headers=headers),
        client.post(card_url(receipt, "presence"), headers=headers),
    ]
    expected = {401} if who is None else {403, 404}
    assert {r.status_code for r in attempts} <= expected, [r.status_code for r in attempts]
    assert board(client, CAPT_IA)[receipt["codigo"]]["observations"] == 0


def test_a_teacher_cannot_label_or_remove_marks(client):
    receipt = apply(client)
    invite(client, receipt)
    mark(client, receipt, SEL_IA)
    teacher = login(client, DOCENTE)
    assert client.put(card_url(receipt, "labels/pendiente_de_llamada"), headers=teacher).status_code == 403
    assert client.delete(card_url(receipt, "labels/pendiente_de_llamada"), headers=teacher).status_code == 403
    assert client.delete(card_url(receipt, "marks/tal_vez"), headers=teacher).status_code == 403
    assert board(client, CAPT_IA)[receipt["codigo"]]["column"] == "tal_vez"


def test_coordination_moves_cards_without_opening_the_dossier_or_changing_the_stage(client, db):
    receipt = apply(client)
    card = board(client, COORD)[receipt["codigo"]]
    assert card["can_edit"] and not card["can_open_dossier"]
    assert mark(client, receipt, COORD).status_code == 204
    assert board(client, COORD)[receipt["codigo"]]["column"] == "tal_vez"
    assert client.delete(card_url(receipt, "marks/tal_vez"), headers=login(client, COORD)).status_code == 204
    assert board(client, COORD)[receipt["codigo"]]["column"] == "aspirantes"
    db.expire_all()
    assert db.get(Application, uuid.UUID(receipt["id"])).stage == "enviada"
    assert client.get(f"/api/v1/applications/{receipt['id']}", headers=login(client, COORD)).status_code == 403


@pytest.mark.parametrize("who", [CODER])
def test_a_person_account_has_no_board(client, who):
    assert client.get("/api/v1/board", headers=login(client, who)).status_code == 403


def test_an_anonymous_request_is_rejected(client):
    assert client.get("/api/v1/board").status_code == 401


def test_a_card_outside_your_view_looks_like_it_does_not_exist(client):
    receipt = apply(client)
    for who, target in ((CAPT_DATA, receipt), (DOCENTE, receipt), (ADMIN, {"id": str(uuid.uuid4())})):
        response = client.get(card_url(target, "observations"), headers=login(client, who))
        assert response.status_code == 404 and response.json()["code"] == "card_not_found"


def test_maybe_moves_the_card_and_never_changes_the_stage(client, db):
    receipt = apply(client)
    decisions = db.scalar(select(func.count()).select_from(SelectionDecision))
    assert mark(client, receipt, CAPT_IA).status_code == 204
    assert board(client, CAPT_IA)[receipt["codigo"]]["column"] == "tal_vez"
    db.expire_all()
    assert db.get(Application, uuid.UUID(receipt["id"])).stage == "enviada"
    assert db.scalar(select(func.count()).select_from(SelectionDecision)) == decisions
    assert client.delete(card_url(receipt, "marks/tal_vez"), headers=login(client, CAPT_IA)).status_code == 204
    assert board(client, CAPT_IA)[receipt["codigo"]]["column"] == "aspirantes"


def test_replacing_a_mark_keeps_one_active(client):
    receipt = apply(client)
    mark(client, receipt, CAPT_IA, detail="First synthetic detail")
    assert mark(client, receipt, CAPT_IA, detail="Second synthetic detail").status_code == 204
    assert board(client, CAPT_IA)[receipt["codigo"]]["marks"] == [{"kind": "tal_vez", "detail": "Second synthetic detail"}]


def test_a_recommendation_needs_the_non_admission_to_be_decided_first(client):
    receipt = apply(client)
    early = mark(client, receipt, SEL_IA, "recomendacion", "Synthetic course elsewhere")
    assert early.status_code == 409 and early.json()["code"] == "mark_not_available"
    invite(client, receipt)
    vote(client, receipt, SEL_IA, "no_admitida", 202)
    vote(client, receipt, ADMIN, "no_admitida", 201)
    assert board(client, SEL_IA)[receipt["codigo"]]["column"] == "esta_vez_no"
    assert mark(client, receipt, SEL_IA, "recomendacion", "Synthetic course elsewhere").status_code == 204
    assert board(client, SEL_IA)[receipt["codigo"]]["column"] == "recomendaciones"
    assert mark(client, receipt, SEL_IA).status_code == 409


@pytest.mark.parametrize("body", [{"detail": "   "}, {"detail": "x" * 301}, {}])
def test_a_mark_needs_a_short_detail(client, body):
    receipt = apply(client)
    response = client.put(card_url(receipt, "marks/tal_vez"), headers=login(client, CAPT_IA), json=body)
    assert response.status_code == 422


def test_labels_come_from_the_closed_list(client):
    receipt = apply(client)
    headers = login(client, CAPT_IA)
    assert client.put(card_url(receipt, "labels/free text"), headers=headers).status_code == 422
    for _ in range(2):  # adding twice is harmless
        assert client.put(card_url(receipt, "labels/segunda_entrevista"), headers=headers).status_code == 204
    assert board(client, CAPT_IA)[receipt["codigo"]]["labels"] == ["segunda_entrevista"]
    for _ in range(2):
        assert client.delete(card_url(receipt, "labels/segunda_entrevista"), headers=headers).status_code == 204
    assert board(client, CAPT_IA)[receipt["codigo"]]["labels"] == []


def test_changing_one_label_never_removes_another(client):
    receipt = apply(client)
    first, second = login(client, CAPT_IA), login(client, SEL_IA)
    # Both people work from a card that had no labels.
    assert client.put(card_url(receipt, "labels/documentacion_pendiente"), headers=first).status_code == 204
    assert client.put(card_url(receipt, "labels/pendiente_de_llamada"), headers=second).status_code == 204
    assert board(client, CAPT_IA)[receipt["codigo"]]["labels"] == ["documentacion_pendiente", "pendiente_de_llamada"]


def test_two_heartbeats_of_the_same_person_do_not_collide(client):
    receipt = apply(client)
    headers = login(client, CAPT_IA)
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda _: client.post(card_url(receipt, "presence"), headers=headers), range(8)))
    assert {r.status_code for r in results} == {204}, [r.text for r in results]


def test_a_teacher_opinion_is_shared_with_the_team_and_is_not_a_vote(client, db):
    receipt = apply(client)
    invite(client, receipt)
    teacher = login(client, DOCENTE)
    written = client.post(card_url(receipt, "observations"), headers=teacher,
                          json={"body": "Synthetic observation during the interview", "opinion": "a_favor"})
    assert written.status_code == 204, written.text
    seen = client.get(card_url(receipt, "observations"), headers=login(client, SEL_IA)).json()
    assert [(o["author"], o["opinion"], o["mine"]) for o in seen["items"]] == [("Docente demo", "a_favor", False)]
    assert seen["votes"] == []
    assert board(client, SEL_IA)[receipt["codigo"]]["observations"] == 1
    vote(client, receipt, SEL_IA, "no_admitida", 202)  # one vote is still pending: the opinion did not count


def test_the_observation_text_never_reaches_the_audit_log(client, db):
    receipt = apply(client)
    client.post(card_url(receipt, "observations"), headers=login(client, CAPT_IA), json={"body": "Marker text 91"})
    db.expire_all()
    events = list(db.scalars(select(AuditEvent).where(AuditEvent.action == "board.observation_added")))
    assert len(events) == 1 and "Marker text 91" not in str(events[0].meta)


def test_presence_shows_other_people_only(client):
    receipt = apply(client)
    assert client.post(card_url(receipt, "presence"), headers=login(client, CAPT_IA)).status_code == 204
    assert board(client, ADMIN)[receipt["codigo"]]["viewers"] == ["Captación IA (demo)"]
    assert board(client, CAPT_IA)[receipt["codigo"]]["viewers"] == []


def test_polling_the_board_writes_one_audit_row_per_person_and_hour(client, db):
    for _ in range(3):
        board(client, ADMIN)
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(AuditEvent).where(AuditEvent.action == "board.viewed")) == 1
