import uuid

from fastapi import APIRouter

from app.core.deps import DB, CurrentPrincipal
from app.modules.administration import people, setup
from app.modules.administration.schemas import (
    ActiveWrite,
    CallCreate,
    CohortCreate,
    CreatedOut,
    PeopleOut,
    PersonCreate,
    PersonCreated,
    ProgramCreate,
    RoleGrant,
    SetupOut,
)

router = APIRouter(prefix='/admin', tags=['administration'])
ERRORS = {403: {'description': 'Sin permiso, cuenta propia o cuenta de Administración'},
          404: {'description': 'No encontrado'}, 409: {'description': 'Regla de acceso o dato duplicado'}}


@router.get('/people', response_model=PeopleOut, responses=ERRORS,
            summary='Personal, sus roles activos y qué puede cambiar quien consulta')
def get_people(p: CurrentPrincipal, db: DB):
    return people.list_people(db, p)


@router.post('/people', response_model=PersonCreated, status_code=201, responses=ERRORS,
             summary='Solo Administración. Demostración: crea una cuenta sintética con contraseña provisional. No envía correo')
def post_person(body: PersonCreate, p: CurrentPrincipal, db: DB):
    return people.create_person(db, p, body)


@router.post('/people/{user_id}/roles', status_code=204, responses=ERRORS, summary='Dar un rol en un ámbito')
def post_role(user_id: uuid.UUID, body: RoleGrant, p: CurrentPrincipal, db: DB) -> None:
    people.grant_role(db, p, user_id, body)


@router.delete('/roles/{assignment_id}', status_code=204, responses=ERRORS, summary='Quitar un rol (queda el historial)')
def delete_role(assignment_id: uuid.UUID, p: CurrentPrincipal, db: DB) -> None:
    people.revoke_role(db, p, assignment_id)


@router.put('/people/{user_id}/active', status_code=204, responses=ERRORS,
            summary='Quitar o devolver el acceso a una cuenta. Desactivar cierra sus sesiones')
def put_active(user_id: uuid.UUID, body: ActiveWrite, p: CurrentPrincipal, db: DB) -> None:
    people.set_active(db, p, user_id, body.is_active)


@router.get('/setup', response_model=SetupOut, responses=ERRORS,
            summary='Programas, convocatorias y cohortes, con lo que falta para poder usarlas')
def get_setup(p: CurrentPrincipal, db: DB):
    return setup.read_setup(db, p)


@router.post('/programs', response_model=CreatedOut, status_code=201, responses=ERRORS, summary='Crear un programa')
def post_program(body: ProgramCreate, p: CurrentPrincipal, db: DB):
    return setup.create_program(db, p, body)


@router.post('/calls', response_model=CreatedOut, status_code=201, responses=ERRORS, summary='Crear una convocatoria')
def post_call(body: CallCreate, p: CurrentPrincipal, db: DB):
    return setup.create_call(db, p, body)


@router.post('/cohorts', response_model=CreatedOut, status_code=201, responses=ERRORS,
             summary='Crear una cohorte de una convocatoria')
def post_cohort(body: CohortCreate, p: CurrentPrincipal, db: DB):
    return setup.create_cohort(db, p, body)
