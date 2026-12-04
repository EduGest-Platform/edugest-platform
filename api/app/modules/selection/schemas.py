import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.modules.admissions.schemas import Stage
from app.modules.selection.withdrawal_schemas import VacancyNotice

Decision = Literal["admitida", "lista_espera", "no_admitida"]


class SelectionDecisionWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Decision
    reason: str = Field(min_length=1, max_length=500, description="Motivo operativo. No incluir datos de salud ni situación personal.")
    cohort_id: str | None = Field(
        default=None, max_length=20,
        description="Cohorte en la que se matricula. Obligatoria al admitir y no permitida en las demás decisiones.",
    )

    @field_validator("reason", mode="before")
    @classmethod
    def _trim_reason(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def _cohort_only_when_admitting(self) -> "SelectionDecisionWrite":
        if self.decision == "admitida" and not self.cohort_id:
            raise ValueError("Para admitir hay que indicar la cohorte en la que se matricula")
        if self.decision != "admitida" and self.cohort_id:
            raise ValueError("Solo la admisión indica cohorte: no se matricula a nadie con esta decisión")
        return self


class SignatureAuthorityOut(BaseModel):
    role: str
    scope_type: str
    scope_id: str | None
    permission: Literal['selection.decide']


class SelectionApprovalOut(BaseModel):
    decision: Decision
    cohort_id: str | None
    reason: str
    actor: str | None
    occurred_at: datetime
    authority: list[SignatureAuthorityOut] | None = Field(default=None, description="Autoridad registrada al firmar. Nulo para votos históricos sin evidencia; no reconstruye permisos antiguos.")


class SelectionDecisionOut(BaseModel):
    id: uuid.UUID
    application_id: uuid.UUID
    decision: Decision
    from_stage: str
    to_stage: str
    reason: str
    actor: str | None
    occurred_at: datetime
    cohort_id: str | None = Field(description="Cohorte de la matrícula creada (solo al admitir)")
    enrollment_id: uuid.UUID | None = Field(description="Matrícula creada por la decisión (solo al admitir)")
    votes: list[SelectionApprovalOut] = Field(
        default_factory=list,
        description="Votos históricos vinculados a la decisión, incluidos desacuerdos. Vacío si no constan; no reconstruye el quórum histórico.",
    )


class SelectionPendingOut(BaseModel):
    """Returned with 202 when the vote was recorded but fewer than `quorum` different people agree yet."""

    application_id: uuid.UUID
    state: Literal["pending", "disagreement"] = Field(description="pending: falta otra persona; disagreement: hay votos distintos")
    stage: str
    quorum: int = Field(description="Personas distintas que deben coincidir (configurable por convocatoria, por defecto 2)")
    votes: list[SelectionApprovalOut]


class SelectionDecisionList(BaseModel):
    application_id: uuid.UUID
    items: list[SelectionDecisionOut]
    quorum: int = Field(description="Personas distintas que deben coincidir en esta convocatoria")
    pending_votes: list[SelectionApprovalOut] = Field(description="Votos que aún no han alcanzado el quórum")
    my_vote_pending: bool = Field(description="Quien consulta ya tiene un voto pendiente en esta candidatura")


class OwnOutcomeEnrollment(BaseModel):
    enrollment_id: uuid.UUID
    cohort_id: str
    status: Literal["activa", "finalizada", "baja_voluntaria"]


class ExternalCommunication(BaseModel):
    """Fixed, generic wording for the applicant. Never built from the internal reason of a decision."""

    code: Literal["admitted", "waiting_list", "not_admitted"]
    message: str
    support_recommendation: str | None = Field(
        description="Recomendación genérica de apoyo, solo en la no admisión; nunca contiene el motivo individual."
    )


class OwnSelectionOutcome(BaseModel):
    application_id: uuid.UUID
    stage: Stage
    outcome: Decision | None = Field(description="Decisión aplicada; nulo mientras no exista. Tras una renuncia la etapa es «retirada» y se conserva la decisión «admitida».")
    decided_at: datetime | None
    enrollment: OwnOutcomeEnrollment | None = Field(description="Matrícula vinculada y verificada de la persona solicitante.")
    communication: ExternalCommunication | None = Field(
        description="Mensaje externo genérico del resultado vigente. Nulo antes de una decisión aplicada o tras una renuncia o baja."
    )


# Provisional rule until the foundation confirms the priority criteria (review of PR #95, point 2).
WAITING_ORDER_BASIS = "entrada_en_lista"


class SelectionCandidate(BaseModel):
    """An application still in selection, shown next to the places of the call so the team deliberates comparatively."""

    application_id: uuid.UUID
    codigo: str
    stage: str
    stage_label: str


class WaitingListEntry(BaseModel):
    position: int = Field(ge=1, description="Lugar en la lista según el criterio provisional (orden de entrada en la lista)")
    application_id: uuid.UUID
    codigo: str
    since: datetime = Field(description="Cuándo entró en la lista de espera")
    is_next: bool = Field(description="Primera de la lista: es la que se propone si se libera una plaza. Una persona decide siempre.")


class CallCohort(BaseModel):
    id: str
    nombre: str


class SelectionOverview(BaseModel):
    call_id: str
    cohorts: list[CallCohort] = Field(description="Cohortes de la convocatoria en las que se puede matricular")
    voters: list[str] = Field(
        description="Personas del equipo que hoy pueden votar la admisión en esta convocatoria. No incluye datos de contacto")
    plazas: int
    admitted: int = Field(description="Candidaturas en etapa admitida, incluidas las que después causaron baja")
    occupied: int = Field(description="Plazas ocupadas: admitidas sin renuncia ni baja")
    free_places: int = Field(description="Plazas sin cubrir (nunca negativo)")
    seat_reuse_months: int = Field(description="Meses desde el inicio de la cohorte para ocupar una plaza liberada")
    vacancies: list[VacancyNotice] = Field(description="Avisos de plazas liberadas, uno por renuncia o baja. No promueven a nadie")
    in_selection: int
    waiting: int
    candidates: list[SelectionCandidate]
    waiting_list: list[WaitingListEntry]
    waiting_order_basis: Literal["entrada_en_lista"] = Field(
        description="Criterio con el que se ordena la lista de espera. Provisional: la fundación aún no ha confirmado los criterios de prioridad."
    )
    waiting_order_confirmed: bool = Field(description="False mientras la fundación no confirme el criterio de prioridad")


class SelectionPolicy(BaseModel):
    """Per-call selection rule. Melissa round 3 Q11: two approvals by default; administration may change it, audited."""

    model_config = ConfigDict(extra="forbid")

    selection_quorum: int = Field(ge=1, le=5, description="Personas distintas que deben coincidir en la decisión de selección (por defecto 2)")
    acceptance_days: int | None = Field(
        default=None, ge=1, le=90,
        description="KAN-49: días para aceptar la plaza tras la admisión (7 por defecto). Al cambiarlo solo afecta a ofertas nuevas; vacío lo deja igual")


class PlaceAcceptanceOut(BaseModel):
    """KAN-49: the place was accepted and the enrollment created, once. A retry returns the same values."""

    application_id: uuid.UUID
    enrollment_id: uuid.UUID
    cohort_id: str
    accepted_at: datetime | None = Field(description="Nulo si la matrícula es anterior a la aceptación de plaza: la fecha se desconoce")


class PlaceExpiryOut(BaseModel):
    """KAN-49: the deadline passed without an answer; the place was released and nobody was promoted."""

    application_id: uuid.UUID
    cohort_id: str
    expired_at: datetime
