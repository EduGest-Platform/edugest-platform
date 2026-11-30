"""KAN-164: resignation or withdrawal of an admission, the period to fill a released place and changes of places

Revision ID: 0026_admission_withdrawal
Revises: 0025_merge_staff_history_head
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0026_admission_withdrawal"
down_revision: str = "0025_merge_staff_history_head"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

DEFAULT_REUSE_MONTHS = 3


def upgrade() -> None:
    """Existing calls get the default period. Nothing is backfilled: no departure is invented for old enrollments."""
    op.add_column("call", sa.Column("seat_reuse_months", sa.Integer(), server_default=sa.text(str(DEFAULT_REUSE_MONTHS)), nullable=False))
    op.create_check_constraint("ck_call_seat_reuse_months", "call", "seat_reuse_months BETWEEN 0 AND 24")
    op.add_column("call", sa.Column("released_places_open", sa.Integer(), server_default=sa.text("0"), nullable=False))
    op.create_check_constraint("ck_call_released_places_open", "call", "released_places_open >= 0")
    op.create_table(
        "call_places_change",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("call_id", sa.String(length=30), nullable=False),
        sa.Column("plazas_before", sa.Integer(), nullable=False),
        sa.Column("plazas_after", sa.Integer(), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=False),
        sa.Column("actor_user_id", sa.Uuid(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("plazas_before >= 0 AND plazas_after >= 0", name="ck_call_places_change_values"),
        sa.CheckConstraint("length(btrim(reason)) > 0", name="ck_call_places_change_reason"),
        sa.ForeignKeyConstraint(["call_id"], ["call.id"]),
        sa.ForeignKeyConstraint(["actor_user_id"], ["app_user.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_call_places_change_call_id"), "call_places_change", ["call_id"])
    op.create_table(
        "admission_withdrawal",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("enrollment_id", sa.Uuid(), nullable=False),
        sa.Column("cohort_id", sa.String(length=20), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=False),
        sa.Column("actor_user_id", sa.Uuid(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("kind IN ('renuncia', 'baja')", name="ck_admission_withdrawal_kind"),
        sa.CheckConstraint("length(btrim(reason)) > 0", name="ck_admission_withdrawal_reason"),
        sa.ForeignKeyConstraint(["application_id"], ["application.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["enrollment_id"], ["enrollment.id"]),
        sa.ForeignKeyConstraint(["cohort_id"], ["cohort.id"]),
        sa.ForeignKeyConstraint(["actor_user_id"], ["app_user.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("application_id", name="uq_admission_withdrawal_application"),
    )


def downgrade() -> None:
    """Refuses to run while it would lose data: departures and their reasons, changes of places, or periods changed by
    a person. The count of released places only exists after a departure, so the first check covers it."""
    # Blocks writers before counting, so nothing can be committed between the check and the drop.
    op.execute("LOCK TABLE call, call_places_change, admission_withdrawal IN ACCESS EXCLUSIVE MODE")
    departures = op.get_bind().scalar(sa.text("SELECT count(*) FROM admission_withdrawal"))
    places_changes = op.get_bind().scalar(sa.text("SELECT count(*) FROM call_places_change"))
    changed = op.get_bind().scalar(
        sa.text("SELECT count(*) FROM call WHERE seat_reuse_months <> :default"), {"default": DEFAULT_REUSE_MONTHS}
    )
    if departures or places_changes or changed:
        raise RuntimeError(
            f"Cannot downgrade 0026: {departures} recorded departure(s), {places_changes} change(s) of places "
            f"and {changed} call(s) with a changed reuse period would be lost."
        )
    op.drop_table("admission_withdrawal")
    op.drop_table("call_places_change")
    op.drop_constraint("ck_call_released_places_open", "call", type_="check")
    op.drop_column("call", "released_places_open")
    op.drop_constraint("ck_call_seat_reuse_months", "call", type_="check")
    op.drop_column("call", "seat_reuse_months")
