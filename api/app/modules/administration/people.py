"""Staff accounts and their roles. Every change is checked against the fixed rules and audited with ids only."""

import secrets
import uuid

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import Principal
from app.core.config import settings
from app.core.db import utcnow
from app.core.security import hash_password
from app.modules.administration.access import (
    conflict,
    forbidden,
    is_admin,
    not_found,
    require_admin,
    require_manager,
)
from app.modules.administration.schemas import (
    PeopleOut,
    PersonCreate,
    PersonCreated,
    StaffMemberOut,
    RoleGrant,
    StaffRoleOut,
    ScopeOption,
)
from app.modules.catalog.models import Call, Cohort, Program
from app.modules.identity.models import AuthSession, RoleAssignment, User
from app.modules.staff.assignment_history import end_assignment

ROLE_ORDER = ["admin", "coordinacion", "captacion", "seleccion", "docente"]
# Where each role makes sense. A teacher always works on concrete cohorts.
ROLE_SCOPES = {
    "admin": ("global",),
    "coordinacion": ("global", "program"),
    "captacion": ("global", "program", "call"),
    "seleccion": ("global", "program", "call"),
    "docente": ("cohort",),
}
# RFC 2606 / RFC 6761: never a real mailbox. The seeded demo domain is reserved for seeded accounts, the only ones
# that may start a demo account switch.
SYNTHETIC_SUFFIXES = (".example", ".test", ".invalid")
SEEDED_DOMAIN = "@gistar.example"


def grantable_roles(actor: Principal) -> list[str]:
    return ROLE_ORDER if is_admin(actor) else [role for role in ROLE_ORDER if role != "admin"]


def list_people(db: Session, actor: Principal) -> PeopleOut:
    require_manager(actor)
    users = db.scalars(select(User).where(User.person_id.is_(None)).order_by(User.display_name)).all()
    assignments: dict[uuid.UUID, list[RoleAssignment]] = {}
    for assignment in db.scalars(select(RoleAssignment).where(RoleAssignment.revoked_at.is_(None))
                                 .order_by(RoleAssignment.role, RoleAssignment.scope_id)):
        assignments.setdefault(assignment.user_id, []).append(assignment)
    names = _scope_names(db)
    people = []
    for user in users:
        own = assignments.get(user.id, [])
        changeable = _may_change(actor, user, own)
        people.append(StaffMemberOut(
            user_id=user.id, display_name=user.display_name, email=user.email, is_active=user.is_active,
            is_me=user.id == actor.user.id, can_change=changeable,
            roles=[StaffRoleOut(assignment_id=a.id, role=a.role, scope_type=a.scope_type, scope_id=a.scope_id,
                           scope_name=names.get((a.scope_type, a.scope_id), a.scope_id or "Toda la plataforma"),
                           can_revoke=changeable) for a in own],
        ))
    roles = grantable_roles(actor)
    return PeopleOut(can_create_people=is_admin(actor), grantable_roles=roles,
                     scopes={role: _scope_options(role, names) for role in roles}, people=people)


def _scope_names(db: Session) -> dict[tuple[str, str | None], str]:
    names: dict[tuple[str, str | None], str] = {("global", None): "Toda la plataforma"}
    for program in db.scalars(select(Program).order_by(Program.nombre)):
        names[("program", program.id)] = f"Programa · {program.nombre}"
    for call in db.scalars(select(Call).order_by(Call.opens_on.desc(), Call.id)):
        names[("call", call.id)] = f"Convocatoria · {call.nombre}"
    for cohort in db.scalars(select(Cohort).order_by(Cohort.inicio.desc(), Cohort.id)):
        names[("cohort", cohort.id)] = f"Cohorte · {cohort.nombre}"
    return names


def _scope_options(role: str, names: dict) -> list[ScopeOption]:
    return [ScopeOption(scope_type=kind, scope_id=scope_id, name=name)
            for (kind, scope_id), name in names.items() if kind in ROLE_SCOPES[role]]


def _active_roles(db: Session, user_id: uuid.UUID) -> list[RoleAssignment]:
    return list(db.scalars(select(RoleAssignment).where(
        RoleAssignment.user_id == user_id, RoleAssignment.revoked_at.is_(None))))


def _may_change(actor: Principal, user: User, roles: list[RoleAssignment]) -> bool:
    if user.id == actor.user.id:
        return False
    return is_admin(actor) or not any(a.role == "admin" for a in roles)


def _lock_target(db: Session, actor: Principal, user_id: uuid.UUID) -> tuple[User, list[RoleAssignment]]:
    """The account being changed, locked, after checking the rules that apply to any change."""
    require_manager(actor)
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if user is None or user.person_id is not None:
        raise not_found("staff_account_not_found", "No encontramos esta cuenta de personal.")
    if user.id == actor.user.id:
        raise forbidden("No puedes cambiar tu propio acceso. Pídeselo a otra persona.", "own_access")
    roles = _active_roles(db, user.id)
    if not _may_change(actor, user, roles):
        raise forbidden("Solo Administración puede cambiar una cuenta de Administración.", "admin_account")
    return user, roles


def _serialise_removals(db: Session, actor: Principal) -> Principal:
    """One removal at a time, then check the caller again: two people removing each other cannot both succeed.

    Same lock as the staff access revocation, so the two screens cannot cross each other either.
    """
    require_manager(actor)
    db.execute(select(func.pg_advisory_xact_lock(func.hashtext("staff.access_revocation"))))
    db.refresh(actor.user)
    current = Principal(user=actor.user, assignments=_active_roles(db, actor.user.id))
    if not current.user.is_active:
        raise forbidden("Tu acceso ha cambiado. Vuelve a iniciar sesión.")
    require_manager(current)
    return current


def _check_grant(db: Session, actor: Principal, grant: RoleGrant) -> None:
    if grant.role not in grantable_roles(actor):
        raise forbidden("Solo Administración puede dar el rol de Administración.", "admin_role")
    if grant.scope_type not in ROLE_SCOPES[grant.role]:
        raise conflict("scope_not_valid", "Ese rol no se puede dar en ese ámbito.")
    model = {"program": Program, "call": Call, "cohort": Cohort}.get(grant.scope_type)
    if model is not None and db.get(model, grant.scope_id) is None:
        raise not_found("scope_not_found", "No encontramos el ámbito elegido.")


def _add_role(db: Session, actor: Principal, user: User, grant: RoleGrant) -> None:
    db.add(RoleAssignment(user_id=user.id, role=grant.role, scope_type=grant.scope_type, scope_id=grant.scope_id,
                          granted_by=actor.user.id))
    audit.record(db, actor, "access.role_granted", "user", str(user.id), role=grant.role,
                 scope_type=grant.scope_type, scope_id=grant.scope_id)


def grant_role(db: Session, actor: Principal, user_id: uuid.UUID, grant: RoleGrant) -> None:
    user, roles = _lock_target(db, actor, user_id)
    _check_grant(db, actor, grant)
    if not user.is_active:
        raise conflict("account_inactive", "La cuenta está desactivada. Reactívala antes de darle roles.")
    if any((a.role, a.scope_type, a.scope_id) == (grant.role, grant.scope_type, grant.scope_id) for a in roles):
        raise conflict("role_already_granted", "Esta persona ya tiene ese rol en ese ámbito.")
    _add_role(db, actor, user, grant)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("role_already_granted", "Esta persona ya tiene ese rol en ese ámbito.") from None


def revoke_role(db: Session, actor: Principal, assignment_id: uuid.UUID) -> None:
    actor = _serialise_removals(db, actor)
    assignment = db.get(RoleAssignment, assignment_id)
    if assignment is None or assignment.revoked_at is not None:
        raise not_found("role_not_found", "Ese rol ya no está activo. Actualiza la lista.")
    user, _ = _lock_target(db, actor, assignment.user_id)
    db.refresh(assignment)
    if assignment.revoked_at is not None:
        raise not_found("role_not_found", "Ese rol ya no está activo. Actualiza la lista.")
    if assignment.role == "admin":
        _require_another_admin(db, user.id)
    if assignment.role == "docente" and assignment.scope_type == "cohort":
        _require_another_teacher(db, assignment.scope_id, user.id)
    # The same ending as everywhere else: an access request that granted this role stops showing as applied.
    end_assignment(db, assignment)
    audit.record(db, actor, "access.role_revoked", "user", str(user.id), role=assignment.role,
                 scope_type=assignment.scope_type, scope_id=assignment.scope_id)
    db.commit()


def _require_another_admin(db: Session, leaving: uuid.UUID) -> None:
    # Locking every global admin assignment serialises two removals that would leave nobody.
    rows = db.scalars(select(RoleAssignment).join(User, User.id == RoleAssignment.user_id).where(
        RoleAssignment.role == "admin", RoleAssignment.scope_type == "global",
        RoleAssignment.revoked_at.is_(None), User.is_active).with_for_update(of=RoleAssignment))
    if not any(a.user_id != leaving for a in rows):
        raise conflict("last_admin", "Es la única persona en Administración. Añade a otra antes de quitarla.")


def _cohorts_without_teacher(db: Session, roles: list[RoleAssignment], leaving: uuid.UUID) -> list[str]:
    taught = sorted({a.scope_id for a in roles if a.role == "docente" and a.scope_type == "cohort"})
    return [cohort_id for cohort_id in taught if not _other_teachers(db, cohort_id, leaving)]


def _require_another_teacher(db: Session, cohort_id: str, leaving: uuid.UUID) -> None:
    # The cohort row lock the teaching-team screen also takes, so neither screen counts a teacher the other is removing.
    db.execute(select(Cohort.id).where(Cohort.id == cohort_id).with_for_update())
    if not _other_teachers(db, cohort_id, leaving):
        raise conflict("last_teacher", "Es la única persona docente de la cohorte. Añade a otra antes de quitarla.")


def _other_teachers(db: Session, cohort_id: str, leaving: uuid.UUID) -> int:
    return db.scalar(select(func.count()).select_from(RoleAssignment)
                     .join(User, User.id == RoleAssignment.user_id).where(
        RoleAssignment.role == "docente", RoleAssignment.scope_type == "cohort",
        RoleAssignment.scope_id == cohort_id, RoleAssignment.revoked_at.is_(None),
        RoleAssignment.user_id != leaving, User.is_active))


def set_active(db: Session, actor: Principal, user_id: uuid.UUID, is_active: bool) -> None:
    """Removes or restores access to the whole account. Deactivating also closes its open sessions.

    Cutting access never waits for a replacement teacher (PO 30/11/2026): the screen warns about the cohorts left
    without one and the setup view keeps showing it. Removing only the teacher role is still refused.
    """
    if not is_active:
        actor = _serialise_removals(db, actor)
    user, roles = _lock_target(db, actor, user_id)
    if user.is_active == is_active:
        return
    if not is_active:
        if any(a.role == "admin" for a in roles):
            _require_another_admin(db, user.id)
        for session in db.scalars(select(AuthSession).where(
                AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))):
            session.revoked_at = utcnow()
    left = [] if is_active else _cohorts_without_teacher(db, roles, user.id)
    user.is_active = is_active
    audit.record(db, actor, "access.account_reactivated" if is_active else "access.account_deactivated",
                 "user", str(user.id), cohorts_without_teacher=left)
    db.commit()


def create_person(db: Session, actor: Principal, body: PersonCreate) -> PersonCreated:
    """Only administration (PO: coordination never creates users). Demo: the invitation is a draft, nothing is sent."""
    require_manager(actor)
    require_admin(actor, "Solo Administración puede crear cuentas.")
    _require_demo_address(body.email)
    if db.scalar(select(User.id).where(func.lower(User.email) == body.email)) is not None:
        raise conflict("email_taken", "Ya hay una cuenta con ese correo.")
    for grant in body.roles:
        _check_grant(db, actor, grant)
    # Random and different for every account: knowing one gives access to no other.
    password = secrets.token_urlsafe(12)
    user = User(email=body.email, display_name=body.display_name, password_hash=hash_password(password))
    db.add(user)
    try:
        db.flush()
        for grant in {(g.role, g.scope_type, g.scope_id): g for g in body.roles}.values():
            _add_role(db, actor, user, grant)
        audit.record(db, actor, "access.account_created", "user", str(user.id))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("email_taken", "Ya hay una cuenta con ese correo.") from None
    return PersonCreated(user_id=user.id, display_name=user.display_name, email=user.email,
                         provisional_password=password)


def _require_demo_address(email: str) -> None:
    """Accounts with a provisional password shown on screen exist only for synthetic addresses, never in production."""
    if settings.environment == "production":
        raise conflict("accounts_by_invitation_only",
                       "En producción las cuentas no se crean así: hace falta el flujo de invitación por correo.")
    domain = email.rpartition("@")[2]
    if not domain.endswith(SYNTHETIC_SUFFIXES) or email.endswith(SEEDED_DOMAIN):
        raise conflict("address_not_synthetic",
                       "En la demo usa un correo reservado, como nombre@example.test.")
