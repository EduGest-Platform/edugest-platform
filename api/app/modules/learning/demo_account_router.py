import uuid

from fastapi import APIRouter

from app.core.deps import DB, CurrentPrincipal
from app.modules.learning import demo_account as service
from app.modules.learning.demo_account_schemas import LearnerAccountOut

router = APIRouter(tags=['learning'])
ERRORS = {403: {'description': 'Sin permiso para esta convocatoria'}, 404: {'description': 'Candidatura no encontrada'},
          409: {'description': 'Alta no activada, persona sin matrícula activa, correo no sintético o cuenta existente'}}


@router.post('/applications/{application_id}/learner-account', response_model=LearnerAccountOut, responses=ERRORS,
             summary='Demostración: crear la cuenta de coder de una persona admitida y devolver sus datos de acceso. No envía correo')
def provision_learner_account(application_id: uuid.UUID, p: CurrentPrincipal, db: DB):
    return service.provision_learner_account(db, p, application_id)
