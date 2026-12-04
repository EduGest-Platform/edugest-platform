"""KAN-224: pins the minimum public course information and the draft/published states.

Definition: docs/reports/KAN-224-public-course-definition.md.
"""

import pytest
from sqlalchemy import func, select

from app.main import app
from app.modules.admissions.models import Application
from app.modules.catalog.models import Call
from tests.conftest import ADMIN, login, new_application

CALL_ID = 'CONV-IA-2027A'
PUBLIC_LIST = '/api/v1/public/courses'
PUBLICATION = f'/api/v1/calls/{CALL_ID}/publication'
MINIMUM_PUBLIC_FIELDS = {
    'id', 'program_id', 'program_name', 'name', 'opens_on', 'closes_on', 'capacity', 'admission_state'}


def set_states(db, publication_state, admission_state):
    call = db.get(Call, CALL_ID)
    call.publication_state, call.estado = publication_state, admission_state
    db.commit()


def public_ids(client):
    return {course['id'] for course in client.get(PUBLIC_LIST, params={'limit': 100}).json()['items']}


def change_publication(client, headers, state):
    version = client.get(PUBLICATION, headers=headers).json()['version']
    response = client.put(PUBLICATION, headers=headers, json={'state': state, 'expected_version': version})
    assert response.status_code == 200, response.text


def applications_of_call(db):
    db.expire_all()
    return db.scalar(select(func.count()).select_from(Application).where(Application.call_id == CALL_ID))


def test_every_minimum_public_field_is_required_in_the_contract():
    schema = app.openapi()['components']['schemas']['PublicCourseOut']
    assert set(schema['properties']) == MINIMUM_PUBLIC_FIELDS
    assert set(schema['required']) == MINIMUM_PUBLIC_FIELDS


@pytest.mark.parametrize(('publication', 'admission', 'visible', 'registration'), [
    ('draft', 'abierta', False, 404),
    ('draft', 'cerrada', False, 404),
    ('published', 'abierta', True, 201),
    ('published', 'cerrada', True, 409),
])
def test_publication_decides_visibility_and_admission_decides_registration(
        client, db, publication, admission, visible, registration):
    set_states(db, publication, admission)
    before = applications_of_call(db)

    assert (CALL_ID in public_ids(client)) is visible
    assert client.get(f'{PUBLIC_LIST}/{CALL_ID}').status_code == (200 if visible else 404)
    assert (CALL_ID in {call['id'] for call in client.get('/api/v1/calls').json()}) is visible

    response = client.post('/api/v1/applications', json=new_application(call_id=CALL_ID))
    assert response.status_code == registration, response.text
    assert applications_of_call(db) == before + (1 if registration == 201 else 0)


def test_withdrawing_and_republishing_keeps_existing_applications(client, db):
    admin = login(client, ADMIN)
    receipt = client.post('/api/v1/applications', json=new_application(call_id=CALL_ID))
    assert receipt.status_code == 201, receipt.text
    application_path = f"/api/v1/applications/{receipt.json()['id']}"
    before = applications_of_call(db)

    change_publication(client, admin, 'draft')
    assert CALL_ID not in public_ids(client)
    assert client.get(application_path, headers=admin).status_code == 200
    late = new_application(call_id=CALL_ID, email='withdrawn.offer@example.test')
    assert client.post('/api/v1/applications', json=late).status_code == 404
    assert applications_of_call(db) == before

    change_publication(client, admin, 'published')
    assert CALL_ID in public_ids(client)
    assert applications_of_call(db) == before
