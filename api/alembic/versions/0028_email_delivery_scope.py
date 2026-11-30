"""Bind queued notifications to the original enrollment and scope idempotency to a sender."""

import sqlalchemy as sa
from alembic import op

revision = "0028_email_delivery_scope"
down_revision = "0027_merge_email_staff_history"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("email_outbox", sa.Column("enrollment_id", sa.Uuid(), nullable=True))
    op.add_column("email_outbox", sa.Column("requested_available_at", sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key("fk_email_outbox_enrollment", "email_outbox", "enrollment",
                          ["enrollment_id"], ["id"], ondelete="SET NULL")
    op.drop_constraint("email_outbox_idempotency_key_key", "email_outbox", type_="unique")
    op.create_unique_constraint("uq_email_outbox_sender_key", "email_outbox", ["created_by", "idempotency_key"])


def downgrade() -> None:
    # Restore the old constraint first. PostgreSQL refuses if different senders reused a key.
    op.create_unique_constraint("email_outbox_idempotency_key_key", "email_outbox", ["idempotency_key"])
    op.drop_constraint("uq_email_outbox_sender_key", "email_outbox", type_="unique")
    op.drop_constraint("fk_email_outbox_enrollment", "email_outbox", type_="foreignkey")
    op.drop_column("email_outbox", "requested_available_at")
    op.drop_column("email_outbox", "enrollment_id")
