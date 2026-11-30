"""Demo only: let a demo staff account continue as another synthetic account without typing its password.

PO decision 30/11/2026, to remove friction while showing the MVP. It is off unless GISTAR_DEMO_ROLE_SWITCH is on and never
works in production. The server issues a real session of the chosen account, so permissions are the ones of that account:
the screen never grants anything. Only seeded-domain staff accounts may start a switch, and every switch is audited.
"""

import uuid
from datetime import timedelta

from fastapi import APIRouter, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import Principal
from app.core.config import settings
from app.core.db import utcnow
from app.core.deps import DB, CurrentPrincipal
from app.core.errors import UserFacingError
from app.core.security import new_token
from app.modules.identity.models import AuthSession, RoleAssignment, User
from app.modules.identity.router import me_out
from app.modules.identity.schemas import DemoAccountList, DemoAccountOut, DemoSwitchIn, LoginOut

STAFF_DOMAIN = "@gistar.example"
# RFC 2606 / RFC 6761 domains: never a real mailbox.
PERSON_SUFFIXES = (".example", ".test", ".invalid")

router = APIRouter(prefix="/auth", tags=["auth"])


def switch_enabled() -> bool:
    return settings.demo_role_switch and settings.environment != "production"


def may_switch(actor: Principal) -> bool:
    return (switch_enabled() and actor.user.person_id is None and bool(actor.assignments)
            and actor.user.email.endswith(STAFF_DOMAIN))


def _is_synthetic_account(user: User) -> bool:
    """Any account on a reserved domain can be shown. Starting a switch stays limited to the seeded staff domain."""
    domain = user.email.rpartition("@")[2]
    return domain.endswith(PERSON_SUFFIXES)


def _active_assignments(db: Session, user_id: uuid.UUID) -> list[RoleAssignment]:
    return list(db.scalars(select(RoleAssignment).where(
        RoleAssignment.user_id == user_id, RoleAssignment.revoked_at.is_(None))))


@router.get("/demo-accounts", response_model=DemoAccountList,
            summary="Demostración: cuentas a las que esta sesión puede cambiar (vacía si no está permitido)")
def list_demo_accounts(p: CurrentPrincipal, db: DB) -> DemoAccountList:
    if not may_switch(p):
        return DemoAccountList(enabled=False, items=[])
    users = db.scalars(select(User).where(User.is_active).order_by(User.person_id.is_not(None), User.display_name))
    items = []
    for user in users:
        if not _is_synthetic_account(user):
            continue
        roles = sorted({a.role for a in _active_assignments(db, user.id)})
        # A staff account whose roles were all removed has nothing to show.
        if user.person_id is None and not roles:
            continue
        items.append(DemoAccountOut(user_id=user.id, display_name=user.display_name, email=user.email, roles=roles,
                                    is_person=user.person_id is not None))
    return DemoAccountList(enabled=True, items=items)


@router.post("/demo-switch", response_model=LoginOut, responses={403: {"description": "Cambio no permitido"}},
             summary="Demostración: abrir una sesión de otra cuenta sintética. Nunca en producción")
def demo_switch(body: DemoSwitchIn, p: CurrentPrincipal, db: DB) -> LoginOut:
    if not may_switch(p):
        raise UserFacingError(status.HTTP_403_FORBIDDEN, "demo_switch_not_allowed",
                              "El cambio de cuenta de demostración no está disponible para esta sesión.")
    target = db.get(User, body.user_id)
    if target is None or not target.is_active or not _is_synthetic_account(target):
        raise UserFacingError(status.HTTP_403_FORBIDDEN, "demo_switch_not_allowed",
                              "No se puede cambiar a esa cuenta.")
    token, digest = new_token()
    expires = utcnow() + timedelta(hours=settings.session_ttl_hours)
    db.add(AuthSession(user_id=target.id, token_hash=digest, expires_at=expires))
    principal = Principal(user=target, assignments=_active_assignments(db, target.id))
    audit.record(db, p, "auth.demo_switch", "user", str(target.id))
    db.commit()
    return LoginOut(access_token=token, expires_at=expires, me=me_out(db, principal))
