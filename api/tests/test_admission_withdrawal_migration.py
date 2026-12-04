"""KAN-164: migration 0026 keeps departures and changed periods safe from a downgrade."""

import os

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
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


# The head moves when a later migration lands (0028 in KAN-42): read it instead of pinning a revision id.
CURRENT = ScriptDirectory.from_config(alembic_config()).get_current_head()


def assert_downgrade_refused(db, message: str) -> None:
    """If the guard ever regresses, head is restored so later tests report their own result."""
    original_heads = set(db.scalars(text("SELECT version_num FROM alembic_version")))
    db.commit()
    try:
        with pytest.raises(RuntimeError, match=message):
            command.downgrade(alembic_config(), WITHDRAWAL_ROLLBACK_TARGET)
        assert set(db.scalars(text("SELECT version_num FROM alembic_version"))) == original_heads
        db.commit()
    finally:
        command.upgrade(alembic_config(), "head")


def test_downgrade_refuses_to_lose_a_recorded_departure(client, db):
    application = admitted_application(client, db)
    assert withdraw(client, login(client, ADMIN), application.id).status_code == 201
    db.commit()  # release this session's locks before the migration needs the tables
    # The admission was accepted first (KAN-49), so 0035 already refuses before 0026 is reached: either guard keeps it.
    assert_downgrade_refused(db, "1 recorded (departure|acceptance)")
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
        heads = list(db.scalars(text("SELECT version_num FROM alembic_version")))
        scripts = ScriptDirectory.from_config(alembic_config())
        remaining_revisions = {revision.revision for revision in scripts.iterate_revisions(heads, "base")}
        # Other integrated branches may remain above Zoom after removing withdrawals.
        assert DEV_ZOOM_HEAD in remaining_revisions
        assert "0026_admission_withdrawal" not in remaining_revisions
        tables = set(inspect(db.connection()).get_table_names())
        assert "admission_withdrawal" not in tables
        assert {"zoom_meeting", "zoom_provisioning_intent", "zoom_notes_version"} <= tables
    finally:
        db.rollback()
        command.upgrade(alembic_config(), "head")
    db.expire_all()
    assert db.get(Call, IA_CALL).seat_reuse_months == 3


def test_downgrade_refuses_to_lose_a_place_waiting_for_acceptance(client, db):
    """KAN-49: an admission without enrollment cannot exist under the old rule, so going back is refused."""
    from tests.test_selection_decisions import decide, make_application, make_cohort

    make_cohort(db)
    application = make_application(db)
    assert decide(client, login(client, ADMIN), application.id).status_code == 201
    db.commit()
    assert_downgrade_refused(db, "1 admission\\(s\\) waiting for acceptance")
