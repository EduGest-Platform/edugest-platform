"""Join the institutional email and Zoom migration histories."""

revision: str = "0030_merge_email_zoom"
down_revision: tuple[str, str] = ("0029_email_topic_code", "0026_merge_zoom_staff_history")
branch_labels: str | tuple[str, ...] | None = None
depends_on: str | tuple[str, ...] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
