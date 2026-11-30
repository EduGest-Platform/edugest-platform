"""KAN-42: private read-only links to an application's status, for applicants without a dashboard

Revision ID: 0029_application_status_link
Revises: 0028_intake_profile_check
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0029_application_status_link"
down_revision: str = "0028_intake_profile_check"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "application_status_link",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["application_id"], ["application.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash"),
    )
    op.create_index(op.f("ix_application_status_link_application_id"), "application_status_link", ["application_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_application_status_link_application_id"), table_name="application_status_link")
    op.drop_table("application_status_link")
