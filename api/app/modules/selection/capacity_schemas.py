from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class CallPlacesWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    plazas: int = Field(ge=0, le=1000, strict=True, description="Número total de plazas de la convocatoria")
    expected_version: int = Field(ge=0, strict=True, description="Versión que veía quien hace el cambio: evita pisar el de otra persona")
    reason: str = Field(min_length=1, max_length=500, description="Motivo operativo. No incluir datos personales.")

    @field_validator("reason", mode="before")
    @classmethod
    def _trim_reason(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class CallPlacesChangeOut(BaseModel):
    plazas_before: int
    plazas_after: int
    reason: str
    actor: str | None
    occurred_at: datetime


class CallPlacesOut(BaseModel):
    call_id: str
    plazas: int
    version: int = Field(description="Número de cambios registrados; se envía como expected_version al cambiar las plazas")
    occupied: int = Field(description="Plazas ocupadas: admitidas sin renuncia ni baja")
    free_places: int = Field(description="Plazas sin cubrir (nunca negativo)")
    released_free_places: int = Field(description="De las libres, las que vienen de una renuncia o baja y tienen plazo para ocuparse")
    changes: list[CallPlacesChangeOut] = Field(description="Historial de cambios del número de plazas, del más antiguo al más reciente")
