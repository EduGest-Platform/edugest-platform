"""KAN-258: one-use invitation token, expiry, revocation and no-leak regressions (PostgreSQL).

Complements test_staff_security.py / test_staff_acceptance.py with the cases they do not cover: a uniform failure for
uniform unavailable responses, concurrent acceptance, consumed-token management, API bounds, and token redaction.
"""
import json
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.core.db import utcnow
from app.core.security import token_hash
from app.main import app
from app.modules.audit.models import AuditEvent
from app.modules.identity.models import RoleAssignment, User
from app.modules.staff.models import Invitation, StaffProfile
from tests.conftest import ADMIN, SEL_IA, login
from tests.test_staff_issuance import issue

ACCEPT = '/api/v1/staff/invitations/accept'


def accept(client, headers, token):
    return client.post(ACCEPT, headers=headers, json={'token': token})


def row_of(db, receipt):
    return db.get(Invitation, uuid.UUID(receipt['invitation']['id']))


def failure_signature(response):
    body = response.json()
    return response.status_code, body['code'], body['message'] if 'message' in body else body.get('detail')


def test_every_unavailable_reason_looks_the_same_to_the_caller(client, db):
    """Return the same public error for expired, revoked, rotated, unknown and malformed tokens."""
    admin, owner = login(client, ADMIN), login(client, SEL_IA)
    signatures = {}

    expired = issue(client, db, admin).json()
    stale = row_of(db, expired)
    stale.created_at, stale.expires_at = utcnow() - timedelta(hours=2), utcnow() - timedelta(hours=1)
    db.commit()
    signatures['expired'] = failure_signature(accept(client, owner, expired['token']))

    revoked = issue(client, db, admin).json()
    assert client.post(f"/api/v1/staff/invitations/{revoked['invitation']['id']}/revoke", headers=admin).status_code == 200
    signatures['revoked'] = failure_signature(accept(client, owner, revoked['token']))

    rotated = issue(client, db, admin).json()
    renewed = client.post(f"/api/v1/staff/invitations/{rotated['invitation']['id']}/renew", headers=admin, json={})
    assert renewed.status_code == 201
    signatures['rotated'] = failure_signature(accept(client, owner, rotated['token']))

    signatures['unknown'] = failure_signature(accept(client, owner, 'x' * 43))
    signatures['garbage'] = failure_signature(accept(client, owner, 'not a token ' * 3))

    assert len(set(signatures.values())) == 1, signatures
    assert next(iter(signatures.values()))[:2] == (400, 'invitation_unavailable')
    # The still-valid rotation successor was never touched by the failed attempts.
    successor = db.get(Invitation, uuid.UUID(renewed.json()['invitation']['id']))
    db.refresh(successor)
    assert successor.used_at is None and successor.revoked_at is None


def test_concurrent_acceptance_consumes_the_invitation_exactly_once(client, db):
    """Outcome check under simultaneous requests. It does not prove the FOR UPDATE ordering: removing the lock alone did
    not make it fail in local mutation runs, so it guards the observable result (one success, one audit event)."""
    receipt = issue(client, db, login(client, ADMIN)).json()
    owner = login(client, SEL_IA)
    before = db.scalar(select(func.count()).select_from(RoleAssignment))
    states_before = {profile.id: profile.state for profile in db.scalars(select(StaffProfile))}

    workers = 8
    barrier = threading.Barrier(workers)

    def attempt(_):
        with TestClient(app) as isolated:
            barrier.wait(timeout=30)  # release every request together to maximise the race window
            return accept(isolated, owner, receipt['token']).status_code

    with ThreadPoolExecutor(max_workers=workers) as pool:
        statuses = sorted(pool.map(attempt, range(workers)))

    assert statuses == [200] + [400] * (workers - 1)
    row = row_of(db, receipt)
    db.refresh(row)
    assert row.used_at is not None
    db.expire_all()
    changed = {profile.id for profile in db.scalars(select(StaffProfile)) if states_before.get(profile.id) != profile.state}
    assert changed == {row.staff_profile_id}
    assert db.get(StaffProfile, row.staff_profile_id).state == 'active'
    accepted = db.scalar(select(func.count()).select_from(AuditEvent).where(
        AuditEvent.action == 'staff.invitation_accepted', AuditEvent.target_id == str(row.id)))
    assert accepted == 1
    assert db.scalar(select(func.count()).select_from(RoleAssignment)) == before


def test_a_consumed_invitation_can_no_longer_be_renewed_or_revoked(client, db):
    admin = login(client, ADMIN)
    receipt = issue(client, db, admin).json()
    assert accept(client, login(client, SEL_IA), receipt['token']).status_code == 200
    base = f"/api/v1/staff/invitations/{receipt['invitation']['id']}"
    for operation, body in (('renew', {}), ('revoke', None)):
        response = client.post(f'{base}/{operation}', headers=admin, json=body) if body is not None \
            else client.post(f'{base}/{operation}', headers=admin)
        assert response.status_code == 409 and response.json()['code'] == 'invitation_consumed'
    row = row_of(db, receipt)
    db.refresh(row)
    assert row.revoked_at is None and db.get(StaffProfile, row.staff_profile_id).state == 'active'


def test_revocation_is_idempotent_and_audited_once(client, db):
    admin = login(client, ADMIN)
    receipt = issue(client, db, admin).json()
    path = f"/api/v1/staff/invitations/{receipt['invitation']['id']}/revoke"
    assert client.post(path, headers=admin).status_code == 200
    row = row_of(db, receipt)
    db.refresh(row)
    stamp = row.revoked_at
    assert stamp is not None
    assert client.post(path, headers=admin).status_code == 200
    audited = db.scalar(select(func.count()).select_from(AuditEvent).where(
        AuditEvent.action == 'staff.invitation_revoked', AuditEvent.target_id == str(row.id)))
    assert audited == 1
    db.refresh(row)
    assert row.revoked_at == stamp


@pytest.mark.parametrize('hours, expected', [(0, 422), (169, 422), (-1, 422), (1, 201), (168, 201)])
def test_validity_window_is_bounded_by_the_api(client, db, hours, expected):
    admin = login(client, ADMIN)
    user_id = db.scalar(select(User.id).where(User.email == SEL_IA))
    response = client.post('/api/v1/staff/invitations', headers=admin, json={'user_id': str(user_id), 'expires_hours': hours})
    assert response.status_code == expected
    if expected == 201:
        row = row_of(db, response.json())
        assert row.expires_at - row.created_at == timedelta(hours=hours)


def test_token_and_digest_are_absent_from_responses_and_audit(client, db):
    admin = login(client, ADMIN)
    receipt = issue(client, db, admin).json()
    token = receipt['token']
    row = row_of(db, receipt)

    assert 'token' not in receipt['invitation'] and 'token_hash' not in receipt['invitation']

    revoked = client.post(f"/api/v1/staff/invitations/{receipt['invitation']['id']}/revoke", headers=admin)
    if token in revoked.text or row.token_hash in revoked.text:
        raise AssertionError('Revocation response exposed invitation material')
    second = issue(client, db, admin).json()
    accepted = accept(client, login(client, SEL_IA), second['token'])
    assert accepted.status_code == 200
    if second['token'] in accepted.text or token_hash(second['token']) in accepted.text:
        raise AssertionError('Acceptance response exposed invitation material')

    audit_dump = json.dumps([[event.action, event.target_id, event.meta] for event in db.scalars(select(AuditEvent))],
                            default=str)
    for issued_token in (token, second['token']):
        if issued_token in audit_dump or token_hash(issued_token) in audit_dump:
            raise AssertionError('Audit metadata exposed invitation material')
