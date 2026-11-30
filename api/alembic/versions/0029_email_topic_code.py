"""Record the configured topic code on a queued academic notice."""
import sqlalchemy as sa
from alembic import op

revision = "0029_email_topic_code"
down_revision = "0028_email_delivery_scope"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("email_outbox", sa.Column("topic_code", sa.String(40), nullable=True))


def downgrade() -> None:
    op.drop_column("email_outbox", "topic_code")
