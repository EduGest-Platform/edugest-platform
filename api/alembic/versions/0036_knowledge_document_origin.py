"""KAN-63: origin of each assistant document, so the corpus ingest never retires documents uploaded from the web

Revision ID: 0036_knowledge_document_origin
Revises: 0035_place_acceptance
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0036_knowledge_document_origin"
down_revision: str = "0035_place_acceptance"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Every document stored so far came from the repository corpus.
    op.add_column("knowledge_document", sa.Column("origin", sa.String(length=10), nullable=False, server_default="corpus"))
    op.create_check_constraint("ck_knowledge_document_origin", "knowledge_document", "origin IN ('corpus', 'web')")


def downgrade() -> None:
    # Documents uploaded from the web have no file in the corpus: going back would leave them without an owner.
    op.execute("DELETE FROM knowledge_document WHERE origin = 'web'")
    op.drop_constraint("ck_knowledge_document_origin", "knowledge_document", type_="check")
    op.drop_column("knowledge_document", "origin")
