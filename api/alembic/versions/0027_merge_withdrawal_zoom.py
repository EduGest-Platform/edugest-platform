"""Join the admission withdrawal and Zoom migration histories."""

revision: str = "0027_merge_withdrawal_zoom"
down_revision: tuple[str, str] = ("0026_admission_withdrawal", "0026_merge_zoom_staff_history")
branch_labels: str | tuple[str, ...] | None = None
depends_on: str | tuple[str, ...] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
