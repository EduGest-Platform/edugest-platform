"""Number of places of a call, changed by a person at any time, also while the cohort is running (KAN-164).

PO decision 27/11/2026: captación, selection, coordination or administration change it, one person, with a reason.
It never goes below the occupied places, added places are brand new (no reuse deadline) and nobody is promoted.
"""

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import CALL_PLACES_PERMISSION, Principal, Scope
from app.core.db import utcnow
from app.core.errors import UserFacingError
from app.modules.catalog.models import Call
from app.modules.identity.models import User
from app.modules.selection.capacity_schemas import CallPlacesChangeOut, CallPlacesOut, CallPlacesWrite
from app.modules.selection.models import CallPlacesChange
from app.modules.selection.places import occupied_places, open_released_places


def read_places(db: Session, actor: Principal, call_id: str) -> CallPlacesOut:
    return _audited_view(db, actor, _locked_call(db, actor, call_id, read=True))


def _audited_view(db: Session, actor: Principal, call: Call) -> CallPlacesOut:
    """The history carries reasons and authors, so every read of it leaves a trace."""
    result = _view(db, call)
    audit.record(db, actor, "call.places_viewed", "call", call.id)
    db.commit()
    return result


def change_places(db: Session, actor: Principal, call_id: str, body: CallPlacesWrite) -> CallPlacesOut:
    """Asking for the current figure changes nothing, so an immediate retry leaves one history entry. A late retry is
    refused by its version, even if the figure went back to what it was."""
    # Serialized with admission votes and departures, which lock the call.
    call = _locked_call(db, actor, call_id)
    if body.plazas == call.plazas:
        return _audited_view(db, actor, call)
    _check_change(db, call, body)
    _apply(db, actor, call, body)
    result = _view(db, call)
    db.commit()
    return result


def _locked_call(db: Session, actor: Principal, call_id: str, *, read: bool = False) -> Call:
    _require_access(actor, db.get(Call, call_id))  # refuse unauthorized requests before taking a lock
    # Hold the lock while reading capacity and its version so they describe the same change.
    call = db.scalar(select(Call).where(Call.id == call_id)
                     .with_for_update(read=read).execution_options(populate_existing=True))
    return _require_access(actor, call)


def _require_access(actor: Principal, call: Call | None) -> Call:
    if not call:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "call_not_found", "No encontramos esta convocatoria. Vuelve a la lista de convocatorias.")
    if not actor.can(CALL_PLACES_PERMISSION, Scope(program_id=call.program_id, call_id=call.id)):
        raise UserFacingError(
            status.HTTP_403_FORBIDDEN, "no_policy_permission",
            "Solo captación, selección, coordinación o administración de esta convocatoria pueden consultar o cambiar sus plazas.",
        )
    return call


def _check_change(db: Session, call: Call, body: CallPlacesWrite) -> None:
    if body.expected_version != _version(db, call.id):
        raise UserFacingError(
            status.HTTP_409_CONFLICT, "places_changed_meanwhile",
            f"Otra persona ha cambiado las plazas: ahora son {call.plazas}. Revisa la cifra antes de guardar.",
        )
    occupied = occupied_places(db, call.id)
    if body.plazas < occupied:
        raise UserFacingError(
            status.HTTP_409_CONFLICT, "places_below_occupied",
            f"No puedes dejar {body.plazas} plazas porque ya hay {occupied} ocupadas.",
        )


def _version(db: Session, call_id: str) -> int:
    """How many times the places of the call have changed. It only grows."""
    return db.scalar(select(func.count()).select_from(CallPlacesChange).where(CallPlacesChange.call_id == call_id))


def _apply(db: Session, actor: Principal, call: Call, body: CallPlacesWrite) -> None:
    before = call.plazas
    call.released_places_open = _released_after_change(call, occupied_places(db, call.id), body.plazas)
    call.plazas = body.plazas
    db.add(CallPlacesChange(
        call_id=call.id, plazas_before=before, plazas_after=body.plazas, reason=body.reason,
        actor_user_id=actor.user.id, occurred_at=utcnow(),
    ))
    audit.record(db, actor, "call.places_updated", "call", call.id, plazas_before=before, plazas=body.plazas)


def _released_after_change(call: Call, occupied: int, new_plazas: int) -> int:
    """Removed places are released ones first. Added places are new, so they never add to the released ones."""
    removed = max(call.plazas - new_plazas, 0)
    return max(open_released_places(call, occupied) - removed, 0)


def _view(db: Session, call: Call) -> CallPlacesOut:
    occupied = occupied_places(db, call.id)
    rows = db.execute(
        select(CallPlacesChange, User.display_name).join(User, User.id == CallPlacesChange.actor_user_id)
        .where(CallPlacesChange.call_id == call.id).order_by(CallPlacesChange.occurred_at, CallPlacesChange.id)
    ).all()
    return CallPlacesOut(
        call_id=call.id, plazas=call.plazas, version=len(rows), occupied=occupied, free_places=max(call.plazas - occupied, 0),
        released_free_places=open_released_places(call, occupied),
        changes=[
            CallPlacesChangeOut(plazas_before=c.plazas_before, plazas_after=c.plazas_after, reason=c.reason, actor=name, occurred_at=c.occurred_at)
            for c, name in rows
        ],
    )
