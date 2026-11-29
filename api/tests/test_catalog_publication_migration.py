"""KAN-226: migration 0018 keeps already public calls visible and makes later calls drafts."""

import os

from alembic import command
from alembic.config import Config
from sqlalchemy import text

from app.core.db import SessionLocal, engine
from app.seed import reset
from tests.conftest import API_DIR

INSERT_PROGRAM = text("INSERT INTO program (id, nombre, descripcion) VALUES ('P-MIG', 'Synthetic programme', '')")
INSERT_CALL = text(
    "INSERT INTO call (id, program_id, nombre, codigo_prefix, opens_on, closes_on, plazas, estado, next_seq) "
    "VALUES (:id, 'P-MIG', 'Synthetic call', :prefix, '2027-01-01', '2027-02-01', 10, :state, 1)"
)
PUBLICATION = text("SELECT publication_state, publication_version FROM call WHERE id = :id")
PUBLICATION_COLUMNS = text(
    "SELECT count(*) FROM information_schema.columns "
    "WHERE table_name = 'call' AND column_name IN ('publication_state', 'publication_version')"
)


def alembic_config() -> Config:
    config = Config(os.path.join(API_DIR, "alembic.ini"))
    config.set_main_option("script_location", os.path.join(API_DIR, "alembic"))
    return config


def run(statement, **values):
    with engine.begin() as connection:
        result = connection.execute(statement, values)
        return result.all() if result.returns_rows else None


def empty_tables():
    with SessionLocal() as session:
        reset(session)


def test_upgrade_publishes_existing_calls_and_drafts_later_ones():
    config = alembic_config()
    empty_tables()  # later migrations may refuse to downgrade over data
    try:
        command.downgrade(config, "0017")
        assert run(PUBLICATION_COLUMNS) == [(0,)]
        run(INSERT_PROGRAM)
        run(INSERT_CALL, id="MIG-OPEN", prefix="MIGA", state="abierta")
        run(INSERT_CALL, id="MIG-CLOSED", prefix="MIGB", state="cerrada")

        command.upgrade(config, "0018")
        run(INSERT_CALL, id="MIG-LATER", prefix="MIGC", state="abierta")
        assert run(PUBLICATION, id="MIG-OPEN") == [("published", 1)]
        assert run(PUBLICATION, id="MIG-CLOSED") == [("published", 1)]
        assert run(PUBLICATION, id="MIG-LATER") == [("draft", 1)]

        command.downgrade(config, "0017")
        assert run(PUBLICATION_COLUMNS) == [(0,)]
    finally:
        run(text("DELETE FROM call WHERE program_id = 'P-MIG'"))
        run(text("DELETE FROM program WHERE id = 'P-MIG'"))
        command.upgrade(config, "head")
