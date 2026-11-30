import uuid

from fastapi import APIRouter

from app.core.deps import DB, CurrentPrincipal
from app.modules.board import service
from app.modules.board.schemas import (
    BoardOut,
    Label,
    MarkKind,
    MarkWrite,
    ObservationList,
    ObservationWrite,
)

router = APIRouter(prefix='/board', tags=['board'])
ERRORS = {403: {'description': 'Sin acceso o sin permiso para el cambio'},
          404: {'description': 'Tarjeta fuera de tu tablero'}}
WRITE_ERRORS = {**ERRORS, 409: {'description': 'La etapa de la candidatura no admite el cambio'}}


@router.get('', response_model=BoardOut, responses={403: ERRORS[403]},
            summary='Tablero común: tarjetas visibles para quien consulta, con la columna derivada de la etapa y las marcas')
def get_board(p: CurrentPrincipal, db: DB):
    return service.read_board(db, p)


@router.put('/applications/{application_id}/marks/{kind}', status_code=204, responses=WRITE_ERRORS,
            summary='Marcar «Tal vez» o una recomendación. No cambia la etapa ni decide la admisión')
def put_mark(application_id: uuid.UUID, kind: MarkKind, body: MarkWrite, p: CurrentPrincipal, db: DB) -> None:
    service.set_mark(db, p, application_id, kind, body)


@router.delete('/applications/{application_id}/marks/{kind}', status_code=204, responses=ERRORS,
               summary='Quitar una marca (queda quién la puso y quién la quitó)')
def delete_mark(application_id: uuid.UUID, kind: MarkKind, p: CurrentPrincipal, db: DB) -> None:
    service.remove_mark(db, p, application_id, kind)


@router.put('/applications/{application_id}/labels/{label}', status_code=204, responses=ERRORS,
            summary='Poner una etiqueta de la lista cerrada. No toca las demás')
def put_label(application_id: uuid.UUID, label: Label, p: CurrentPrincipal, db: DB) -> None:
    service.add_label(db, p, application_id, label)


@router.delete('/applications/{application_id}/labels/{label}', status_code=204, responses=ERRORS,
               summary='Quitar una etiqueta. No toca las demás')
def delete_label(application_id: uuid.UUID, label: Label, p: CurrentPrincipal, db: DB) -> None:
    service.remove_label(db, p, application_id, label)


@router.get('/applications/{application_id}/observations', response_model=ObservationList, responses=ERRORS,
            summary='Observaciones del equipo y votos pendientes de una candidatura')
def get_observations(application_id: uuid.UUID, p: CurrentPrincipal, db: DB):
    return service.list_observations(db, p, application_id)


@router.post('/applications/{application_id}/observations', status_code=204, responses=WRITE_ERRORS,
             summary='Añadir una observación u opinión. Una opinión no cuenta como voto')
def post_observation(application_id: uuid.UUID, body: ObservationWrite, p: CurrentPrincipal, db: DB) -> None:
    service.add_observation(db, p, application_id, body)


@router.post('/applications/{application_id}/presence', status_code=204, responses=ERRORS,
             summary='Avisar de que se tiene la tarjeta abierta')
def post_presence(application_id: uuid.UUID, p: CurrentPrincipal, db: DB) -> None:
    service.heartbeat(db, p, application_id)
