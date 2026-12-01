"""KAN-49: give an admitted demo applicant a learner account from their dossier.

This is NOT the product sign-up (PO decision D2, the invitation by email, is still not implemented) and it sends nothing.
It exists only where GISTAR_DEMO_LEARNER_PASSWORD is set, never in production, and only for addresses in a domain
reserved for synthetic data. The provisional password is the same for every demo learner and is NOT the staff password.
There is no way to change a password yet, so whoever can read it can sign in as any demo learner.
"""

import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import Principal
from app.core.config import settings
from app.core.errors import UserFacingError
from app.core.security import hash_password, verify_password
from app.modules.admissions.models import Application
from app.modules.catalog.models import Call
from app.modules.identity.models import Person, RoleAssignment, User
from app.modules.learning.demo_account_schemas import LearnerAccountOut
from app.modules.learning.models import Enrollment
from app.modules.requirements.service import require_access
from app.modules.selection.acceptance import awaiting_acceptance
from app.modules.selection.service import require_selection_access

# PO decision 30/11/2026: only these two profiles may create demo learner accounts.
PROVISIONER_ROLES = {"admin", "seleccion"}

# RFC 2606 / RFC 6761: these can never be a real person's mailbox.
RESERVED_SUFFIXES = (".example", ".test", ".invalid")


def demo_accounts_enabled() -> bool:
    return bool(settings.demo_learner_password) and settings.environment != "production"


def provision_learner_account(db: Session, actor: Principal, application_id: uuid.UUID) -> LearnerAccountOut:
    """Creates the account, or returns the same details again while it still has the provisional password."""
    application, call = _load_locked(db, application_id)
    _require_permission(db, actor, call)
    if not demo_accounts_enabled():
        raise _conflict("demo_accounts_disabled",
                        "El alta de coder de demostración no está activada en este entorno.")
    _require_password_apart_from_staff(db)
    enrollment = _active_enrollment(db, application)
    person = db.get(Person, application.person_id)
    _require_synthetic_address(person)

    accounts = _accounts_for(db, person)
    if accounts:
        if len(accounts) != 1 or not _still_provisional(db, accounts[0], person):
            raise _conflict("account_exists",
                            "Ya hay una cuenta para esta persona o este correo y no se modifica.")
        user, created = accounts[0], False
    else:
        user, created = _create_account(db, person), True

    action = "learner_account.provisioned" if created else "learner_account.details_shown_again"
    # Ids only: never the address or the password.
    audit.record(db, actor, action, "application", str(application.id), codigo=application.codigo, user_id=str(user.id))
    db.commit()
    return LearnerAccountOut(email=user.email, display_name=user.display_name, cohort_id=enrollment.cohort_id,
                             provisional_password=settings.demo_learner_password, created=created)


def _load_locked(db: Session, application_id: uuid.UUID) -> tuple[Application, Call]:
    # The lock serialises two clicks on the same dossier.
    row = db.execute(
        select(Application, Call).join(Call, Call.id == Application.call_id)
        .where(Application.id == application_id).with_for_update(of=Application)
    ).first()
    if not row:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "application_not_found",
                              "No encontramos esta candidatura. Vuelve a la lista y ábrela de nuevo.")
    return row[0], row[1]


def _require_permission(db: Session, actor: Principal, call: Call) -> None:
    """Both permissions in this call, counted only from the allowed roles, so two other roles cannot add up to them."""
    provisioner = Principal(user=actor.user, assignments=[a for a in actor.assignments if a.role in PROVISIONER_ROLES])
    require_selection_access(db, provisioner, "selection.decide", call)
    try:
        require_access(db, provisioner, "applications.read", call)
    except HTTPException as denied:
        raise UserFacingError(denied.status_code, "no_scope_permission",
                              "No tienes permiso para dar de alta a personas de esta convocatoria.") from denied


def _require_password_apart_from_staff(db: Session) -> None:
    """The settings compare the two values, but staff keep the password they were seeded with if the setting changes."""
    # Staff accounts have no person record.
    staff = db.scalars(select(User).where(User.person_id.is_(None), User.id.in_(select(RoleAssignment.user_id))))
    if any(verify_password(settings.demo_learner_password, user.password_hash) for user in staff):
        raise _conflict("demo_password_shared_with_staff",
                        "El alta está bloqueada porque la contraseña provisional abre una cuenta del personal. "
                        "Administración tiene que configurar otra.")


def _active_enrollment(db: Session, application: Application) -> Enrollment:
    enrollment = db.scalar(select(Enrollment).where(
        Enrollment.application_id == application.id, Enrollment.person_id == application.person_id,
        Enrollment.estado == "activa",
    ).limit(1))
    if enrollment is None and awaiting_acceptance(db, application):
        # KAN-49: the enrollment only exists once the team records that the person accepted the place.
        raise _conflict("place_not_accepted", "Primero registra que la persona acepta la plaza; después podrás darla de alta como coder.")
    if application.stage != "admitida" or enrollment is None:
        raise _conflict("not_enrolled", "Solo se puede dar de alta a una persona admitida con la matrícula activa.")
    return enrollment


def _require_synthetic_address(person: Person) -> None:
    domain = person.email.rpartition("@")[2].lower()
    if not (person.is_synthetic and domain.endswith(RESERVED_SUFFIXES)):
        raise _conflict("address_not_synthetic",
                        "En la demo solo se crean cuentas para correos reservados, como los de @example.test.")


def _accounts_for(db: Session, person: Person) -> list[User]:
    return list(db.scalars(select(User).where(
        (User.person_id == person.id) | (func.lower(User.email) == person.email.lower())
    )))


def _still_provisional(db: Session, user: User, person: Person) -> bool:
    """Only an untouched demo learner account may have its details shown again."""
    has_role = db.scalar(select(RoleAssignment.id).where(RoleAssignment.user_id == user.id).limit(1)) is not None
    return (user.person_id == person.id and user.is_active and not has_role
            and verify_password(settings.demo_learner_password, user.password_hash))


def _create_account(db: Session, person: Person) -> User:
    user = User(email=person.email, display_name=person.display_name,
                password_hash=hash_password(settings.demo_learner_password), person_id=person.id)
    db.add(user)
    try:
        db.flush()
    except IntegrityError:  # another dossier with the same address won the unique email
        db.rollback()
        raise _conflict("account_exists",
                        "Ya hay una cuenta para esta persona o este correo y no se modifica.") from None
    return user


def _conflict(code: str, message: str) -> UserFacingError:
    return UserFacingError(status.HTTP_409_CONFLICT, code, message)
