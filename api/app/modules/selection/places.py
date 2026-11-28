"""Places of a call: who occupies one, and whether a released place may still be filled (KAN-164).

PO decision 22/11/2026: a place is taken at definitive admission and released by a resignation or a withdrawal.
PO decision 26/11/2026: a released place may be filled until some months after the start of the cohort the new
person joins (3 by default, editable per call). The foundation has not confirmed this rule yet.
"""

import calendar
from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import status
from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from app.core.errors import UserFacingError
from app.modules.admissions.models import Application
from app.modules.catalog.models import Call, Cohort
from app.modules.learning.models import Enrollment


def occupied_places(db: Session, call_id: str) -> int:
    """Admitted applications that have not left. A finished enrollment keeps its place."""
    has_left = exists().where(Enrollment.application_id == Application.id, Enrollment.estado == "baja_voluntaria")
    return db.scalar(
        select(func.count()).select_from(Application)
        .where(Application.call_id == call_id, Application.stage == "admitida", ~has_left)
    )


def open_released_places(call: Call, occupied: int) -> int:
    """Free places that come from a departure. Never more than the free places there are."""
    return max(min(call.released_places_open, call.plazas - occupied), 0)


def release_place(call: Call) -> None:
    """Call with the call row locked."""
    call.released_places_open += 1


def take_place(db: Session, call: Call) -> None:
    """Records an admission, before it is written. Never-filled places are used first. Call with the call row locked."""
    if _needs_released_place(call, occupied_places(db, call.id)):
        call.released_places_open = max(call.released_places_open - 1, 0)


def _needs_released_place(call: Call, occupied: int) -> bool:
    return occupied + open_released_places(call, occupied) >= call.plazas


def add_months(day: date, months: int) -> date:
    """Same day some calendar months later, or the last day of that month when it is shorter."""
    years, month_index = divmod(day.month - 1 + months, 12)
    year, month = day.year + years, month_index + 1
    return date(year, month, min(day.day, calendar.monthrange(year, month)[1]))


def reuse_deadline(call: Call, cohort: Cohort) -> date:
    """Last day on which a released place may be filled by someone joining this cohort."""
    return add_months(cohort.inicio, call.seat_reuse_months)


def check_free_place(db: Session, call: Call, cohort: Cohort, now: datetime) -> None:
    """Never-filled places are used first; the deadline only limits admissions that need a released one."""
    occupied = occupied_places(db, call.id)
    if occupied >= call.plazas:
        raise _conflict(
            "no_places_left",
            f"La convocatoria ya tiene todas sus plazas cubiertas ({occupied} de {call.plazas}). "
            "Puedes dejar a la persona en lista de espera.",
        )
    today = now.astimezone(ZoneInfo(cohort.timezone)).date()
    deadline = reuse_deadline(call, cohort)
    if _needs_released_place(call, occupied) and today > deadline:
        raise _conflict(
            "seat_reuse_closed",
            f"La plaza libre viene de una renuncia o baja, y el plazo para ocuparla en esta cohorte terminó el {deadline:%d/%m/%Y}. "
            "Captación, selección, coordinación o administración pueden ampliar el plazo de la convocatoria.",
        )


def _conflict(code: str, message: str) -> UserFacingError:
    return UserFacingError(status.HTTP_409_CONFLICT, code, message)
