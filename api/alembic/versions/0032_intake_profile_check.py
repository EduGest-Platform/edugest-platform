"""KAN-42/KAN-231: intake details of a public application and the knowledge check of the chosen course

Revision ID: 0032_intake_profile_check
Revises: 0031_merge_email_withdrawal
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0032_intake_profile_check"
down_revision: str = "0031_merge_email_withdrawal"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

GENDERS = ("mujer", "hombre", "otro_no_binario", "prefiero_no_decirlo")
COMPUTER_ACCESS = ("propio", "prestado", "ninguno")
KNOWLEDGE_LEVELS = ("inicial", "intermedio", "avanzado")


def upgrade() -> None:
    """New tables only. Existing applications get no row: nothing is invented for them."""
    op.create_table(
        "application_profile",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("telefono", sa.String(length=16), nullable=False),
        sa.Column("anio_nacimiento", sa.Integer(), nullable=False),
        sa.Column("provincia", sa.String(length=60), nullable=False),
        sa.Column("horas_semanales", sa.Integer(), nullable=False),
        sa.Column("experiencia_programacion", sa.Text(), nullable=True),
        sa.Column("acceso_ordenador", sa.String(length=20), nullable=True),
        sa.Column("nacionalidad", sa.String(length=2), nullable=False),
        sa.Column("pais_nacimiento", sa.String(length=2), nullable=False),
        sa.Column("genero", sa.String(length=30), nullable=False),
        sa.Column("situacion", postgresql.ARRAY(sa.String(length=40)), nullable=False),
        sa.Column("terminos_aceptados_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("anio_nacimiento BETWEEN 1900 AND 2100", name="ck_application_profile_anio"),
        sa.CheckConstraint("horas_semanales BETWEEN 1 AND 60", name="ck_application_profile_horas"),
        sa.CheckConstraint(f"genero IN {GENDERS}", name="ck_application_profile_genero"),
        sa.CheckConstraint(f"acceso_ordenador IS NULL OR acceso_ordenador IN {COMPUTER_ACCESS}", name="ck_application_profile_ordenador"),
        sa.CheckConstraint("cardinality(situacion) >= 1", name="ck_application_profile_situacion"),
        sa.ForeignKeyConstraint(["application_id"], ["application.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("application_id"),
    )
    op.create_table(
        "application_knowledge_check",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("bank_id", sa.String(length=40), nullable=False),
        sa.Column("answers", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("correct", sa.Integer(), nullable=False),
        sa.Column("total", sa.Integer(), nullable=False),
        sa.Column("level", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(f"level IN {KNOWLEDGE_LEVELS}", name="ck_application_knowledge_level"),
        sa.CheckConstraint("correct BETWEEN 0 AND total", name="ck_application_knowledge_correct"),
        sa.ForeignKeyConstraint(["application_id"], ["application.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("application_id"),
    )


def downgrade() -> None:
    op.drop_table("application_knowledge_check")
    op.drop_table("application_profile")
