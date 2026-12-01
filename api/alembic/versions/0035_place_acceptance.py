"""KAN-49: the admission takes the place; the enrollment is created when the place is accepted

An admission decision no longer needs an enrollment, and a resignation can be recorded before there is one.
Each offer keeps its deadline (7 days by default, per call) and who accepted it and when. Enrollments that already
existed count as accepted: their actor and date are unknown and stay empty, never invented. An offer not accepted in
time is recorded as a departure of kind «vencida» that releases the place.

Revision ID: 0035_place_acceptance
Revises: 0034_merge_intake_demo_board
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0035_place_acceptance"
down_revision: str = "0034_merge_intake_demo_board"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


OLD_RULE = "(decision = 'admitida') = (cohort_id IS NOT NULL AND enrollment_id IS NOT NULL)"
NEW_RULE = "(decision = 'admitida') = (cohort_id IS NOT NULL) AND (enrollment_id IS NULL OR decision = 'admitida')"


OLD_KINDS = "kind IN ('renuncia', 'baja')"
NEW_KINDS = "kind IN ('renuncia', 'baja', 'vencida')"


def upgrade() -> None:
    op.add_column("call", sa.Column("acceptance_days", sa.Integer(), server_default=sa.text("7"), nullable=False))
    op.create_check_constraint("ck_call_acceptance_days", "call", "acceptance_days BETWEEN 1 AND 90")
    op.add_column("selection_decision", sa.Column("acceptance_deadline", sa.DateTime(timezone=True), nullable=True))
    op.add_column("selection_decision", sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("selection_decision", sa.Column("accepted_by_user_id", sa.Uuid(), nullable=True))
    op.create_foreign_key("selection_decision_accepted_by_user_id_fkey", "selection_decision", "app_user", ["accepted_by_user_id"], ["id"])
    op.drop_constraint("ck_admission_withdrawal_kind", "admission_withdrawal", type_="check")
    op.create_check_constraint("ck_admission_withdrawal_kind", "admission_withdrawal", NEW_KINDS)
    op.drop_constraint("ck_selection_decision_enrollment", "selection_decision", type_="check")
    op.create_check_constraint("ck_selection_decision_enrollment", "selection_decision", NEW_RULE)
    op.alter_column("admission_withdrawal", "enrollment_id", existing_type=sa.Uuid(), nullable=True)


def downgrade() -> None:
    # Like 0026: never lose a recorded fact. Going back is only possible while nothing of KAN-49 has been used.
    bind = op.get_bind()
    pending = bind.scalar(sa.text("SELECT count(*) FROM selection_decision WHERE decision = 'admitida' AND enrollment_id IS NULL"))
    accepted = bind.scalar(sa.text("SELECT count(*) FROM selection_decision WHERE accepted_at IS NOT NULL OR accepted_by_user_id IS NOT NULL"))
    departures = bind.scalar(sa.text("SELECT count(*) FROM admission_withdrawal WHERE kind = 'vencida' OR enrollment_id IS NULL"))
    changed = bind.scalar(sa.text("SELECT count(*) FROM call WHERE acceptance_days <> 7"))
    if pending or accepted or departures or changed:
        raise RuntimeError(
            f"Cannot downgrade 0035: {pending} admission(s) waiting for acceptance, {accepted} recorded acceptance(s), "
            f"{departures} departure(s) without enrollment and {changed} call(s) with a changed acceptance period would be lost."
        )
    op.drop_constraint("ck_admission_withdrawal_kind", "admission_withdrawal", type_="check")
    op.create_check_constraint("ck_admission_withdrawal_kind", "admission_withdrawal", OLD_KINDS)
    op.drop_constraint("selection_decision_accepted_by_user_id_fkey", "selection_decision", type_="foreignkey")
    op.drop_column("selection_decision", "accepted_by_user_id")
    op.drop_column("selection_decision", "accepted_at")
    op.drop_column("selection_decision", "acceptance_deadline")
    op.drop_constraint("ck_call_acceptance_days", "call", type_="check")
    op.drop_column("call", "acceptance_days")
    op.alter_column("admission_withdrawal", "enrollment_id", existing_type=sa.Uuid(), nullable=False)
    op.drop_constraint("ck_selection_decision_enrollment", "selection_decision", type_="check")
    op.create_check_constraint("ck_selection_decision_enrollment", "selection_decision", OLD_RULE)
