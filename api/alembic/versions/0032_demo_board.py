"""Coordination board: marks, labels, observations and presence

Revision ID: 0032_demo_board
Revises: 0031_merge_email_withdrawal
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0032_demo_board"
down_revision: str = "0031_merge_email_withdrawal"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _application_fk(**kwargs) -> sa.Column:
    return sa.Column("application_id", sa.Uuid(), sa.ForeignKey("application.id", ondelete="CASCADE"),
                     nullable=False, **kwargs)


def _user(name: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, sa.Uuid(), sa.ForeignKey("app_user.id"), nullable=nullable)


def upgrade() -> None:
    """New tables only: no existing row changes and nothing is invented for old applications."""
    op.create_table(
        "application_mark",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _application_fk(),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("detail", sa.String(length=300), nullable=False),
        _user("created_by"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        _user("removed_by", nullable=True),
        sa.Column("removed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("kind IN ('tal_vez', 'recomendacion')", name="ck_application_mark_kind"),
        sa.CheckConstraint("length(btrim(detail)) > 0", name="ck_application_mark_detail"),
        sa.CheckConstraint("num_nonnulls(removed_by, removed_at) IN (0, 2)", name="ck_application_mark_removal"),
    )
    op.create_index(op.f("ix_application_mark_application_id"), "application_mark", ["application_id"])
    op.create_index("uq_active_application_mark", "application_mark", ["application_id", "kind"], unique=True,
                    postgresql_where=sa.text("removed_at IS NULL"))
    op.create_table(
        "application_label",
        _application_fk(primary_key=True),
        sa.Column("label", sa.String(length=30), primary_key=True),
        _user("created_by"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "label IN ('documentacion_pendiente', 'pendiente_de_llamada', 'segunda_entrevista', 'revisar_requisitos')",
            name="ck_application_label"),
    )
    op.create_table(
        "application_observation",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _application_fk(),
        _user("author_user_id"),
        sa.Column("body", sa.String(length=1000), nullable=False),
        sa.Column("opinion", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("opinion IN ('sin_opinion', 'a_favor', 'con_dudas', 'en_contra')",
                           name="ck_application_observation_opinion"),
        sa.CheckConstraint("length(btrim(body)) > 0", name="ck_application_observation_body"),
    )
    op.create_index(op.f("ix_application_observation_application_id"), "application_observation", ["application_id"])
    op.create_table(
        "board_presence",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("app_user.id", ondelete="CASCADE"), primary_key=True),
        _application_fk(primary_key=True),
        sa.Column("seen_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(op.f("ix_board_presence_application_id"), "board_presence", ["application_id"])


def downgrade() -> None:
    """Drops the board data. It does not touch applications, votes or decisions."""
    for table in ("board_presence", "application_observation", "application_label", "application_mark"):
        op.drop_table(table)
