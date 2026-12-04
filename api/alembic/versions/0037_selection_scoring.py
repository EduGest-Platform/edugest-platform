"""KAN-48: selection scoring. Evaluation criteria per call and one 1-5 score per evaluator and criterion

Existing calls get the default criteria, so voting asks for scores everywhere from now on.

Revision ID: 0037_selection_scoring
Revises: 0036_knowledge_document_origin
"""
import uuid
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0037_selection_scoring"
down_revision: str = "0036_knowledge_document_origin"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Same list as app.modules.selection.scoring.DEFAULT_CRITERIA, copied so this migration never changes with the code.
DEFAULT_CRITERIA = [
    ("Motivación y objetivos", "Interés real por la formación y claridad sobre lo que quiere conseguir."),
    ("Disponibilidad y compromiso", "Puede seguir el horario completo y sostener el ritmo del curso."),
    ("Base técnica y prueba", "Resultado de la prueba y conocimientos previos para seguir el curso."),
    ("Comunicación y trabajo en equipo", "Se expresa con claridad, escucha y colabora."),
    ("Encaje con la convocatoria", "Encaja con el objetivo y el perfil al que va dirigida la convocatoria."),
]


def upgrade() -> None:
    criterion = op.create_table(
        "selection_criterion",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("call_id", sa.String(length=30), sa.ForeignKey("call.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("description", sa.String(length=300), nullable=False, server_default=""),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("length(btrim(name)) > 0", name="ck_selection_criterion_name"),
    )
    op.create_index("ix_selection_criterion_call_id", "selection_criterion", ["call_id"])
    op.create_table(
        "selection_score",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("application_id", sa.Uuid(), sa.ForeignKey("application.id", ondelete="CASCADE"), nullable=False),
        sa.Column("criterion_id", sa.Uuid(), sa.ForeignKey("selection_criterion.id", ondelete="CASCADE"), nullable=False),
        sa.Column("evaluator_user_id", sa.Uuid(), sa.ForeignKey("app_user.id"), nullable=False),
        sa.Column("value", sa.Integer(), nullable=False),
        sa.Column("comment", sa.String(length=500), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("value BETWEEN 1 AND 5", name="ck_selection_score_value"),
        sa.UniqueConstraint("application_id", "criterion_id", "evaluator_user_id", name="uq_selection_score_once"),
    )
    op.create_index("ix_selection_score_application_id", "selection_score", ["application_id"])
    calls = [row[0] for row in op.get_bind().execute(sa.text("SELECT id FROM call ORDER BY id"))]
    rows = [dict(id=uuid.uuid4(), call_id=call_id, name=name, description=description, position=position, active=True)
            for call_id in calls for position, (name, description) in enumerate(DEFAULT_CRITERIA)]
    if rows:
        op.bulk_insert(criterion, rows)


def downgrade() -> None:
    # Scores are evidence of how a decision was prepared: going back would delete them.
    if op.get_bind().execute(sa.text("SELECT EXISTS (SELECT 1 FROM selection_score)")).scalar():
        raise RuntimeError("selection_score has data: export it before downgrading 0037_selection_scoring.")
    op.drop_index("ix_selection_score_application_id", table_name="selection_score")
    op.drop_table("selection_score")
    op.drop_index("ix_selection_criterion_call_id", table_name="selection_criterion")
    op.drop_table("selection_criterion")
