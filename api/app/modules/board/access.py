"""Who sees which card, and how much of it (PO decision 30/11/2026).

- Administration, coordination, recruitment and selection: the cards of their scope, with the team details.
- A teacher: the people invited to selection in EVERY call, to give an opinion. Name, column, observations and votes;
  no contact data, no owner, no mark details and no internal reasons.

This does not give anybody access to dossiers: that is still `applications.read`.
"""

from dataclasses import dataclass

from sqlalchemy import ColumnElement, false, or_, true

from app.core.authz import Principal, Scope
from app.modules.admissions.models import Application
from app.modules.catalog.models import Call

TEAM_ROLES = {"admin", "coordinacion", "captacion", "seleccion"}
# Coordination moves cards too (PO decision 30/11/2026). Moving a card is a mark: it never opens a dossier or decides.
EDITOR_ROLES = {"admin", "coordinacion", "captacion", "seleccion"}
SELECTION_STAGES = ("convocada", "evaluacion_en_curso", "pendiente_decision_humana")


@dataclass(frozen=True)
class CardAccess:
    full: bool
    """True: team view. False: the limited view of a teacher."""


def _in_scope(principal: Principal, roles: set[str], call: Call) -> bool:
    scope = Scope(program_id=call.program_id, call_id=call.id)
    for assignment in principal.assignments:
        if assignment.role not in roles:
            continue
        if assignment.scope_type == "global":
            return True
        if assignment.scope_type == "program" and assignment.scope_id == scope.program_id:
            return True
        if assignment.scope_type == "call" and assignment.scope_id == scope.call_id:
            return True
    return False


def is_staff(principal: Principal) -> bool:
    return principal.user.person_id is None and bool(principal.assignments)


def has_board(principal: Principal) -> bool:
    return is_staff(principal) and any(a.role in TEAM_ROLES | {"docente"} for a in principal.assignments)


def card_access(principal: Principal, call: Call, stage: str) -> CardAccess | None:
    if not is_staff(principal):
        return None
    if _in_scope(principal, TEAM_ROLES, call):
        return CardAccess(full=True)
    if stage in SELECTION_STAGES and any(a.role == "docente" for a in principal.assignments):
        return CardAccess(full=False)
    return None


def visible_cards(principal: Principal) -> ColumnElement[bool]:
    """The same rule as card_access, as a database filter: a limit must only ever cut cards the caller may see."""
    if not is_staff(principal):
        return false()
    conditions: list[ColumnElement[bool]] = []
    for assignment in principal.assignments:
        if assignment.role == "docente":
            conditions.append(Application.stage.in_(SELECTION_STAGES))
        if assignment.role not in TEAM_ROLES:
            continue
        if assignment.scope_type == "global":
            return true()
        if assignment.scope_type == "program":
            conditions.append(Call.program_id == assignment.scope_id)
        if assignment.scope_type == "call":
            conditions.append(Call.id == assignment.scope_id)
    return or_(false(), *conditions)


def can_edit(principal: Principal, call: Call) -> bool:
    return is_staff(principal) and _in_scope(principal, EDITOR_ROLES, call)
