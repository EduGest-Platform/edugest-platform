"""Coordination board (PO decisions D8-D10 and 30/11/2026).

A column is derived from the real stage of the application plus, for two of them, a mark made by a person. The board
never stores its own copy of the state, so it cannot contradict the dossier.
"""

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, utcnow

# «tal_vez»: details still open (for example, missing documents). «recomendacion»: referred to another resource.
MARK_KINDS = ("tal_vez", "recomendacion")
# Closed list (D10). None of them may describe health, personal circumstances or any other sensitive data.
LABELS = ("documentacion_pendiente", "pendiente_de_llamada", "segunda_entrevista", "revisar_requisitos")
OPINIONS = ("sin_opinion", "a_favor", "con_dudas", "en_contra")


class ApplicationMark(Base):
    """At most one active mark of each kind per application. Removing it keeps who set and who removed it."""

    __tablename__ = "application_mark"
    __table_args__ = (
        CheckConstraint(f"kind IN {MARK_KINDS}", name="ck_application_mark_kind"),
        CheckConstraint("length(btrim(detail)) > 0", name="ck_application_mark_detail"),
        CheckConstraint("num_nonnulls(removed_by, removed_at) IN (0, 2)", name="ck_application_mark_removal"),
        Index("uq_active_application_mark", "application_id", "kind", unique=True,
              postgresql_where=text("removed_at IS NULL")),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))
    # What is still pending, or the resource recommended. Operational text only.
    detail: Mapped[str] = mapped_column(String(300))
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    removed_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ApplicationLabel(Base):
    __tablename__ = "application_label"
    __table_args__ = (CheckConstraint(f"label IN {LABELS}", name="ck_application_label"),)
    application_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("application.id", ondelete="CASCADE"), primary_key=True)
    label: Mapped[str] = mapped_column(String(30), primary_key=True)
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ApplicationObservation(Base):
    """What a team member saw, for example during an interview. An opinion is advice: it never counts as a vote."""

    __tablename__ = "application_observation"
    __table_args__ = (
        CheckConstraint(f"opinion IN {OPINIONS}", name="ck_application_observation_opinion"),
        CheckConstraint("length(btrim(body)) > 0", name="ck_application_observation_body"),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), index=True)
    author_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    body: Mapped[str] = mapped_column(String(1000))
    opinion: Mapped[str] = mapped_column(String(20), default="sin_opinion")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class BoardPresence(Base):
    """Who has a card open right now. A heartbeat, not a history: old rows simply stop counting."""

    __tablename__ = "board_presence"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id", ondelete="CASCADE"), primary_key=True)
    application_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("application.id", ondelete="CASCADE"), primary_key=True, index=True)
    seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
