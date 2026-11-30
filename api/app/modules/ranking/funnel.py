"""Read-only translation of the stakeholder's learner conversion (candidato → calificado → admitido → matriculado → baja)
into what the platform stores. Nothing here moves a person between states; people and services do, with audit.

PROPOSED mapping, pending stakeholder confirmation (docs/incrementos/F6-vision-stakeholder.md).
"""

from enum import StrEnum


class LearnerStage(StrEnum):
    LEAD = "lead"
    CANDIDATO = "candidato"
    CALIFICADO = "calificado"
    ADMITIDO = "admitido"
    MATRICULADO = "matriculado"
    BAJA = "baja"
    # Real outcomes that the stakeholder's model does not name yet.
    LISTA_ESPERA = "lista_espera"
    NO_ADMITIDO = "no_admitido"


EXTENSIONS = frozenset({LearnerStage.LISTA_ESPERA, LearnerStage.NO_ADMITIDO})
PRESELECTION = {"enviada", "requisitos_en_revision"}
SELECTION = {"convocada", "evaluacion_en_curso", "pendiente_decision_humana"}


def learner_stage(
    application_stage: str | None,
    enrollment_estado: str | None = None,
    documentation_state: str | None = None,
) -> LearnerStage:
    """«confirmado» has no stored fact today (the diagram omits it, the text lists it), so it is never returned."""
    if application_stage is None:
        return LearnerStage.LEAD
    if application_stage == "retirada" or enrollment_estado == "baja_voluntaria":
        return LearnerStage.BAJA
    if enrollment_estado in {"activa", "finalizada"}:
        return LearnerStage.MATRICULADO if documentation_state == "accredited" else LearnerStage.ADMITIDO
    by_stage = {"admitida": LearnerStage.ADMITIDO, "lista_espera": LearnerStage.LISTA_ESPERA, "no_admitida": LearnerStage.NO_ADMITIDO}
    if application_stage in by_stage:
        return by_stage[application_stage]
    if application_stage in PRESELECTION:
        return LearnerStage.CANDIDATO
    if application_stage in SELECTION:
        return LearnerStage.CALIFICADO
    raise ValueError(f"Unknown application stage: {application_stage}")
