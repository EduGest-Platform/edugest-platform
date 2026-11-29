"""KAN-244: cross-authorization and audit boundaries of internal dossier (application) discussions."""

import pytest
from sqlalchemy import func, select

from app.modules.admissions.models import Application
from app.core.db import utcnow
from app.modules.audit.models import AuditEvent
from app.modules.identity.models import RoleAssignment, User
from tests.conftest import ADMIN, ASPIRANTE, CAPT_DATA, CAPT_IA, CODER, COORD, DOCENTE, SEL_IA, login
from tests.test_discussion_comments import comments
from tests.test_discussion_security import stored

THREADS = '/api/v1/discussion-threads'
SUBJECT = 'Synthetic dossier subject'
BODY = 'Synthetic internal note about the applicant'


def user_of(db, email):
    return db.scalar(select(User).where(User.email == email))


def applicant_owned_application(db):
    """The strongest denial case: the person the internal notes are about.

    The seeded applicant account has no server application (its dataset entry is a browser draft),
    so the account is linked to the person who owns an existing one.
    """
    query = select(Application).where(Application.call_id == 'CONV-IA-2027A')
    application = db.scalars(query.order_by(Application.codigo)).first()
    user_of(db, ASPIRANTE).person_id = application.person_id
    db.commit()
    return application


def open_thread(client, application, author):
    headers = login(client, author)
    thread = client.post(THREADS, headers=headers, json={
        'scope_type': 'application', 'application_id': str(application.id), 'subject': SUBJECT})
    assert thread.status_code == 201, thread.text
    comment = client.post(comments(thread.json()['id']), headers=headers, json={'body': BODY})
    assert comment.status_code == 201, comment.text
    return application, headers, thread.json(), comment.json()


def prepare_dossier(client, db, author):
    application = applicant_owned_application(db)
    own = client.get('/api/v1/me/applications', headers=login(client, ASPIRANTE))
    assert own.status_code == 200 and application.codigo in own.text  # positive control: it is their dossier
    return open_thread(client, application, author)


def application_in_call(db, call_id):
    """The seed only has applications in the open calls, so one synthetic record may be moved to another call."""
    application = db.scalars(select(Application).where(Application.call_id == call_id).order_by(Application.codigo)).first()
    if application is None:
        application = db.scalars(select(Application).order_by(Application.codigo.desc())).first()
        application.call_id = call_id
        db.commit()
    return application


def surfaces(application, thread, comment):
    thread_path = f"{THREADS}/{thread['id']}"
    comment_path = f"/api/v1/discussion-comments/{comment['id']}"
    new_thread = {'scope_type': 'application', 'application_id': str(application.id), 'subject': 'Synthetic denied topic'}
    return [
        ('POST', THREADS, new_thread),
        ('GET', f'{THREADS}?scope_type=application&application_id={application.id}', None),
        ('GET', thread_path, None),
        ('GET', comments(thread['id']), None),
        ('POST', comments(thread['id']), {'body': 'Synthetic denied reply', 'parent_id': comment['id']}),
        ('PATCH', comment_path, {'body': 'Synthetic denied edit', 'expected_version': 1}),
        ('DELETE', comment_path, {'expected_version': 1}),
        ('POST', thread_path + '/resolution', {'resolved': True, 'expected_version': 2}),
    ]


def discussion_audit_count(db):
    db.expire_all()
    return db.scalar(select(func.count()).select_from(AuditEvent).where(AuditEvent.action.like('discussion.%')))


def assert_every_surface_denied(client, headers, application, thread, comment):
    for method, path, body in surfaces(application, thread, comment):
        response = client.request(method, path, headers=headers, json=body)
        assert response.status_code == 403, (method, path, response.text)
        assert BODY not in response.text and SUBJECT not in response.text


@pytest.mark.parametrize('account', [ASPIRANTE, CODER, CAPT_DATA, DOCENTE, COORD])
def test_dossier_discussion_is_closed_to_the_applicant_and_to_other_scopes(client, db, account):
    application, _, thread, comment = prepare_dossier(client, db, CAPT_IA)
    outsider = login(client, account)
    before = stored(db, thread['id'], comment['id'])
    audits = discussion_audit_count(db)
    assert_every_surface_denied(client, outsider, application, thread, comment)
    assert stored(db, thread['id'], comment['id']) == before
    assert discussion_audit_count(db) == audits  # a denied attempt never records a completed action


@pytest.mark.parametrize('account', [CAPT_IA, SEL_IA, ADMIN])
def test_authorized_staff_read_the_dossier_discussion_with_one_view_audit(client, db, account):
    _, _, thread, _ = prepare_dossier(client, db, CAPT_IA)
    headers = login(client, account)
    audits = discussion_audit_count(db)
    response = client.get(comments(thread['id']), headers=headers)
    assert response.status_code == 200 and response.json()['items'][0]['body'] == BODY
    assert discussion_audit_count(db) == audits + 1
    latest = db.scalars(select(AuditEvent).order_by(AuditEvent.id.desc()).limit(1)).one()
    assert (latest.action, latest.target_type, latest.target_id) == ('discussion.comments_viewed', 'discussion_thread', thread['id'])
    assert latest.actor_user_id == user_of(db, account).id


@pytest.mark.parametrize('call_id', ['CONV-IA-2026B', 'CONV-DATA-2027A'])
def test_call_scoped_selection_cannot_reach_a_dossier_of_another_call(client, db, call_id):
    """Selection is assigned to CONV-IA-2027A only; the first case is another call of the same programme."""
    application, _, thread, comment = open_thread(client, application_in_call(db, call_id), ADMIN)
    assert application.call_id == call_id
    selector = login(client, SEL_IA)
    before = stored(db, thread['id'], comment['id'])
    audits = discussion_audit_count(db)
    assert_every_surface_denied(client, selector, application, thread, comment)
    assert stored(db, thread['id'], comment['id']) == before
    assert discussion_audit_count(db) == audits


def test_revoked_author_loses_access_to_their_own_dossier_comment(client, db):
    application, author, thread, comment = prepare_dossier(client, db, CAPT_IA)
    before = stored(db, thread['id'], comment['id'])
    assignments = db.query(RoleAssignment).filter(RoleAssignment.user_id == user_of(db, CAPT_IA).id)
    assert assignments.update({RoleAssignment.revoked_at: utcnow()}) > 0
    db.commit()
    audits = discussion_audit_count(db)
    assert_every_surface_denied(client, author, application, thread, comment)  # same session token as before
    assert stored(db, thread['id'], comment['id']) == before
    assert discussion_audit_count(db) == audits
