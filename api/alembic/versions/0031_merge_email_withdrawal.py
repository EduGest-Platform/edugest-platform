"""Join email delivery and admission withdrawal histories."""

revision: str = "0031_merge_email_withdrawal"
down_revision: tuple[str, str] = ("0030_merge_email_zoom", "0027_merge_withdrawal_zoom")
branch_labels: str | tuple[str, ...] | None = None
depends_on: str | tuple[str, ...] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
