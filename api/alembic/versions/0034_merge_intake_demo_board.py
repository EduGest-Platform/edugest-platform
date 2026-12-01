"""Join applicant intake and demo board migration histories."""

revision: str = "0034_merge_intake_demo_board"
down_revision: tuple[str, str] = ("0033_application_status_link", "0032_demo_board")
branch_labels: str | tuple[str, ...] | None = None
depends_on: str | tuple[str, ...] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
