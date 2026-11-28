"""KAN-187: pins the indicator definitions on persisted records (docs/reports/KAN-187-indicator-catalogue.md)."""

import pytest
from sqlalchemy import func, select

from app.modules.audit.models import AuditEvent
from app.modules.learning.models import Enrollment
from app.seed import load_seed
from app.seed_academic import load_academic
from tests.conftest import ADMIN, COORD, login

COHORT = 'COH-IA'
PATH = f'/api/v1/cohorts/{COHORT}/progress-overview'
EMPTY_PERIOD = '?attendance_from=2025-01-01&attendance_to=2025-01-02'
DELIVERY_STATES = ('on_time', 'late', 'pending', 'overdue')
LEVELS = ('level_1', 'level_2', 'level_3', 'not_assessed')
DAY_CATEGORIES = ('attended_days', 'justified_absence_days', 'unjustified_absence_days', 'unrecorded_days')


@pytest.fixture
def academic(db):
    load_academic(db, load_seed())


def overview(client, headers, query=''):
    response = client.get(PATH + query, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def completion_audits(db):
    query = select(func.count()).select_from(AuditEvent).where(AuditEvent.action == 'learning.progress_overview_viewed')
    return db.scalar(query)


def people_per_assignment(body):
    return [sum(item['counts'][state] for state in DELIVERY_STATES) for item in body['submissions']['assignments']]


def people_per_competency(body):
    return [sum(item['counts'][level] for level in LEVELS) for item in body['competencies']['distribution']]


def recorded_and_unrecorded_days(body):
    return sum(body['attendance']['totals'][category] for category in DAY_CATEGORIES)


def test_unknown_cohort_returns_404_without_a_completion_audit(client, academic, db):
    headers = login(client, ADMIN)
    before = completion_audits(db)
    overview(client, headers)
    assert completion_audits(db) == before + 1  # positive control: the counted action is the real one
    response = client.get('/api/v1/cohorts/COH-UNKNOWN/progress-overview', headers=headers)
    assert response.status_code == 404 and response.json()['code'] == 'cohort_not_found'
    assert completion_audits(db) == before + 1


def test_attendance_period_only_filters_attendance(client, academic):
    headers = login(client, COORD)
    whole = overview(client, headers)
    empty = overview(client, headers, EMPTY_PERIOD)
    assert whole['attendance']['has_data'] is True and empty['attendance']['has_data'] is False
    assert empty['attendance']['totals']['attendance_rate'] is None
    assert sum(people_per_assignment(whole)) > 0
    assert any(item['counts'][level] for item in whole['competencies']['distribution'] for level in LEVELS[:3])
    assert empty['submissions']['assignments'] == whole['submissions']['assignments']
    assert empty['competencies']['distribution'] == whole['competencies']['distribution']


def test_voluntary_withdrawal_leaves_every_indicator_denominator(client, academic, db):
    headers = login(client, COORD)
    before = overview(client, headers)
    enrolled = before['attendance']['totals']['enrollments']
    days_per_enrollment = recorded_and_unrecorded_days(before) / enrolled
    assert days_per_enrollment > 0
    assert people_per_assignment(before) and set(people_per_assignment(before)) == {enrolled}
    assert people_per_competency(before) and set(people_per_competency(before)) == {enrolled}

    query = select(Enrollment).where(Enrollment.cohort_id == COHORT, Enrollment.estado == 'activa')
    db.scalars(query.order_by(Enrollment.id).limit(1)).one().estado = 'baja_voluntaria'
    db.commit()

    after = overview(client, headers)
    assert after['attendance']['totals']['enrollments'] == enrolled - 1
    assert recorded_and_unrecorded_days(after) == recorded_and_unrecorded_days(before) - days_per_enrollment
    assert set(people_per_assignment(after)) == {enrolled - 1}
    assert set(people_per_competency(after)) == {enrolled - 1}
