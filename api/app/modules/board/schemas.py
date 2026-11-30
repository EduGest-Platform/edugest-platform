import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Column = Literal["aspirantes", "entrevistados", "admitidos", "lista_espera", "tal_vez", "esta_vez_no", "recomendaciones"]
MarkKind = Literal["tal_vez", "recomendacion"]
Label = Literal["documentacion_pendiente", "pendiente_de_llamada", "segunda_entrevista", "revisar_requisitos"]
Opinion = Literal["sin_opinion", "a_favor", "con_dudas", "en_contra"]


class BoardMarkOut(BaseModel):
    kind: MarkKind
    detail: str | None = Field(description="Nulo para quien solo acompaña la selección (docente)")


class BoardVoteOut(BaseModel):
    actor: str | None
    decision: Literal["admitida", "lista_espera", "no_admitida"]


class BoardCardOut(BaseModel):
    application_id: uuid.UUID
    codigo: str
    name: str
    call_id: str
    call_name: str
    stage: str
    column: Column
    marks: list[BoardMarkOut]
    labels: list[Label]
    next_action_owner: str | None
    next_action_due: date | None
    votes: list[BoardVoteOut] = Field(description="Votos pendientes. Sin el motivo interno")
    quorum: int
    observations: int
    last_observation_at: datetime | None
    viewers: list[str] = Field(description="Otras personas del equipo con la tarjeta abierta ahora")
    can_edit: bool = Field(description="Puede poner marcas y etiquetas")
    can_open_dossier: bool


class BoardOut(BaseModel):
    cards: list[BoardCardOut]
    generated_at: datetime


class _Trimmed(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class MarkWrite(_Trimmed):
    detail: str = Field(min_length=1, max_length=300,
                        description="Qué falta o qué recurso se recomienda. Sin datos de salud ni situación personal")


class LabelsWrite(_Trimmed):
    labels: list[Label] = Field(max_length=4)

    @field_validator("labels")
    @classmethod
    def _unique(cls, value: list[str]) -> list[str]:
        return sorted(set(value))


class ObservationWrite(_Trimmed):
    body: str = Field(min_length=1, max_length=1000,
                      description="Observación operativa. Sin datos de salud ni situación personal")
    opinion: Opinion = "sin_opinion"


class ObservationOut(BaseModel):
    id: uuid.UUID
    author: str
    mine: bool
    body: str
    opinion: Opinion
    created_at: datetime


class ObservationList(BaseModel):
    application_id: uuid.UUID
    items: list[ObservationOut]
    votes: list[BoardVoteOut]
    quorum: int
    can_write: bool
