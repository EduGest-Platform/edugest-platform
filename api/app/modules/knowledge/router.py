"""KAN-63 (T60): assistant documents of a cohort from the web. Permissions and rules live in manage.py."""

import uuid

from fastapi import APIRouter, Response, status

from app.core.deps import DB, CurrentPrincipal
from app.modules.knowledge import manage
from app.modules.knowledge.schemas import KnowledgeDocumentList, KnowledgeDocumentOut, KnowledgeUpload, KnowledgeUploadOut

router = APIRouter(tags=["knowledge"])

_ERRORS = {403: {"description": "Sin permiso sobre la cohorte"}, 404: {"description": "Cohorte o documento no encontrado"}}
_CONFLICT = {409: {"description": "Documento del corpus, ya retirado, sin retirar o de otra cohorte"}}
_INVALID = {422: {"description": "Formato no admitido, archivo ilegible o sin texto, o datos personales en el documento"}}


@router.get("/cohorts/{cohort_id}/knowledge-documents", response_model=KnowledgeDocumentList, responses=_ERRORS,
            summary="Documentos del asistente de una cohorte, vigentes y retirados")
def get_documents(cohort_id: str, p: CurrentPrincipal, db: DB) -> KnowledgeDocumentList:
    return manage.list_documents(db, p, cohort_id)


@router.post("/cohorts/{cohort_id}/knowledge-documents", response_model=KnowledgeUploadOut, status_code=201,
             responses={**_ERRORS, **_CONFLICT, **_INVALID},
             summary="Subir un documento (PDF, .md o .txt) o una versión nueva de uno subido desde la web")
def post_document(cohort_id: str, body: KnowledgeUpload, p: CurrentPrincipal, db: DB) -> KnowledgeUploadOut:
    return manage.upload(db, p, cohort_id, body)


@router.post("/knowledge-documents/{document_id}/retire", response_model=KnowledgeDocumentOut,
             responses={**_ERRORS, **_CONFLICT}, summary="Retirar un documento: el asistente deja de usarlo al momento")
def post_retire(document_id: uuid.UUID, p: CurrentPrincipal, db: DB) -> KnowledgeDocumentOut:
    return manage.retire(db, p, document_id)


@router.delete("/knowledge-documents/{document_id}", status_code=204, responses={**_ERRORS, **_CONFLICT},
               summary="Borrar un documento ya retirado, con sus fragmentos (queda constancia en la auditoría)")
def delete_document(document_id: uuid.UUID, p: CurrentPrincipal, db: DB) -> Response:
    manage.delete(db, p, document_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
