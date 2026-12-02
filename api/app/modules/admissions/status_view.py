"""KAN-42: what an applicant sees about their own application, without any dashboard.

Two ways in: a private link asked for with the application code and email, or the applicant's own session. Both return
the same read-only view: the stage as five plain steps, a fixed public message and the orientative test level. Never
internal notes, scores, CRM history, staff names or other people's data.
"""

import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core import audit
from app.core.config import settings
from app.core.db import utcnow
from app.core.errors import UserFacingError
from app.core.security import new_token, token_hash
from app.modules.admissions.intake_details import knowledge_result
from app.modules.admissions.models import Application, ApplicationStatusLink
from app.modules.admissions.schemas import ApplicationStatusOut, StatusLinkRequest, StatusLinkRequested, StatusStep
from app.modules.catalog.models import Call
from app.modules.selection.acceptance import accepted_enrollment, is_formalised, place_state
from app.modules.selection.external_message import external_communication
from app.modules.identity.models import Person

LINK_HOURS = 24
SAME_ANSWER = "En la demo local, si los datos coinciden, podrás abrir el enlace de estado en esta pantalla."
DELIVERY_UNAVAILABLE = "El envío de enlaces de estado no está disponible. Inicia sesión o consulta al equipo de admisión."
INVALID_LINK = "Este enlace ha caducado o ya no es válido. Pide uno nuevo con tu código y tu correo."

STEPS = (
    ("enviada", "Solicitud enviada", ("enviada",)),
    ("requisitos", "Revisión de requisitos", ("requisitos_en_revision",)),
    ("jornada", "Jornada de selección", ("convocada",)),
    ("valoracion", "Valoración del equipo", ("evaluacion_en_curso", "pendiente_decision_humana")),
    ("decision", "Decisión del equipo", ("admitida", "lista_espera", "no_admitida", "retirada")),
)

# Non-outcome stages have their own status wording. Applied outcomes use the selection catalogue.
MESSAGES = {
    "enviada": "Hemos recibido tu solicitud. El equipo revisará tus datos y los requisitos del curso.",
    "requisitos_en_revision": "El equipo está revisando los requisitos del curso. Si necesitamos algo, te escribiremos.",
    "convocada": "Te hemos convocado a la jornada de selección. Revisa tu correo para ver la fecha.",
    "evaluacion_en_curso": "El equipo está valorando tu jornada y tu entrevista.",
    "pendiente_decision_humana": "Tu solicitud está pendiente de la decisión del equipo de selección.",
    "retirada": "Esta solicitud ya no está activa.",
}
# KAN-49: an admitted person confirms the place before the enrollment exists.
PENDING_ACCEPTANCE = ("Tu candidatura ha sido admitida. Confirma tu plaza con el equipo de admisión de la Fundación; "
                      "después te darán los siguientes pasos de la matrícula.")
PLACE_ACCEPTED = ("Plaza aceptada. Falta acreditar tu documentación: el equipo de admisión te dirá qué necesitas para "
                  "formalizar la matrícula.")
# KAN-49: formalised = place accepted AND documentation accredited.
ENROLLMENT_FORMALISED = "Tu matrícula está formalizada: plaza aceptada y documentación acreditada."

# In memory, like the login throttle: the demo runs one API process (see api/README.md for several instances).
_requests: dict[str, deque[float]] = defaultdict(deque)
_lock = threading.Lock()
WINDOW_SECONDS = 15 * 60
MAX_PER_EMAIL = 5
MAX_PER_CLIENT = 20


def _throttle(email: str, client: str | None) -> None:
    """Too many requests for one email or one client get 429, so codes cannot be guessed at speed."""
    now = time.monotonic()
    keys = [("email:" + token_hash(email), MAX_PER_EMAIL)] + ([("client:" + token_hash(client), MAX_PER_CLIENT)] if client else [])
    with _lock:
        for key, limit in keys:
            seen = _requests[key]
            while seen and now - seen[0] > WINDOW_SECONDS:
                seen.popleft()
            if len(seen) >= limit:
                raise UserFacingError(429, "status_link_throttled", "Has pedido demasiados enlaces. Espera unos minutos e inténtalo de nuevo.",
                                      headers={"Retry-After": str(int(WINDOW_SECONDS - (now - seen[0])) + 1)})
        for key, _ in keys:
            _requests[key].append(now)


def reset_throttle() -> None:
    """Test helper."""
    with _lock:
        _requests.clear()


def revoke_status_links(db: Session, application_id: uuid.UUID) -> None:
    db.execute(
        update(ApplicationStatusLink)
        .where(ApplicationStatusLink.application_id == application_id, ApplicationStatusLink.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


def request_link(db: Session, body: StatusLinkRequest, client: str | None) -> StatusLinkRequested:
    _throttle(body.email, client)
    if settings.environment != "local":
        return StatusLinkRequested(mensaje=DELIVERY_UNAVAILABLE)
    # Lock the application before reading its current identity or replacing its links.
    application = db.scalar(select(Application).where(Application.codigo == body.codigo).with_for_update())
    if application is None or db.scalar(select(Person.email).where(Person.id == application.person_id)) != body.email:
        return StatusLinkRequested(mensaje=SAME_ANSWER)
    revoke_status_links(db, application.id)
    now = utcnow()
    token, digest = new_token()
    db.add(ApplicationStatusLink(application_id=application.id, token_hash=digest, created_at=now, expires_at=now + timedelta(hours=LINK_HOURS)))
    audit.record(db, None, "application.status_link_issued", "application", str(application.id), codigo=application.codigo)
    db.commit()
    return StatusLinkRequested(mensaje=SAME_ANSWER, clave_demo=token)


def status_by_link(db: Session, token: str) -> ApplicationStatusOut:
    if settings.environment != "local":
        raise UserFacingError(410, "status_link_invalid", INVALID_LINK)
    application = db.scalar(
        select(Application).join(ApplicationStatusLink, ApplicationStatusLink.application_id == Application.id)
        .where(
            ApplicationStatusLink.token_hash == token_hash(token),
            ApplicationStatusLink.revoked_at.is_(None),
            ApplicationStatusLink.expires_at > utcnow(),
        )
    )
    if application is None:
        raise UserFacingError(410, "status_link_invalid", INVALID_LINK)
    return status_view(db, application)


def own_status(db: Session, person_id, application_id) -> ApplicationStatusOut:
    application = db.get(Application, application_id)
    if application is None or person_id is None or application.person_id != person_id:
        # Someone else's application looks like a missing one.
        raise UserFacingError(404, "application_not_found", "No encontramos esta solicitud.")
    return status_view(db, application)


def steps_for(stage: str) -> list[StatusStep]:
    current = next(i for i, (_, _, stages) in enumerate(STEPS) if stage in stages)
    decided = current == len(STEPS) - 1
    return [
        StatusStep(id=step_id, titulo=title, estado="hecho" if i < current or (decided and i == current) else "ahora" if i == current else "pendiente")
        for i, (step_id, title, _) in enumerate(STEPS)
    ]


def status_view(db: Session, application: Application) -> ApplicationStatusOut:
    call = db.get(Call, application.call_id)
    communication = external_communication(application.stage)
    place = place_state(db, application)
    if place == "pendiente_aceptacion":
        message = PENDING_ACCEPTANCE
    elif place == "aceptada":
        message = ENROLLMENT_FORMALISED if is_formalised(accepted_enrollment(db, application)) else PLACE_ACCEPTED
    else:
        message = communication.message if communication else MESSAGES[application.stage]
    return ApplicationStatusOut(
        codigo=application.codigo, curso=call.nombre, enviada_at=application.created_at, actualizada_at=application.updated_at,
        etapa=application.stage, pasos=steps_for(application.stage), mensaje=message,
        apoyo=communication.support_recommendation if communication else None,
        prueba_nivel=knowledge_result(db, application.id),
    )
