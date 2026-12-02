"""Programmes, calls and cohorts from the screen (audit finding UX-01): until now only the seed could create them."""

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import Principal, Scope
from app.core.db import utcnow
from app.modules.administration.access import conflict, not_found, require_manager
from app.modules.administration.schemas import (
    CallCreate,
    CallSetupOut,
    CohortCreate,
    SetupCohortOut,
    CreatedOut,
    ProgramCreate,
    SetupProgramOut,
    SetupOut,
)
from app.modules.catalog.models import Call, Cohort, Program
from app.modules.catalog.publication_policy import require_publication_admin, require_publishable
from app.modules.selection.scoring import add_default_criteria
from app.modules.catalog.publication_schemas import PublicationUpdate
from app.modules.catalog.publication_service import update_publication
from app.modules.identity.models import RoleAssignment, User
from app.modules.requirements.models import CallRequirement

COHORT_ID_LENGTH = 20


def read_setup(db: Session, actor: Principal) -> SetupOut:
    require_manager(actor)
    programs = db.scalars(select(Program).order_by(Program.nombre)).all()
    requirements = dict(db.execute(
        select(CallRequirement.call_id, func.count()).group_by(CallRequirement.call_id)).all())
    staff = _active_staff(db)
    cohorts: dict[str, list[Cohort]] = {}
    for cohort in db.scalars(select(Cohort).where(Cohort.call_id.is_not(None)).order_by(Cohort.inicio, Cohort.id)):
        cohorts.setdefault(cohort.call_id, []).append(cohort)
    calls = [_call_out(call, requirements.get(call.id, 0), staff, cohorts.get(call.id, []))
             for call in db.scalars(select(Call).order_by(Call.opens_on.desc(), Call.id))]
    return SetupOut(programs=[SetupProgramOut(id=p.id, nombre=p.nombre) for p in programs], calls=calls,
                    can_define_requirements=actor.can("requirements.configure", Scope()),
                    can_publish=actor.can("catalog.publish", Scope()))


def _active_staff(db: Session) -> list[Principal]:
    rows = db.execute(select(User, RoleAssignment).join(RoleAssignment, RoleAssignment.user_id == User.id)
                      .where(User.is_active, User.person_id.is_(None), RoleAssignment.revoked_at.is_(None)))
    grouped: dict = {}
    for user, assignment in rows:
        grouped.setdefault(user.id, (user, []))[1].append(assignment)
    return [Principal(user=user, assignments=assignments) for user, assignments in grouped.values()]


def _can_vote_on_screen(person: Principal, scope: Scope) -> bool:
    # Same rule as the voters list of the selection overview: the vote is cast inside the dossier.
    return person.can("selection.decide", scope) and person.can("applications.read", scope)


def _call_out(call: Call, requirements: int, staff: list[Principal], cohorts: list[Cohort]) -> CallSetupOut:
    scope = Scope(program_id=call.program_id, call_id=call.id)
    return CallSetupOut(
        id=call.id, program_id=call.program_id, nombre=call.nombre, code=call.codigo_prefix, opens_on=call.opens_on,
        closes_on=call.closes_on, plazas=call.plazas, estado=call.estado, published=call.publication_state == "published",
        publication_version=call.publication_version,
        requirements=requirements, selectors=sum(1 for person in staff if _can_vote_on_screen(person, scope)),
        quorum=call.selection_quorum,
        cohorts=[SetupCohortOut(id=c.id, nombre=c.nombre, inicio=c.inicio, fin=c.fin, teachers=sorted(
            person.user.display_name for person in staff
            if any(a.role == "docente" and a.scope_type == "cohort" and a.scope_id == c.id for a in person.assignments)))
            for c in cohorts],
    )


def _save(db: Session, actor: Principal, row, action: str, target: str, duplicate_message: str) -> CreatedOut:
    db.add(row)
    try:
        db.flush()
        audit.record(db, actor, action, target, row.id)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("already_exists", duplicate_message) from None
    return CreatedOut(id=row.id)


def create_program(db: Session, actor: Principal, body: ProgramCreate) -> CreatedOut:
    require_manager(actor)
    program_id = f"P-{body.code}"
    if db.get(Program, program_id) is not None:
        raise conflict("already_exists", "Ya existe un programa con ese código.")
    row = Program(id=program_id, nombre=body.nombre, descripcion=body.descripcion)
    return _save(db, actor, row, "setup.program_created", "program", "Ya existe un programa con ese código.")


def create_call(db: Session, actor: Principal, body: CallCreate) -> CreatedOut:
    require_manager(actor)
    # Publishing keeps its own rule, whatever screen asks for it. Checked first so a refusal creates nothing.
    if body.publish:
        require_publication_admin(actor)
    if db.get(Program, body.program_id) is None:
        raise not_found("program_not_found", "No encontramos ese programa.")
    if body.closes_on < utcnow().date():
        raise conflict("call_already_closed", "Esa fecha de cierre ya ha pasado. Pon una fecha de hoy en adelante.")
    message = "Ya existe una convocatoria con ese código. Elige otro."
    call_id = f"CONV-{body.code}"
    taken = db.scalar(select(Call.id).where((Call.id == call_id) | (Call.codigo_prefix == body.code)).limit(1))
    if taken is not None:
        raise conflict("already_exists", message)
    row = Call(id=call_id, program_id=body.program_id, nombre=body.nombre, codigo_prefix=body.code,
               opens_on=body.opens_on, closes_on=body.closes_on, plazas=body.plazas, estado="abierta",
               publication_state="draft")
    if body.publish:
        require_publishable(row)
    created = _save(db, actor, row, "setup.call_created", "call", message)
    # KAN-48: every call starts with the default evaluation criteria; administration adapts them later.
    add_default_criteria(db, created.id)
    db.commit()
    if body.publish:
        # The catalogue service checks completeness, moves the version and records who published.
        update_publication(db, actor, created.id,
                           PublicationUpdate(state="published", expected_version=row.publication_version))
    return created


def create_cohort(db: Session, actor: Principal, body: CohortCreate) -> CreatedOut:
    require_manager(actor)
    # The lock keeps two simultaneous creations from choosing the same identifier.
    call = db.scalar(select(Call).where(Call.id == body.call_id).with_for_update())
    if call is None:
        raise not_found("call_not_found", "No encontramos esa convocatoria.")
    if body.inicio < call.opens_on:
        raise conflict("cohort_before_call", "La cohorte no puede empezar antes de que abra su convocatoria.")
    row = Cohort(id=_free_cohort_id(db, call.codigo_prefix), program_id=call.program_id, call_id=call.id,
                 nombre=body.nombre, inicio=body.inicio, fin=body.fin, timezone=body.timezone)
    return _save(db, actor, row, "setup.cohort_created", "cohort", "No se pudo crear la cohorte. Reinténtalo.")


def _free_cohort_id(db: Session, prefix: str) -> str:
    base = f"COH-{prefix}"
    candidate, number = base, 1
    while db.get(Cohort, candidate) is not None:
        number += 1
        candidate = f"{base[:COHORT_ID_LENGTH - len(str(number)) - 1]}-{number}"
    return candidate
