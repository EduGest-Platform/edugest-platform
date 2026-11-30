"""KAN-164: migration 0026 keeps departures and changed periods safe from a downgrade."""

import os

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import inspect, text

from app.modules.catalog.models import Call
from app.modules.selection.models import AdmissionWithdrawal, CallPlacesChange
from tests.conftest import ADMIN, API_DIR, login
from tests.test_admission_withdrawal import admitted_application, count, withdraw
from tests.test_selection_decisions import IA_CALL, _single_signature_calls  # noqa: F401

DEV_ZOOM_HEAD = "0026_merge_zoom_staff_history"
WITHDRAWAL_ROLLBACK_TARGET = "0026_admission_withdrawal@0025_merge_staff_history_head"


def alembic_config() -> Config:
    config = Config(os.path.join(API_DIR, "alembic.ini"))
    config.set_main_option("script_location", os.path.join(API_DIR, "alembic"))
    return config


def assert_downgrade_refused(db, message: str) -> None:
    """If the guard ever regresses, head is restored so later tests report their own result."""
    # Compared with what was there before, so later migrations on top of the withdrawal one do not break this test.
    before = db.scalar(text("SELECT version_num FROM alembic_version"))
    db.commit()
    try:
        with pytest.raises(RuntimeError, match=message):
            command.downgrade(alembic_config(), WITHDRAWAL_ROLLBACK_TARGET)
        assert db.scalar(text("SELECT version_num FROM alembic_version")) == before
        db.commit()
    finally:
        command.upgrade(alembic_config(), "head")


def test_downgrade_refuses_to_lose_a_recorded_departure(client, db):
    application = admitted_application(client, db)
    assert withdraw(client, login(client, ADMIN), application.id).status_code == 201
    db.commit()  # release this session's locks before the migration needs the tables
    assert_downgrade_refused(db, "1 recorded departure")
    assert count(db, AdmissionWithdrawal) == 1


def test_downgrade_refuses_to_lose_a_changed_reuse_period(db):
    db.get(Call, IA_CALL).seat_reuse_months = 6
    db.commit()
    assert_downgrade_refused(db, "1 call\\(s\\) with")
    db.expire_all()
    assert db.get(Call, IA_CALL).seat_reuse_months == 6


def test_downgrade_refuses_to_lose_the_history_of_places(client, db):
    admin = login(client, ADMIN)
    plazas = db.get(Call, IA_CALL).plazas
    body = {"plazas": plazas + 1, "expected_version": 0, "reason": "Motivo sintético"}
    assert client.put(f"/api/v1/calls/{IA_CALL}/places", json=body, headers=admin).status_code == 200
    db.commit()
    assert_downgrade_refused(db, r"1 change\(s\) of places")
    assert count(db, CallPlacesChange) == 1


def test_downgrade_and_upgrade_work_without_data_to_lose(db):
    db.commit()
    try:
        command.downgrade(alembic_config(), WITHDRAWAL_ROLLBACK_TARGET)
        # Other branches may keep their own head; what matters is that the Zoom history stays applied.
        assert DEV_ZOOM_HEAD in set(db.scalars(text("SELECT version_num FROM alembic_version")))
        tables = set(inspect(db.connection()).get_table_names())
        assert "admission_withdrawal" not in tables
        assert {"zoom_meeting", "zoom_provisioning_intent", "zoom_notes_version"} <= tables
    finally:
        db.rollback()
        command.upgrade(alembic_config(), "head")
    db.expire_all()
    assert db.get(Call, IA_CALL).seat_reuse_months == 3
