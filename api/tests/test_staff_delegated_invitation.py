"""KAN-222 (PO decision 2026-11-28) and the KAN-225 onboarding journey.

Foundation staff (captación) may issue staff invitations once their own profile is active. Administration keeps every
privilege change. An invitation never grants a role, and a delegated issuer never touches someone else's invitation.
"""

import uuid
from datetime import timedelta

from sqlalchemy import func, select

from app.core.db import utcnow
from app.modules.audit.models import AuditEvent
from app.modules.identity.models import RoleAssignment, User
from app.modules.staff.models import Invitation, StaffProfile
from tests.conftest import ADMIN, ASPIRANTE, CAPT_DATA, CAPT_IA, COORD, DOCENTE, SEL_IA, login
from tests.test_staff_access_review import active_profile
from tests.test_staff_issuance import issue

INVITATIONS = '/api/v1/staff/invitations'
DIRECTORY = '/api/v1/staff/invitation-accounts'


def count_assignments(db):
    return db.scalar(select(func.count()).select_from(RoleAssignment))


def test_foundation_staff_cannot_invite_before_their_own_profile_is_active(client, db):
    inactive = login(client, CAPT_IA)
    response = issue(client, db, inactive)
    assert response.status_code == 403 and response.json()['code'] == 'delegated_issuer_not_active'
    assert client.get(DIRECTORY, headers=inactive).status_code == 403
    assert db.scalar(select(func.count()).select_from(Invitation)) == 0


def test_a_pending_profile_is_not_enough_to_invite(client, db):
    assert issue(client, db, login(client, ADMIN), CAPT_IA).status_code == 201  # invited, not yet accepted
    assert issue(client, db, login(client, CAPT_IA), SEL_IA).status_code == 403


def test_active_foundation_staff_issues_an_invitation_that_grants_no_role(client, db):
    foundation = active_profile(client, db, CAPT_IA)
    before = count_assignments(db)

    response = issue(client, db, foundation, SEL_IA)
    assert response.status_code == 201 and response.headers['cache-control'] == 'no-store'
    invitation_id = response.json()['invitation']['id']
    token = response.json()['token']

    accepted = client.post(f'{INVITATIONS}/accept', headers=login(client, SEL_IA), json={'token': token})
    assert accepted.status_code == 200 and accepted.json()['state'] == 'active'
    assert count_assignments(db) == before, 'Inviting and accepting never creates or changes a role assignment.'

    event = db.scalar(select(AuditEvent).where(AuditEvent.action == 'staff.invitation_issued', AuditEvent.target_id == invitation_id))
    assert event is not None and event.meta['delegated'] is True
    assert token not in str(event.meta)


def test_listing_candidates_is_available_to_delegated_issuers_and_audited(client, db):
    foundation = active_profile(client, db, CAPT_IA)
    listing = client.get(DIRECTORY, headers=foundation)
    assert listing.status_code == 200
    event = db.scalars(select(AuditEvent).where(AuditEvent.action == 'staff.invitation_directory_viewed')).all()[-1]
    assert event.meta['delegated'] is True


def test_roles_without_the_invite_permission_and_applicants_are_rejected(client, db):
    for account in (SEL_IA, COORD, DOCENTE):
        assert issue(client, db, active_profile(client, db, account), CAPT_DATA).status_code == 403, account
    assert issue(client, db, login(client, ASPIRANTE), CAPT_DATA).status_code == 403
    assert client.post(INVITATIONS, json={'user_id': str(uuid.uuid4())}).status_code == 401


def test_a_delegated_issuer_cannot_touch_an_invitation_issued_by_someone_else(client, db):
    foundation = active_profile(client, db, CAPT_IA)
    admin = login(client, ADMIN)
    admins_invitation = issue(client, db, admin, SEL_IA).json()['invitation']['id']

    for action in ('renew', 'revoke'):
        foreign = client.post(f'{INVITATIONS}/{admins_invitation}/{action}', headers=foundation, json={})
        assert foreign.status_code == 404, action
    missing = client.post(f'{INVITATIONS}/{uuid.uuid4()}/revoke', headers=foundation)
    assert foreign.json()['code'] == missing.json()['code'] == 'invitation_not_found'

    replaced = issue(client, db, foundation, SEL_IA)
    assert replaced.status_code == 409 and replaced.json()['code'] == 'invitation_pending_by_other'
    assert db.get(Invitation, uuid.UUID(admins_invitation)).revoked_at is None


def test_delegated_issuance_preserves_expired_invitation_history(client, db):
    foundation = active_profile(client, db, CAPT_IA)
    admin = login(client, ADMIN)
    admin_issue = issue(client, db, admin, SEL_IA)
    assert admin_issue.status_code == 201
    old_id = uuid.UUID(admin_issue.json()['invitation']['id'])
    expired = db.get(Invitation, old_id)
    expired.expires_at = utcnow() - timedelta(days=1)
    expired.created_at = expired.expires_at - timedelta(hours=1)
    expiry = expired.expires_at
    db.commit()

    replacement = issue(client, db, foundation, SEL_IA)
    assert replacement.status_code == 201, replacement.text
    assert replacement.json()['invitation']['id'] != str(old_id)
    db.refresh(expired)
    assert expired.expires_at == expiry
    assert expired.revoked_at is None
    assert expired.used_at is None


def test_a_delegated_issuer_manages_its_own_invitation_and_administration_may_override_it(client, db):
    foundation = active_profile(client, db, CAPT_IA)
    first = issue(client, db, foundation, SEL_IA).json()['invitation']['id']

    renewed = client.post(f'{INVITATIONS}/{first}/renew', headers=foundation, json={})
    assert renewed.status_code == 201
    assert db.get(Invitation, uuid.UUID(first)).revoked_at is not None
    second = renewed.json()['invitation']['id']

    admin = login(client, ADMIN)
    assert client.post(f'{INVITATIONS}/{second}/revoke', headers=foundation).status_code == 200
    third = client.post(f'{INVITATIONS}/{second}/renew', headers=admin, json={})
    assert third.status_code == 201, 'Administration can always manage any invitation.'
    revoked = db.get(Invitation, uuid.UUID(third.json()['invitation']['id']))
    assert client.post(f'{INVITATIONS}/{revoked.id}/revoke', headers=admin).status_code == 200


def test_foundation_staff_cannot_review_apply_or_revoke_access(client, db):
    foundation = active_profile(client, db, CAPT_IA)
    owner = active_profile(client, db, SEL_IA)
    requested = {'requested_role': 'docente', 'scope_type': 'cohort', 'scope_id': 'COH-IA'}
    request = client.post('/api/v1/staff/access-requests', headers=owner, json=requested).json()
    target = f"/api/v1/staff/access-requests/{request['id']}"
    before = count_assignments(db)
    assert client.post(f'{target}/review', headers=foundation, json={'approved': True}).status_code == 403
    assert client.post(f'{target}/apply', headers=foundation, json={**requested, 'confirm': True}).status_code == 403
    assert client.get(f'{target}/application-preview', headers=foundation).status_code == 403
    assert count_assignments(db) == before


def test_onboarding_journey_from_foundation_invitation_to_a_revoked_role(client, db):
    """Administration invites Foundation, Foundation invites a selector, the selector asks for a role, administration decides."""
    admin = login(client, ADMIN)
    foundation = active_profile(client, db, CAPT_IA)
    selector_token = issue(client, db, foundation, SEL_IA).json()['token']
    selector = login(client, SEL_IA)
    assert client.post(f'{INVITATIONS}/accept', headers=selector, json={'token': selector_token}).status_code == 200
    assert client.post(f'{INVITATIONS}/accept', headers=selector, json={'token': selector_token}).status_code == 400

    profile = db.scalar(select(StaffProfile).join(User, User.id == StaffProfile.user_id).where(User.email == SEL_IA))
    assert profile.state == 'active'
    before = count_assignments(db)

    requested = {'requested_role': 'docente', 'scope_type': 'cohort', 'scope_id': 'COH-IA'}
    request = client.post('/api/v1/staff/access-requests', headers=selector, json=requested)
    assert request.status_code == 201
    target = f"/api/v1/staff/access-requests/{request.json()['id']}"
    assert client.post(f'{target}/review', headers=admin, json={'approved': True}).json()['state'] == 'approved'
    assert count_assignments(db) == before, 'Approval alone grants nothing.'

    applied = client.post(f'{target}/apply', headers=admin, json={**requested, 'confirm': True})
    assert applied.status_code == 200 and applied.json()['assignment_active'] is True
    assert count_assignments(db) == before + 1

    revoked = client.post(f'{target}/revoke-access', headers=admin,
                          json={**requested, 'confirm': True, 'assignment_id': applied.json()['assignment_id']})
    assert revoked.status_code == 200 and revoked.json()['request_state'] == 'revoked'
    actions = set(db.scalars(select(AuditEvent.action).where(AuditEvent.action.like('staff.%'))))
    assert {'staff.invitation_issued', 'staff.invitation_accepted', 'staff.access_requested', 'staff.access_reviewed',
            'staff.access_applied', 'staff.access_revoked'} <= actions
