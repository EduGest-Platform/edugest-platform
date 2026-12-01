import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

WithdrawalKind = Literal["renuncia", "baja", "vencida"]


class AdmissionWithdrawalWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=1, max_length=500, description="Motivo operativo. No incluir datos de salud ni situación personal.")

    @field_validator("reason", mode="before")
    @classmethod
    def _trim_reason(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class EnrollmentWithdrawalOut(BaseModel):
    """Answer of the enrollment route. It has no application id: teachers have no access to application dossiers."""

    id: uuid.UUID
    enrollment_id: uuid.UUID | None = Field(description="Vacío si la persona renunció antes de aceptar la plaza (KAN-49)")
    cohort_id: str
    kind: WithdrawalKind = Field(
        description="renuncia: la matrícula nunca llegó a formalizarse. baja: la documentación se acreditó alguna vez. vencida: no aceptó la plaza dentro del plazo (KAN-49)."
    )
    reason: str
    actor: str | None
    occurred_at: datetime


class AdmissionWithdrawalOut(EnrollmentWithdrawalOut):
    application_id: uuid.UUID


class VacancyNotice(BaseModel):
    """In-app notice of a released place, one per resignation or withdrawal. It never promotes anybody."""

    application_id: uuid.UUID
    codigo: str
    cohort_id: str
    kind: WithdrawalKind
    occurred_at: datetime
    reusable_until: date = Field(description="Último día para ocupar una plaza liberada incorporando a alguien a esta cohorte")


class SeatReusePolicy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    seat_reuse_months: int = Field(
        ge=0, le=24, strict=True,
        description="Meses desde el inicio de la cohorte durante los que se puede ocupar una plaza liberada (por defecto 3)",
    )
