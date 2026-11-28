from types import SimpleNamespace

import pytest
from sqlalchemy import select

from app.core.db import utcnow
from app.modules.email.access import may_deliver
from app.modules.email.service import enqueue
from app.modules.email.templates import RenderedEmail
from app.modules.identity.models import Person, RoleAssignment, User
from app.modules.learning.models import Enrollment
from tests.conftest import ADMIN, DOCENTE


@pytest.fixture
def delivery(db):
    sender = db.scalar(select(User).where(User.email == DOCENTE))
    enrollment = db.scalar(select(Enrollment).where(
        Enrollment.cohort_id == "COH-IA", Enrollment.estado == "activa",
    ))
    person = db.get(Person, enrollment.person_id)
    item = SimpleNamespace(enrollment_id=enrollment.id, cohort_id=enrollment.cohort_id,
                           recipient=person.email, created_by=sender.id)
    return item, enrollment, person, sender


@pytest.mark.parametrize("change", [None, "legacy", "withdrawn", "address", "inactive_sender", "revoked_scope"])
def test_delivery_checks_current_eligibility(db, delivery, change):
    item, enrollment, person, sender = delivery
    if change == "legacy":
        item.enrollment_id = None
    elif change == "withdrawn":
        enrollment.estado = "baja_voluntaria"
    elif change == "address":
        person.email = "changed-address@example.test"
    elif change == "inactive_sender":
        sender.is_active = False
    elif change == "revoked_scope":
        assignment = db.scalar(select(RoleAssignment).where(
            RoleAssignment.user_id == sender.id, RoleAssignment.scope_id == enrollment.cohort_id,
        ))
        assignment.revoked_at = utcnow()
    db.flush()
    assert may_deliver(db, item) is (change is None)


def test_idempotency_keys_are_independent_per_sender(db, delivery):
    item, _, _, sender = delivery
    admin = db.scalar(select(User).where(User.email == ADMIN))
    payload = dict(idempotency_key="same-synthetic-reference", cohort_id=item.cohort_id,
                   enrollment_id=item.enrollment_id, recipient=item.recipient,
                   rendered=RenderedEmail("Aviso", "Texto", "<p>Texto</p>"), available_at=utcnow())
    first = enqueue(db, created_by=sender.id, **payload)
    second = enqueue(db, created_by=admin.id, **payload)
    assert first != second
    assert enqueue(db, created_by=sender.id, **payload) == first
    assert enqueue(db, created_by=admin.id, **payload) == second
