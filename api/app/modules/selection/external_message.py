"""Fixed wording shown to an applicant about a selection outcome (KAN-175).

PO decision 2026-11-22: external communication of a non-admission is generic. The individual reason stays with
authorised staff. This module is the single source for that wording, so any future channel (the e-mail of KAN-50)
must reuse it instead of composing its own text. It takes only the outcome as input, never a decision record, so
a free-text reason cannot reach the message by construction.
"""

from app.modules.selection.schemas import ExternalCommunication

# Generic support recommendation (PO decision 2026-11-28). It promises no re-application rule: the late
# re-admission rule is still pending with the client.
NON_ADMISSION_SUPPORT = (
    "Si quieres orientación sobre otras opciones de formación o sobre tu situación, "
    "escribe al equipo de admisión de la Fundación."
)

_COMMUNICATIONS = {
    "admitida": ExternalCommunication(
        code="admitted",
        message="Tu candidatura ha sido admitida. La Fundación te dará los siguientes pasos de la matrícula.",
        support_recommendation=None,
    ),
    "lista_espera": ExternalCommunication(
        code="waiting_list",
        message="Tu candidatura está en lista de espera. Una persona del equipo decidirá si se libera una plaza; no hay adjudicación automática.",
        support_recommendation=None,
    ),
    "no_admitida": ExternalCommunication(
        code="not_admitted",
        message="Tu candidatura no continúa en esta convocatoria. La decisión la ha tomado de forma conjunta el equipo humano de selección.",
        support_recommendation=NON_ADMISSION_SUPPORT,
    ),
}


def external_communication(outcome: str | None, stage: str | None = None) -> ExternalCommunication | None:
    """The applicant-facing message for an applied outcome; nothing while no decision has been applied.

    When `stage` is given, the message is shown only while the outcome is still in force (stage equals outcome).
    After a resignation the stage is «retirada» but the applied outcome stays «admitida»: no admission message then.
    """
    if not outcome or (stage is not None and stage != outcome):
        return None
    return _COMMUNICATIONS.get(outcome)
