from fastapi import APIRouter, Path

from app.core.deps import DB, CurrentPrincipal
from app.modules.selection.capacity_schemas import CallPlacesOut, CallPlacesWrite
from app.modules.selection.capacity_service import change_places, read_places

router = APIRouter(tags=["selection"])

_ERRORS = {403: {"description": "Sin permiso sobre el ámbito"}, 404: {"description": "No encontrado"}}


@router.get("/calls/{call_id}/places", response_model=CallPlacesOut, responses=_ERRORS,
            summary="Plazas de la convocatoria, cuántas están libres y el historial de cambios con su motivo")
def get_call_places(p: CurrentPrincipal, db: DB, call_id: str = Path(max_length=30)) -> CallPlacesOut:
    return read_places(db, p, call_id)


@router.put(
    "/calls/{call_id}/places",
    response_model=CallPlacesOut,
    responses={**_ERRORS, 409: {"description": "Menos plazas que las ocupadas, o cambiadas entretanto por otra persona"}},
    summary="Cambiar el número de plazas, también con la cohorte en marcha. No promueve a nadie",
)
def put_call_places(body: CallPlacesWrite, p: CurrentPrincipal, db: DB, call_id: str = Path(max_length=30)) -> CallPlacesOut:
    return change_places(db, p, call_id, body)
