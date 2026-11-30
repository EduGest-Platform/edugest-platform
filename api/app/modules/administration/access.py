"""Who may manage access and training setup (PO decisions 19/11 and 30/11/2026).

Administration and coordination with a global assignment. Coordination changes permissions but never creates accounts,
and never touches an account that holds administration. Nobody changes their own access.
"""

from fastapi import status

from app.core.authz import Principal
from app.core.errors import UserFacingError

MANAGER_ROLES = {"admin", "coordinacion"}


def _has_global(principal: Principal, roles: set[str]) -> bool:
    return any(a.role in roles and a.scope_type == "global" for a in principal.assignments)


def is_admin(principal: Principal) -> bool:
    return _has_global(principal, {"admin"})


def require_manager(principal: Principal) -> None:
    if not _has_global(principal, MANAGER_ROLES):
        raise forbidden("Solo Administración y Coordinación pueden usar este panel.")


def require_admin(principal: Principal, message: str) -> None:
    if not is_admin(principal):
        raise forbidden(message)


def forbidden(message: str, code: str = "not_allowed") -> UserFacingError:
    return UserFacingError(status.HTTP_403_FORBIDDEN, code, message)


def conflict(code: str, message: str) -> UserFacingError:
    return UserFacingError(status.HTTP_409_CONFLICT, code, message)


def not_found(code: str, message: str) -> UserFacingError:
    return UserFacingError(status.HTTP_404_NOT_FOUND, code, message)
