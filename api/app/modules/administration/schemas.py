import uuid
from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.text import normalize_email

RoleName = Literal["admin", "coordinacion", "captacion", "seleccion", "docente"]
ScopeType = Literal["global", "program", "call", "cohort"]
Timezone = Literal["Europe/Madrid", "Atlantic/Canary", "Europe/Lisbon"]


class _Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class RoleGrant(_Input):
    role: RoleName
    scope_type: ScopeType
    scope_id: str | None = Field(default=None, max_length=40)

    @model_validator(mode="after")
    def _scope_id_only_when_scoped(self) -> "RoleGrant":
        if (self.scope_type == "global") != (self.scope_id is None):
            raise ValueError("El ámbito global no lleva identificador; los demás lo necesitan")
        return self


class StaffRoleOut(BaseModel):
    assignment_id: uuid.UUID
    role: RoleName
    scope_type: ScopeType
    scope_id: str | None
    scope_name: str
    can_revoke: bool


class StaffMemberOut(BaseModel):
    user_id: uuid.UUID
    display_name: str
    email: str
    is_active: bool
    is_me: bool
    can_change: bool = Field(description="Quien consulta puede dar o quitar roles y el acceso de esta cuenta")
    roles: list[StaffRoleOut]


class ScopeOption(BaseModel):
    scope_type: ScopeType
    scope_id: str | None
    name: str


class PeopleOut(BaseModel):
    can_create_people: bool
    grantable_roles: list[RoleName]
    scopes: dict[RoleName, list[ScopeOption]] = Field(description="Ámbitos válidos para cada rol que se puede dar")
    people: list[StaffMemberOut]


class PersonCreate(_Input):
    display_name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=254)
    roles: list[RoleGrant] = Field(min_length=1, max_length=10)

    @field_validator("email")
    @classmethod
    def _email(cls, value: str) -> str:
        return normalize_email(value)


class PersonCreated(BaseModel):
    user_id: uuid.UUID
    display_name: str
    email: str
    provisional_password: str = Field(
        description="Aleatoria y propia de esta cuenta. Se devuelve una sola vez; la plataforma no la envía.")


class ActiveWrite(_Input):
    is_active: bool


class ProgramCreate(_Input):
    code: str = Field(pattern=r"^[A-Z0-9]{2,8}$", description="Código corto, p. ej. WEB")
    nombre: str = Field(min_length=3, max_length=120)
    descripcion: str = Field(default="", max_length=1000)


class CallCreate(_Input):
    program_id: str = Field(max_length=20)
    code: str = Field(pattern=r"^[A-Z0-9]{3,10}$", description="Prefijo de los códigos de candidatura, p. ej. IA27B")
    nombre: str = Field(min_length=3, max_length=160)
    opens_on: date
    closes_on: date
    plazas: int = Field(ge=1, le=500)
    publish: bool = Field(default=False, description="Solo Administración. Aparece en el catálogo y admite inscripciones")

    @model_validator(mode="after")
    def _dates(self) -> "CallCreate":
        if self.closes_on < self.opens_on:
            raise ValueError("La fecha de cierre no puede ser anterior a la de apertura")
        return self


class CohortCreate(_Input):
    call_id: str = Field(max_length=30)
    nombre: str = Field(min_length=3, max_length=160)
    inicio: date
    fin: date
    timezone: Timezone = "Europe/Madrid"

    @model_validator(mode="after")
    def _dates(self) -> "CohortCreate":
        if self.fin <= self.inicio:
            raise ValueError("La cohorte tiene que terminar después de empezar")
        return self


class SetupCohortOut(BaseModel):
    id: str
    nombre: str
    inicio: date
    fin: date
    teachers: list[str]


class CallSetupOut(BaseModel):
    id: str
    program_id: str
    nombre: str
    code: str
    opens_on: date
    closes_on: date
    plazas: int
    estado: str
    published: bool
    publication_version: int = Field(description="Versión que hay que enviar para publicar sin pisar otro cambio")
    requirements: int
    selectors: int = Field(description="Personas que hoy pueden votar la admisión desde la web (pueden abrir la ficha)")
    quorum: int
    cohorts: list[SetupCohortOut]


class SetupProgramOut(BaseModel):
    id: str
    nombre: str


class SetupOut(BaseModel):
    programs: list[SetupProgramOut]
    calls: list[CallSetupOut]
    can_define_requirements: bool
    can_publish: bool = Field(description="Solo Administración publica convocatorias")


class CreatedOut(BaseModel):
    id: str
