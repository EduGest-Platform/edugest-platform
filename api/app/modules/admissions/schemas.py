import re
import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.text import normalize_email

Stage = Literal["enviada", "requisitos_en_revision", "convocada", "evaluacion_en_curso", "pendiente_decision_humana", "admitida", "lista_espera", "no_admitida", "retirada"]


def _strip_if_str(value: object) -> object:
    """Trim text before length validation without coercing other input types."""
    return value.strip() if isinstance(value, str) else value


OriginChannel = Literal["formulario", "correo", "telefono", "derivacion", "registro_manual", "redes"]
ManualOrigin = Literal["correo", "telefono", "derivacion", "registro_manual", "redes"]


class IntakeFields(BaseModel):
    """What every intake collects, with the same validations. Only the minimum for pre-selection (data minimisation)."""

    call_id: str = Field(min_length=1, max_length=30)
    nombre: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=254)
    motivacion: str = Field(min_length=10, max_length=2000)
    disponibilidad: Literal["Mañana", "Tarde", "Flexible"]

    @field_validator("call_id")
    @classmethod
    def _nonblank_call(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Selecciona una convocatoria.")
        return value

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        return normalize_email(v)

    @field_validator("nombre", "motivacion", mode="before")
    @classmethod
    def _trim_text(cls, v: object) -> object:
        return _strip_if_str(v)


def _require_explicit_true(value: object) -> Literal[True]:
    """A confirmation must be the JSON boolean: 1 or «true» as text do not count."""
    if value is not True:
        raise ValueError("Confirma el uso de datos sintéticos.")
    return True


Gender = Literal["mujer", "hombre", "otro_no_binario", "prefiero_no_decirlo"]
ComputerAccess = Literal["propio", "prestado", "ninguno"]
Situation = Literal["desempleo_larga_duracion", "familia_monoparental", "migrante_o_refugiada", "discapacidad", "acceso_limitado_recursos", "ninguna"]
KnowledgeLevel = Literal["inicial", "intermedio", "avanzado"]
_E164 = re.compile(r"^\+[1-9]\d{6,14}$")
_COUNTRY = re.compile(r"^[A-Z]{2}$")


class IntakeProfileIn(BaseModel):
    """KAN-231 fields of the public form (validated 30/11/2026). None of them scores, ranks or excludes anyone."""

    telefono: str = Field(description="Formato internacional E.164, p. ej. +34600000000. Solo números ficticios.")
    anio_nacimiento: int = Field(ge=1930, le=2015, description="Solo el año: la edad mínima de cada convocatoria la revisa una persona")
    provincia: str = Field(min_length=2, max_length=60, description="Provincia o «Fuera de España»")
    horas_semanales: int = Field(ge=1, le=60, description="Horas por semana que la persona se compromete a dedicar")
    experiencia_programacion: str | None = Field(default=None, max_length=1500)
    acceso_ordenador: ComputerAccess | None = None
    nacionalidad: str = Field(description="País ISO 3166-1 alfa-2. Dato protegido (G3)")
    pais_nacimiento: str = Field(description="País ISO 3166-1 alfa-2. Dato protegido (G3)")
    genero: Gender = Field(description="Dato protegido (G3); incluye «prefiero_no_decirlo»")
    situacion: list[Situation] = Field(min_length=1, description="Al menos una opción; «ninguna» va sola. Dato protegido (G6)")
    acepta_terminos: Literal[True] = Field(description="Acepta los términos de uso y la política de privacidad")

    @field_validator("telefono", mode="before")
    @classmethod
    def _phone(cls, value: object) -> object:
        if isinstance(value, str):
            value = re.sub(r"[\s\-()]", "", value)
            if not _E164.match(value):
                raise ValueError("Escribe el teléfono con prefijo internacional, por ejemplo +34600000000.")
        return value

    @field_validator("nacionalidad", "pais_nacimiento", mode="before")
    @classmethod
    def _country(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip().upper()
            if not _COUNTRY.match(value):
                raise ValueError("Elige un país de la lista.")
        return value

    @field_validator("provincia", mode="before")
    @classmethod
    def _trim_province(cls, value: object) -> object:
        return _strip_if_str(value)

    @field_validator("experiencia_programacion", mode="before")
    @classmethod
    def _optional_experience(cls, value: object) -> object:
        """An empty answer is stored as «not answered», not as an empty text."""
        value = _strip_if_str(value)
        return None if value == "" else value

    @field_validator("situacion")
    @classmethod
    def _situation(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("Cada situación solo se puede marcar una vez.")
        if "ninguna" in value and len(value) > 1:
            raise ValueError("«Ninguna de las anteriores» no se puede combinar con otras opciones.")
        return value

    @field_validator("acepta_terminos", mode="before")
    @classmethod
    def _explicit_terms(cls, value: object) -> Literal[True]:
        if value is not True:
            raise ValueError("Acepta los términos y la política de privacidad para enviar la solicitud.")
        return True


class KnowledgeResult(BaseModel):
    level: KnowledgeLevel
    correct: int
    total: int


class ApplicationCreate(IntakeFields):
    """Public inscription form."""

    acepta_datos_sinteticos: Literal[True] = Field(description="Confirmación obligatoria: el entorno solo usa datos sintéticos")
    # Optional while every call form is migrated (KAN-42): the public web form always sends them.
    perfil: IntakeProfileIn | None = Field(default=None, description="Datos ampliados de KAN-231, con aceptación de términos")
    prueba_nivel: dict[str, str] | None = Field(default=None, description="Respuestas de la prueba de nivel: id de pregunta → id de opción")

    @field_validator("acepta_datos_sinteticos", mode="before")
    @classmethod
    def _explicit_synthetic_confirmation(cls, value: object) -> Literal[True]:
        return _require_explicit_true(value)


class ManualApplicationCreate(IntakeFields):
    """KAN-275: an application that reached the team outside the public form, registered by a member of staff."""

    origin_channel: ManualOrigin
    confirma_datos_sinteticos: Literal[True] = Field(
        description="Quien registra confirma que son datos sintéticos. No es el consentimiento de la persona ni vale para datos reales.",
    )

    @field_validator("confirma_datos_sinteticos", mode="before")
    @classmethod
    def _explicit_staff_confirmation(cls, value: object) -> Literal[True]:
        return _require_explicit_true(value)


class ManualIntakeCallOut(BaseModel):
    id: str
    nombre: str


class ApplicationReceipt(BaseModel):
    id: uuid.UUID
    codigo: str
    call_id: str
    stage: Stage
    created_at: datetime


class PublicApplicationReceipt(ApplicationReceipt):
    """Receipt of the public form: adds the orientative level of the course test (KAN-42). Manual intake keeps the base receipt."""

    prueba_nivel: "KnowledgeResult | None" = Field(default=None, description="Nivel orientativo de la prueba; nunca excluye")


class PersonOut(BaseModel):
    id: uuid.UUID
    display_name: str
    email: str


class ApplicationSummary(BaseModel):
    id: uuid.UUID
    codigo: str
    legacy_ref: str | None
    call_id: str
    program_id: str
    stage: Stage
    origin_channel: OriginChannel
    person: PersonOut
    created_at: datetime
    updated_at: datetime


class ApplicationList(BaseModel):
    items: list[ApplicationSummary]
    total: int


EventType = Literal["contacto", "nota", "recordatorio"]
Channel = Literal["email", "telefono", "presencial", "videollamada"]
ContactResult = Literal["respondida", "sin_respuesta"]


class NextActionCreate(BaseModel):
    """What happens next after a contact. It is a work reminder for staff: nothing is sent to anyone."""

    description: str = Field(min_length=1, max_length=200, description="Acción operativa. No incluir datos de salud, situación personal ni otros datos sensibles.")
    owner_user_id: uuid.UUID = Field(description="Personal con permiso LMS en la convocatoria (ver crm-owners).")
    due_on: date = Field(description="Plazo; no puede ser anterior a hoy (Europe/Madrid).")

    @field_validator("description", mode="before")
    @classmethod
    def _trim_description(cls, v: object) -> object:
        return _strip_if_str(v)


class NextActionOut(BaseModel):
    description: str
    owner_user_id: uuid.UUID
    owner: str
    due_on: date


class CrmOwnerOut(BaseModel):
    user_id: uuid.UUID
    display_name: str


class EventCreate(BaseModel):
    tipo: EventType
    resultado: ContactResult | None = Field(None, description="Solo para contactos: «sin_respuesta» cuenta para la revisión de silencio.")
    canal: Channel | None = None
    resumen: str = Field(min_length=1, max_length=500, description="Resumen operativo. No incluir datos de salud, situación personal ni otros datos sensibles.")

    next_action: NextActionCreate | None = Field(None, description="Solo para contactos. Opcional; si se envía, exige los tres campos.")

    @field_validator("resumen", mode="before")
    @classmethod
    def _trim_summary(cls, v: object) -> object:
        return _strip_if_str(v)


class EventOut(BaseModel):
    id: uuid.UUID
    tipo: str
    canal: str | None
    resultado: str | None
    resumen: str
    actor: str | None
    occurred_at: datetime
    next_action: NextActionOut | None


class ApplicationProfileOut(BaseModel):
    telefono: str
    anio_nacimiento: int
    provincia: str
    horas_semanales: int
    experiencia_programacion: str | None
    acceso_ordenador: ComputerAccess | None
    protegidos_visibles: bool = Field(description="Falso si tu perfil no puede ver los datos protegidos (G3/G6): llegan vacíos")
    nacionalidad: str | None
    pais_nacimiento: str | None
    genero: Gender | None
    situacion: list[Situation] | None
    terminos_aceptados_at: datetime


class ApplicationDetail(ApplicationSummary):
    registered_by: str | None = Field(description="Cuenta que envió o registró la candidatura. Vacío si llegó por el formulario sin sesión.")
    motivacion: str
    disponibilidad: str
    perfil: ApplicationProfileOut | None = Field(default=None, description="Datos ampliados (KAN-231). Vacío en solicitudes anteriores al formulario ampliado.")
    prueba_nivel: KnowledgeResult | None = Field(default=None, description="Nivel orientativo de la prueba del curso; apoyo a la valoración humana, nunca excluye")
    plaza: Literal["pendiente_aceptacion", "aceptada"] | None = Field(
        default=None, description="KAN-49: tras «admitida», si la persona ya aceptó la plaza (con matrícula) o falta registrarlo")
    plaza_plazo: datetime | None = Field(default=None, description="KAN-49: fecha límite para aceptar la plaza, si está pendiente")
    matricula: "EnrollmentSummary | None" = Field(default=None, description="KAN-49: matrícula creada al aceptar la plaza, con su documentación")
    events: list[EventOut]
    next_action: NextActionOut | None = Field(description="Próxima acción vigente: la del contacto más reciente que registró una.")


IdentityDecision = Literal["misma_persona", "persona_distinta"]
IdentityReviewStatus = Literal["sin_coincidencias", "pendiente", "misma_persona", "persona_distinta"]
IdentityReviewBlocker = Literal["fuera_de_ambito", "revision_anterior_pendiente"]


class IdentityMatchApplication(BaseModel):
    application_id: uuid.UUID
    codigo: str
    call_id: str
    stage: Stage


class IdentityMatch(BaseModel):
    """An earlier record with the same email, shown only to staff in scope for all its calls."""

    person_id: uuid.UUID
    display_name: str
    applications: list[IdentityMatchApplication]


class IdentityReviewOut(BaseModel):
    """Possible duplicate of an application (KAN-274)."""

    status: IdentityReviewStatus
    submitted_name: str | None = Field(None, description="Nombre escrito en esta inscripción.")
    matches: list[IdentityMatch] = Field(default_factory=list)
    has_hidden_matches: bool = False
    blocker: IdentityReviewBlocker | None = Field(None, description="Si tiene valor, esta persona usuaria no puede resolver el aviso todavía.")
    decided_by: str | None = None
    decided_at: datetime | None = None
    reason: str | None = None


class IdentityDecisionCreate(BaseModel):
    decision: IdentityDecision
    linked_person_id: uuid.UUID | None = Field(None, description="Registro con el que se une. Solo con «misma_persona».")
    reason: str = Field(min_length=1, max_length=500, description="Motivo operativo. No incluir datos de salud, situación personal ni otros datos sensibles.")

    @field_validator("reason", mode="before")
    @classmethod
    def _trim_reason(cls, v: object) -> object:
        return _strip_if_str(v)

    @model_validator(mode="after")
    def _link_only_for_same_person(self) -> "IdentityDecisionCreate":
        if (self.linked_person_id is not None) != (self.decision == "misma_persona"):
            raise ValueError("Indica el registro solo cuando sea la misma persona.")
        return self


class ApplicationSelfView(BaseModel):
    """What an aspirant sees about their own application: no internal notes or LMS history."""

    id: uuid.UUID
    codigo: str
    call_id: str
    call_nombre: str
    stage: Stage
    created_at: datetime
    updated_at: datetime


class RecruitmentInboxItem(BaseModel):
    application_id: uuid.UUID
    code: str
    call_id: str
    action: NextActionOut


class RecruitmentInbox(BaseModel):
    items: list[RecruitmentInboxItem]
    total: int


class KnowledgeOption(BaseModel):
    id: str
    texto: str


class KnowledgeQuestion(BaseModel):
    id: str
    texto: str
    opciones: list[KnowledgeOption]


class KnowledgeCheckOut(BaseModel):
    """The questions of the chosen course, without the correct answers."""

    bank_id: str
    titulo: str
    ejemplo: bool = Field(description="Verdadero mientras las preguntas sean el ejemplo inicial, pendiente del equipo docente")
    preguntas: list[KnowledgeQuestion]


class StatusLinkRequest(BaseModel):
    """Code of the application and the email it was sent with (KAN-42)."""

    codigo: str = Field(min_length=3, max_length=20)
    email: str = Field(max_length=254)

    @field_validator("codigo", mode="before")
    @classmethod
    def _code(cls, value: object) -> object:
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("email")
    @classmethod
    def _email(cls, value: str) -> str:
        return normalize_email(value)


class StatusLinkRequested(BaseModel):
    mensaje: str = Field(description="Siempre el mismo texto, exista o no la solicitud")
    clave_demo: str | None = Field(default=None, description="Solo en el entorno local de demostración, mientras no haya envío de correo")


class StatusLinkView(BaseModel):
    clave: str = Field(min_length=20, max_length=100)


StepState = Literal["hecho", "ahora", "pendiente"]


class StatusStep(BaseModel):
    id: Literal["enviada", "requisitos", "jornada", "valoracion", "decision"]
    titulo: str
    estado: StepState


class ApplicationStatusOut(BaseModel):
    """Read-only status of one application for the applicant: no internal notes, scores, LMS history or staff names."""

    codigo: str
    curso: str
    enviada_at: datetime
    actualizada_at: datetime
    etapa: Stage
    pasos: list[StatusStep]
    mensaje: str
    apoyo: str | None = Field(description="Recomendación genérica de apoyo, solo en la no admisión")
    prueba_nivel: KnowledgeResult | None


class EnrollmentSummary(BaseModel):
    """KAN-49: the enrollment behind an accepted place. «Formalizada» = place accepted AND documentation accredited."""

    enrollment_id: uuid.UUID
    estado: str
    documentacion: Literal["pending", "accredited"]
    documentacion_version: int
    formalizada: bool


PublicApplicationReceipt.model_rebuild()
ApplicationDetail.model_rebuild()
