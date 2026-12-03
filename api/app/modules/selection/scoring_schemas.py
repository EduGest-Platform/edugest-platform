import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.modules.selection.models import SCORE_MAX, SCORE_MIN


class ScaleLevel(BaseModel):
    value: int
    label: str


class CriterionOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str


class CriterionWrite(BaseModel):
    """Leave `id` out for a new criterion. A criterion left out of the list is retired."""

    id: uuid.UUID | None = None
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=300)


class CriteriaWrite(BaseModel):
    criteria: list[CriterionWrite] = Field(min_length=1, max_length=10)


class CriteriaOut(BaseModel):
    criteria: list[CriterionOut]
    scale: list[ScaleLevel]
    can_edit: bool = Field(description="Solo administración cambia los criterios de una convocatoria")


class ScoreWrite(BaseModel):
    criterion_id: uuid.UUID
    value: int = Field(ge=SCORE_MIN, le=SCORE_MAX)
    comment: str | None = Field(default=None, max_length=500)


class ScoresWrite(BaseModel):
    scores: list[ScoreWrite] = Field(min_length=1, max_length=10)


class ScoreOut(BaseModel):
    criterion_id: uuid.UUID
    value: int
    comment: str | None


class EvaluatorScores(BaseModel):
    evaluator: str
    scores: list[ScoreOut]
    updated_at: datetime


class CriterionSummary(BaseModel):
    criterion_id: uuid.UUID
    average: float | None = Field(description="Media de quienes ya puntuaron este criterio; vacía si nadie lo ha hecho")
    lowest: int | None
    highest: int | None
    count: int


class ApplicationScores(BaseModel):
    criteria: list[CriterionOut]
    scale: list[ScaleLevel]
    mine: list[ScoreOut]
    complete: bool = Field(description="Has puntuado todos los criterios: ya puedes votar y ver las puntuaciones del equipo")
    can_score: bool
    revealed: bool = Field(description="Las puntuaciones del equipo solo se muestran después de dar las tuyas")
    others: list[EvaluatorScores]
    summary: list[CriterionSummary]
    overall: float | None = Field(description="Media de las medias de cada criterio. Orienta el voto; nunca decide")
