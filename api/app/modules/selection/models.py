import uuid
from datetime import datetime

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, utcnow
from app.modules.admissions.models import STAGES

# Human decisions that close selection. The platform never takes them by itself (PO 19/11/2026, KAN-48).
SELECTION_DECISIONS = ("admitida", "lista_espera", "no_admitida")


class SelectionDecision(Base):
    """Record of who decided the admission of an application and why. Only `enrollment_id` changes afterwards: it is set
    when the admitted person accepts the place (KAN-49)."""

    __tablename__ = "selection_decision"
    __table_args__ = (
        CheckConstraint(f"decision IN {SELECTION_DECISIONS}", name="ck_selection_decision_decision"),
        CheckConstraint(f"from_stage IN {STAGES} AND to_stage IN {STAGES}", name="ck_selection_decision_stages"),
        CheckConstraint("length(btrim(reason)) > 0", name="ck_selection_decision_reason"),
        # Only an admission has a cohort. Its enrollment is added later, when the place is accepted (KAN-49).
        CheckConstraint(
            "(decision = 'admitida') = (cohort_id IS NOT NULL) AND (enrollment_id IS NULL OR decision = 'admitida')",
            name="ck_selection_decision_enrollment",
        ),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), index=True)
    decision: Mapped[str] = mapped_column(String(20))
    from_stage: Mapped[str] = mapped_column(String(40))
    to_stage: Mapped[str] = mapped_column(String(40))
    reason: Mapped[str] = mapped_column(String(500))
    actor_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    cohort_id: Mapped[str | None] = mapped_column(ForeignKey("cohort.id"))
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("enrollment.id"))
    # KAN-49: the place offer. Unknown (empty) actor and date for enrollments created before acceptance existed.
    acceptance_deadline: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    accepted_by_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))


# «vencida»: the admitted person did not accept the place before the deadline (KAN-49).
WITHDRAWAL_KINDS = ("renuncia", "baja", "vencida")


class AdmissionWithdrawal(Base):
    """KAN-164: the resignation or withdrawal that released the place of an admission. At most one per application.

    The admission decision and the enrollment are never deleted. Each row is also the vacancy notice of the team.
    """

    __tablename__ = "admission_withdrawal"
    __table_args__ = (
        UniqueConstraint("application_id", name="uq_admission_withdrawal_application"),
        CheckConstraint(f"kind IN {WITHDRAWAL_KINDS}", name="ck_admission_withdrawal_kind"),
        CheckConstraint("length(btrim(reason)) > 0", name="ck_admission_withdrawal_reason"),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"))
    # Empty for a resignation before the place was accepted (KAN-49): there is no enrollment yet.
    enrollment_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("enrollment.id"))
    cohort_id: Mapped[str] = mapped_column(ForeignKey("cohort.id"))
    kind: Mapped[str] = mapped_column(String(10))
    reason: Mapped[str] = mapped_column(String(500))
    actor_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CallPlacesChange(Base):
    """KAN-164: append-only history of who changed the number of places of a call, when and why."""

    __tablename__ = "call_places_change"
    __table_args__ = (
        CheckConstraint("plazas_before >= 0 AND plazas_after >= 0", name="ck_call_places_change_values"),
        CheckConstraint("length(btrim(reason)) > 0", name="ck_call_places_change_reason"),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    call_id: Mapped[str] = mapped_column(ForeignKey("call.id"), index=True)
    plazas_before: Mapped[int] = mapped_column(Integer)
    plazas_after: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(500))
    actor_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SelectionApproval(Base):
    """One person's vote on how selection should end. When `call.selection_quorum` different people agree on the same
    decision (and cohort), the SelectionDecision is applied and the votes point to it. Pending votes have no decision_id."""

    __tablename__ = "selection_approval"
    __table_args__ = (
        CheckConstraint(f"decision IN {SELECTION_DECISIONS}", name="ck_selection_approval_decision"),
        CheckConstraint("length(btrim(reason)) > 0", name="ck_selection_approval_reason"),
        CheckConstraint("(decision = 'admitida') = (cohort_id IS NOT NULL)", name="ck_selection_approval_cohort"),
        # One pending vote per person and application: a person cannot reach the quorum alone.
        Index("uq_selection_approval_pending_actor", "application_id", "actor_user_id", unique=True, postgresql_where=text("decision_id IS NULL")),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), index=True)
    decision: Mapped[str] = mapped_column(String(20))
    cohort_id: Mapped[str | None] = mapped_column(ForeignKey("cohort.id"))
    reason: Mapped[str] = mapped_column(String(500))
    actor_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    decision_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("selection_decision.id"))
    authority: Mapped[list | None] = mapped_column(JSON)


class SelectionAppointment(Base):
    """Internal selection record with an optional link to the previous appointment."""

    __tablename__ = "selection_appointment"
    __table_args__ = (
        CheckConstraint("kind IN ('group_day', 'individual_interview')", name="ck_selection_appointment_kind"),
        CheckConstraint("state IN ('scheduled', 'attended', 'no_show', 'rescheduled')", name="ck_selection_appointment_state"),
        CheckConstraint(
            "num_nonnulls(recorded_at, recorded_by) = CASE WHEN state IN ('attended', 'no_show') THEN 2 ELSE 0 END",
            name="ck_selection_appointment_recorded",
        ),
        CheckConstraint(
            "state = 'attended' OR (conclusions IS NULL AND assessment IS NULL)",
            name="ck_selection_appointment_notes",
        ),
        Index(
            "uq_selection_appointment_scheduled_kind", "application_id", "kind", unique=True,
            postgresql_where=text("state = 'scheduled'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), index=True)
    previous_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("selection_appointment.id"), unique=True)
    kind: Mapped[str] = mapped_column(String(24))
    state: Mapped[str] = mapped_column(String(12), default="scheduled")
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    location: Mapped[str | None] = mapped_column(String(250))
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    recorded_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    recorded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    conclusions: Mapped[str | None] = mapped_column(String(1000))
    assessment: Mapped[str | None] = mapped_column(String(500))


# KAN-48 scoring: each evaluator rates every criterion of the call from 1 to 5 before voting. The scores organise the
# discussion; they never decide. The decision is still the human vote with its quorum.
SCORE_MIN, SCORE_MAX = 1, 5


class SelectionCriterion(Base):
    """One evaluation criterion of a call. Retired instead of deleted once it has scores, so old scores keep their meaning."""

    __tablename__ = "selection_criterion"
    __table_args__ = (
        CheckConstraint("length(btrim(name)) > 0", name="ck_selection_criterion_name"),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    call_id: Mapped[str] = mapped_column(ForeignKey("call.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(String(300), default="")
    position: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SelectionScore(Base):
    """One evaluator's score on one criterion for one application. The evaluator can correct it while selection is open."""

    __tablename__ = "selection_score"
    __table_args__ = (
        CheckConstraint(f"value BETWEEN {SCORE_MIN} AND {SCORE_MAX}", name="ck_selection_score_value"),
        UniqueConstraint("application_id", "criterion_id", "evaluator_user_id", name="uq_selection_score_once"),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), index=True)
    criterion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("selection_criterion.id", ondelete="CASCADE"))
    evaluator_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("app_user.id"))
    value: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str | None] = mapped_column(String(500))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
