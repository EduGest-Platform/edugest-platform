"""KAN-175: what an applicant is told about a selection outcome is fixed and generic.

PO decision 2026-11-22 (generic external communication) and 2026-11-28 (the wording lives in one catalogue that a
future e-mail channel must reuse). The free-text reason of a decision must never reach the message.
"""

from uuid import UUID

import pytest

from app.modules.learning.models import Enrollment
from app.modules.selection.external_message import NON_ADMISSION_SUPPORT, external_communication
from app.modules.selection.schemas import Decision
from tests.conftest import COORD, SEL_IA, login
from tests.test_own_selection_outcome import create_applicant_account, own_outcome_path
from tests.test_selection_decisions import accept_place, decide, make_application, make_cohort

PRIVATE_REASON = "zq8vexyl-internal-marker-4471"


def test_no_message_exists_before_a_decision_is_applied():
    assert external_communication(None) is None
    assert external_communication("") is None


def test_no_message_once_the_outcome_is_no_longer_in_force():
    assert external_communication("admitida", "retirada") is None, "A resignation leaves the stage retirada, outcome admitida."
    assert external_communication("admitida", "admitida") == external_communication("admitida")


@pytest.mark.parametrize("outcome", Decision.__args__)
def test_every_outcome_has_one_generic_message(outcome):
    message = external_communication(outcome)
    assert message is not None and message.message
    assert (message.support_recommendation is not None) == (outcome == "no_admitida")


def test_only_the_non_admission_carries_a_support_recommendation():
    refusal = external_communication("no_admitida")
    assert refusal.code == "not_admitted" and refusal.support_recommendation == NON_ADMISSION_SUPPORT
    assert "automática" in external_communication("lista_espera").message


def test_applicant_receives_the_generic_message_and_never_the_internal_reason(client, db):
    make_cohort(db)
    application = make_application(db)
    applicant = login(client, create_applicant_account(db, application))
    path = own_outcome_path(application.id)

    first = decide(client, login(client, SEL_IA), application.id, "no_admitida", reason=PRIVATE_REASON)
    assert first.status_code == 202, first.text
    pending = client.get(path, headers=applicant).json()
    assert pending["communication"] is None, "A pending vote is not an outcome and says nothing externally."

    final = decide(client, login(client, COORD), application.id, "no_admitida", reason=PRIVATE_REASON)
    assert final.status_code == 201, final.text
    response = client.get(path, headers=applicant)
    assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
    assert response.json()["communication"] == external_communication("no_admitida").model_dump()
    assert PRIVATE_REASON not in response.text


def test_a_withdrawn_enrollment_keeps_the_decision_without_the_admission_message(client, db):
    make_cohort(db)
    application = make_application(db)
    applicant = login(client, create_applicant_account(db, application))
    path = own_outcome_path(application.id)

    assert decide(client, login(client, SEL_IA), application.id, "admitida").status_code == 202
    assert decide(client, login(client, COORD), application.id, "admitida").status_code == 201
    accept_place(client, application.id)
    admitted = client.get(path, headers=applicant)
    assert admitted.status_code == 200
    assert admitted.json()["communication"]["code"] == "admitted"
    enrollment = db.get(Enrollment, UUID(admitted.json()["enrollment"]["enrollment_id"]))
    # A formalised withdrawal changes the enrollment but preserves the applied admission.
    enrollment.estado = "baja_voluntaria"
    db.commit()

    withdrawn = client.get(path, headers=applicant)
    assert withdrawn.status_code == 200
    body = withdrawn.json()
    assert body["stage"] == body["outcome"] == "admitida"
    assert body["enrollment"]["status"] == "baja_voluntaria"
    assert body["communication"] is None
