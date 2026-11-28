"""Who may issue staff invitations: global administration, or Foundation staff with an active profile (KAN-222).

Neither path grants roles: an invitation only activates the profile of an existing internal account.
"""
from datetime import timezone

from sqlalchemy import select

from app.core.authz import STAFF_INVITE_PERMISSION, Scope
from app.core.errors import UserFacingError
from app.modules.staff.models import StaffProfile

ADMIN_AUTHORITY = 'admin'
DELEGATED_AUTHORITY = 'delegated'


def require_admin(actor):
    # Scope() deliberately prevents a program/call wildcard from becoming global administration.
    actor.require('staff.manage', Scope())


def invitation_authority(db, actor) -> str:
    """Return how the actor may issue invitations, or raise 403.

    Delegated issuers need the explicit `staff.invite` permission AND an active staff profile of their own, so nobody
    invites before their own onboarding is complete. Other roles and applicants get the usual 403.
    """
    if actor.can('staff.manage', Scope()):
        return ADMIN_AUTHORITY
    if not actor.holds(STAFF_INVITE_PERMISSION):
        actor.require('staff.manage', Scope())  # raises the standard 403
    profile = db.scalar(select(StaffProfile).where(StaffProfile.user_id == actor.user.id))
    if actor.user.person_id is not None or profile is None or profile.state != 'active':
        raise UserFacingError(403, 'delegated_issuer_not_active',
                              'Para invitar necesitas una ficha interna activa. Pide a administración que te invite primero.')
    return DELEGATED_AUTHORITY


def require_invitation_owner(actor, authority, invitation):
    """Delegated issuers manage only their own invitations; a foreign one looks like a missing one."""
    if authority == DELEGATED_AUTHORITY and invitation.created_by != actor.user.id:
        raise UserFacingError(404, 'invitation_not_found', 'No encontramos esta invitación.')


def require_no_foreign_pending_invitation(actor, authority, pending, now):
    """A delegated issuer never replaces an invitation that someone else issued and is still usable."""
    if authority != DELEGATED_AUTHORITY:
        return
    if any(row.created_by != actor.user.id and invitation_available(row, now) for row in pending):
        raise UserFacingError(409, 'invitation_pending_by_other',
                              'Esta cuenta ya tiene una invitación vigente emitida por otra persona. Pide a administración que la gestione.')


def require_staff_account(user):
    if user is None or not user.is_active or user.person_id is not None:
        raise UserFacingError(409, 'staff_account_required', 'Se requiere una cuenta interna activa, sin identidad de aspirante o coder.')


def invitation_available(invitation, now):
    if invitation is None or invitation.used_at is not None or invitation.revoked_at is not None:
        return False
    if now.utcoffset() is None or invitation.expires_at.utcoffset() is None:
        return False
    return now.astimezone(timezone.utc) < invitation.expires_at.astimezone(timezone.utc)


def require_distinct_reviewer(actor, requested_by):
    if actor.user.id == requested_by:
        raise UserFacingError(403, 'access_self_review', 'Otra persona administradora debe revisar esta solicitud.')
