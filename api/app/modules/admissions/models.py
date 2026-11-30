import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, Uuid
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, utcnow

# Same vocabulary as the web prototype (Applications.tsx), plus «retirada».
STAGES = (
    "enviada",
    "requisitos_en_revision",
    "convocada",
    "evaluacion_en_curso",
    "pendiente_decision_humana",
    "admitida",
    "lista_espera",
    "no_admitida",
    "retirada",
)
# KAN-275: how an application reached the team (KAN-45 list). «formulario» is the public form; the rest are registered by staff.
PUBLIC_ORIGIN = "formulario"
MANUAL_ORIGINS = ("correo", "telefono", "derivacion", "registro_manual", "redes")
ORIGIN_CHANNELS = (PUBLIC_ORIGIN, *MANUAL_ORIGINS)
EVENT_TYPES = ("creada", "contacto", "nota", "recordatorio", "cambio_etapa")
CHANNELS = ("email", "telefono", "presencial", "videollamada")
# Outcome of a contact attempt: only «sin_respuesta» attempts count towards a silence review.
CONTACT_RESULTS = ("respondida", "sin_respuesta")
# KAN-231 intake options (validated 30/11/2026). Stable ids; the labels live in the web form.
GENDERS = ("mujer", "hombre", "otro_no_binario", "prefiero_no_decirlo")
COMPUTER_ACCESS = ("propio", "prestado", "ninguno")
SITUATIONS = ("desempleo_larga_duracion", "familia_monoparental", "migrante_o_refugiada", "discapacidad", "acceso_limitado_recursos", "ninguna")
KNOWLEDGE_LEVELS = ("inicial", "intermedio", "avanzado")


class Application(Base):
    """One application per Person and Call.

    A public application never joins an existing Person on its own (KAN-274): it gets a new record and, when the email
    is already known, an IdentityReview that a member of staff resolves.
    """

    __tablename__ = "application"
    __table_args__ = (
        UniqueConstraint("person_id", "call_id", name="uq_application_person_call"),
        CheckConstraint(f"stage IN {STAGES}", name="ck_application_stage"),
        CheckConstraint(f"origin_channel IN {ORIGIN_CHANNELS}", name="ck_application_origin_channel"),
        CheckConstraint(f"origin_channel = '{PUBLIC_ORIGIN}' OR created_by IS NOT NULL", name="ck_application_manual_author"),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    codigo: Mapped[str] = mapped_column(String(20), unique=True)
    legacy_ref: Mapped[str | None] = mapped_column(String(20), unique=True)
    person_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("person.id"), index=True)
    call_id: Mapped[str] = mapped_column(ForeignKey("call.id"), index=True)
    stage: Mapped[str] = mapped_column(String(40), default="enviada")
    motivacion: Mapped[str] = mapped_column(Text)
    disponibilidad: Mapped[str] = mapped_column(String(20))
    # Ticked by the applicant on the public form; confirmed by `created_by` on a manual registration.
    acepta_datos_sinteticos: Mapped[bool] = mapped_column(Boolean)
    origin_channel: Mapped[str] = mapped_column(String(20), default=PUBLIC_ORIGIN, server_default=PUBLIC_ORIGIN)
    # The account that sent it. Empty when the public form was sent without a session.
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ApplicationEvent(Base):
    """CRM history: contacts, notes, reminders and stage changes, with author and timestamp."""

    __tablename__ = "application_event"
    __table_args__ = (
        CheckConstraint(f"tipo IN {EVENT_TYPES}", name="ck_application_event_tipo"),
        CheckConstraint(f"canal IS NULL OR canal IN {CHANNELS}", name="ck_application_event_canal"),
        CheckConstraint(f"resultado IS NULL OR (tipo = 'contacto' AND resultado IN {CONTACT_RESULTS})", name="ck_application_event_resultado"),
        # KAN-272 (PO 26/11/2026): a next action is optional, only on contacts, and always complete.
        CheckConstraint(
            "num_nonnulls(next_action, next_action_owner_id, next_action_due_on) = 0 OR "
            "(num_nonnulls(next_action, next_action_owner_id, next_action_due_on) = 3 "
            "AND tipo = 'contacto' AND length(btrim(next_action)) > 0)",
            name="ck_application_event_next_action",
        ),
    )
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), index=True)
    tipo: Mapped[str] = mapped_column(String(20))
    canal: Mapped[str | None] = mapped_column(String(20))
    resultado: Mapped[str | None] = mapped_column(String(20))
    resumen: Mapped[str] = mapped_column(String(500))
    next_action: Mapped[str | None] = mapped_column(String(200))
    next_action_owner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    next_action_due_on: Mapped[date | None] = mapped_column(Date)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


IDENTITY_DECISIONS = ("misma_persona", "persona_distinta")


class IdentityReview(Base):
    """KAN-274: an application whose email already belongs to another record, waiting for a person to decide.

    The decision is recorded once, with its author, date and reason. Only «misma_persona» moves the application to the
    linked Person; `original_person_id` keeps the record created at intake, so what was submitted is never lost.
    """

    __tablename__ = "identity_review"
    __table_args__ = (
        CheckConstraint(f"decision IS NULL OR decision IN {IDENTITY_DECISIONS}", name="ck_identity_review_decision"),
        CheckConstraint("num_nonnulls(decision, reason, decided_by, decided_at) IN (0, 4)", name="ck_identity_review_complete"),
        CheckConstraint("(linked_person_id IS NOT NULL) = (decision IS NOT DISTINCT FROM 'misma_persona')", name="ck_identity_review_link"),
        CheckConstraint("reason IS NULL OR length(btrim(reason)) > 0", name="ck_identity_review_reason"),
        CheckConstraint("cardinality(candidate_person_ids) > 0", name="ck_identity_review_candidates"),
    )
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), primary_key=True)
    original_person_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("person.id"))
    # Fixed at intake, so which records are compared never depends on clocks.
    candidate_person_ids: Mapped[list[uuid.UUID]] = mapped_column(ARRAY(Uuid))
    decision: Mapped[str | None] = mapped_column(String(20))
    linked_person_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("person.id"))
    reason: Mapped[str | None] = mapped_column(String(500))
    decided_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("app_user.id"))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ApplicationProfile(Base):
    """KAN-231 details of a public application: one row per application.

    Kept apart from `application` so listings, exports and logs never load them. Nationality, country of birth, gender and
    situation are protected groups (KAN-107 G3/G6): they are read only in the application detail, by administration and
    selection. None of these fields is used to score, rank or exclude anyone.
    """

    __tablename__ = "application_profile"
    __table_args__ = (
        CheckConstraint("anio_nacimiento BETWEEN 1900 AND 2100", name="ck_application_profile_anio"),
        CheckConstraint("horas_semanales BETWEEN 1 AND 60", name="ck_application_profile_horas"),
        CheckConstraint(f"genero IN {GENDERS}", name="ck_application_profile_genero"),
        CheckConstraint(f"acceso_ordenador IS NULL OR acceso_ordenador IN {COMPUTER_ACCESS}", name="ck_application_profile_ordenador"),
        CheckConstraint("cardinality(situacion) >= 1", name="ck_application_profile_situacion"),
    )
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), primary_key=True)
    telefono: Mapped[str] = mapped_column(String(16))
    anio_nacimiento: Mapped[int] = mapped_column(Integer)
    provincia: Mapped[str] = mapped_column(String(60))
    horas_semanales: Mapped[int] = mapped_column(Integer)
    experiencia_programacion: Mapped[str | None] = mapped_column(Text)
    acceso_ordenador: Mapped[str | None] = mapped_column(String(20))
    nacionalidad: Mapped[str] = mapped_column(String(2))
    pais_nacimiento: Mapped[str] = mapped_column(String(2))
    genero: Mapped[str] = mapped_column(String(30))
    situacion: Mapped[list[str]] = mapped_column(ARRAY(String(40)))
    terminos_aceptados_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ApplicationKnowledgeCheck(Base):
    """Result of the short knowledge check of the chosen course: one input for the human assessment, never an exclusion."""

    __tablename__ = "application_knowledge_check"
    __table_args__ = (
        CheckConstraint(f"level IN {KNOWLEDGE_LEVELS}", name="ck_application_knowledge_level"),
        CheckConstraint("correct BETWEEN 0 AND total", name="ck_application_knowledge_correct"),
    )
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), primary_key=True)
    # Which question set was used, so a later change to the questions never rewrites an old result.
    bank_id: Mapped[str] = mapped_column(String(40))
    answers: Mapped[dict[str, str]] = mapped_column(JSONB)
    correct: Mapped[int] = mapped_column(Integer)
    total: Mapped[int] = mapped_column(Integer)
    level: Mapped[str] = mapped_column(String(20))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ApplicationStatusLink(Base):
    """Private read-only link to one application's status (KAN-42), for applicants who have no dashboard.

    Only the SHA-256 of the token is stored. A link expires after 24 hours; asking for a new one revokes the previous.
    """

    __tablename__ = "application_status_link"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("application.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
