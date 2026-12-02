"""KAN-63 (T60): the teaching team lists, uploads, retires and deletes the assistant documents of its cohorts.

Rules, all decided on the server:
- Listing needs knowledge.read on the cohort (teachers, coordination, administration). Coders and admissions see nothing.
- Uploading, retiring and deleting need knowledge.manage on the cohort: only the teaching team (Melissa, round 3, Q16)
  and administration. Only documents uploaded from the web can be managed; the corpus is managed in the repository.
- An upload goes through the same pipeline as the corpus: personal data check (fail closed), chunking, embeddings
  and audit. The file itself is never stored. A new version retires the previous one in the same transaction.
- Retiring is immediate and reversible by uploading again: the assistant only searches documents that are 'vigente'.
- Deleting is only for documents already retired, so a document never disappears while the assistant can cite it.
- Audit events carry ids, keys and versions, never the title or the text.
"""

from __future__ import annotations

import base64
import binascii
import re
import uuid
from datetime import date

from fastapi import status
from sqlalchemy import select
from sqlalchemy import text as sql_text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import audit
from app.core.authz import KNOWLEDGE_MANAGE_PERMISSION, KNOWLEDGE_READ_PERMISSION, Principal
from app.core.errors import UserFacingError
from app.modules.audit.models import AuditEvent
from app.modules.catalog.models import Cohort
from app.modules.identity.models import Person
from app.modules.knowledge.corpus import WEB_KEY_PREFIX, SourceDocument
from app.modules.knowledge.ingest import build_embedder
from app.modules.knowledge.models import KnowledgeDocument
from app.modules.knowledge.pipeline import TARGET, ingest_document
from app.modules.knowledge.schemas import KnowledgeDocumentList, KnowledgeDocumentOut, KnowledgeUpload, KnowledgeUploadOut
from app.modules.knowledge.upload import UploadProblem, extract_text
from app.modules.learning.access import cohort_scope, load_cohort

MAX_WEB_KEYS = 999  # WEB1..WEB999: the citation key format allows at most 3 digits
_WEB_KEY = re.compile(rf"^{WEB_KEY_PREFIX}([0-9]{{1,3}})$")
_VERSION = re.compile(r"^v([0-9]{1,3})$")
PERSONAL_DATA_LABELS = {"email": "un correo electrónico", "dni_nie": "un DNI o NIE", "phone": "un teléfono",
                        "person_name": "el nombre de una persona registrada en la plataforma"}


def _forbidden_unless(p: Principal, perm: str, cohort: Cohort) -> None:
    p.require(perm, cohort_scope(cohort))


def _conflict(code: str, message: str) -> UserFacingError:
    return UserFacingError(status.HTTP_409_CONFLICT, code, message)


def _invalid(code: str, message: str) -> UserFacingError:
    return UserFacingError(422, code, message)  # the file or its content cannot be used


def _cohort_of(db: Session, doc: KnowledgeDocument) -> Cohort:
    if doc.scope_type != "cohort":
        raise _conflict("not_a_cohort_document", "Este documento no pertenece a una cohorte y no se gestiona desde aquí.")
    return load_cohort(db, doc.scope_id)


def _load(db: Session, document_id: uuid.UUID) -> KnowledgeDocument:
    doc = db.get(KnowledgeDocument, document_id, with_for_update=True)
    if doc is None:
        raise UserFacingError(status.HTTP_404_NOT_FOUND, "document_not_found", "No encontramos este documento. Vuelve a cargar la lista.")
    return doc


def _out(doc: KnowledgeDocument, can_manage: bool) -> KnowledgeDocumentOut:
    web = doc.origin == "web"
    return KnowledgeDocumentOut(
        id=doc.id, source_key=doc.source_key, title=doc.title, version=doc.version, status=doc.status, origin=doc.origin,
        valid_from=doc.valid_from, valid_until=doc.valid_until, chunks=len(doc.chunks),
        embedded=bool(doc.chunks) and all(chunk.embedding_model for chunk in doc.chunks), updated_at=doc.updated_at,
        can_retire=can_manage and web and doc.status == "vigente",
        can_delete=can_manage and web and doc.status == "obsoleto",
    )


def _sort_key(doc: KnowledgeDocument) -> tuple:
    version = _VERSION.match(doc.version)
    return doc.source_key, -(int(version.group(1)) if version else 0)


def list_documents(db: Session, p: Principal, cohort_id: str) -> KnowledgeDocumentList:
    cohort = load_cohort(db, cohort_id)
    _forbidden_unless(p, KNOWLEDGE_READ_PERMISSION, cohort)
    can_manage = p.can(KNOWLEDGE_MANAGE_PERMISSION, cohort_scope(cohort))
    docs = db.scalars(
        select(KnowledgeDocument).where(KnowledgeDocument.scope_type == "cohort", KnowledgeDocument.scope_id == cohort.id)
    ).all()
    audit.record(db, p, "knowledge.documents_viewed", "cohort", cohort.id, count=len(docs))
    db.commit()
    return KnowledgeDocumentList(cohort_id=cohort.id, can_upload=can_manage,
                                 items=[_out(doc, can_manage) for doc in sorted(docs, key=_sort_key)])


# Transaction-scoped PostgreSQL advisory lock: released by the commit or the rollback, never left behind.
WEB_UPLOAD_LOCK = 0x4B414E3633  # "KAN63"


def _lock_web_uploads(db: Session) -> None:
    db.execute(sql_text("SELECT pg_advisory_xact_lock(:key)"), {"key": WEB_UPLOAD_LOCK})


def _next_web_key(db: Session) -> str:
    """The next WEBn. A key is never reused, not even after a delete: the audit trail keeps naming the deleted one."""
    stored = db.scalars(select(KnowledgeDocument.source_key).distinct())
    audited = db.scalars(select(AuditEvent.meta["source_key"].as_string())
                         .where(AuditEvent.action.in_(("knowledge.document.uploaded", "knowledge.document.deleted"))))
    numbers = [int(m.group(1)) for key in [*stored, *audited] if key and (m := _WEB_KEY.match(key))]
    following = max(numbers, default=0) + 1
    if following > MAX_WEB_KEYS:
        raise _conflict("too_many_documents", "Se ha alcanzado el máximo de documentos subidos desde la web.")
    return f"{WEB_KEY_PREFIX}{following}"


def _next_version(db: Session, source_key: str) -> str:
    versions = [int(m.group(1)) for v in db.scalars(select(KnowledgeDocument.version).where(KnowledgeDocument.source_key == source_key))
                if (m := _VERSION.match(v))]
    following = max(versions, default=0) + 1
    if following > 999:
        raise _conflict("too_many_versions", "Este documento ya tiene el máximo de versiones.")
    return f"v{following}"


def _decode(content: str) -> bytes:
    try:
        return base64.b64decode(content, validate=True)
    except (binascii.Error, ValueError):
        raise _invalid("invalid_file", "No se pudo leer el archivo enviado. Vuelve a elegirlo.") from None


def _replaced(db: Session, body: KnowledgeUpload, cohort: Cohort) -> KnowledgeDocument | None:
    if body.replaces_document_id is None:
        return None
    previous = _load(db, body.replaces_document_id)
    if previous.origin != "web":
        raise _conflict("corpus_document", "Los documentos del corpus del repositorio no se cambian desde la web.")
    if previous.scope_type != "cohort" or previous.scope_id != cohort.id:
        raise _conflict("other_cohort", "Ese documento es de otra cohorte.")
    if previous.status != "vigente":
        raise _conflict("already_retired", "Ese documento ya está retirado. Sube el nuevo como documento nuevo.")
    return previous


def _rejection(reason: str | None) -> UserFacingError:
    if reason and reason.startswith("personal data: "):
        kinds = [PERSONAL_DATA_LABELS.get(kind, kind) for kind in reason.removeprefix("personal data: ").split(", ")]
        return _invalid("personal_data", "No se ha guardado: el documento contiene " + " y ".join(kinds)
                        + ". El asistente solo usa materiales sin datos personales.")
    return _invalid("no_content", "No se ha guardado: el documento no tiene contenido que el asistente pueda usar.")


def upload(db: Session, p: Principal, cohort_id: str, body: KnowledgeUpload, today: date | None = None) -> KnowledgeUploadOut:
    cohort = load_cohort(db, cohort_id)
    _forbidden_unless(p, KNOWLEDGE_MANAGE_PERMISSION, cohort)
    title = " ".join(body.title.split())
    if len(title) < 3:
        raise _invalid("invalid_title", "Escribe un título de al menos 3 caracteres.")
    valid_from = body.valid_from or today or date.today()
    if body.valid_until is not None and body.valid_until < valid_from:
        raise _invalid("invalid_validity", "La fecha de fin no puede ser anterior a la de inicio.")
    try:
        text = extract_text(body.file_name, _decode(body.content_base64))
    except UploadProblem as problem:
        raise _invalid(problem.code, problem.message) from None
    # From here to the commit, one upload at a time: choosing WEBn and its version must not race with another upload,
    # or two documents could get the same key and the pipeline would update the first one (even into another cohort).
    _lock_web_uploads(db)
    previous = _replaced(db, body, cohort)
    source_key = previous.source_key if previous else _next_web_key(db)
    doc = SourceDocument(
        source_key=source_key, title=title, version=_next_version(db, source_key), scope_type="cohort", scope_id=cohort.id,
        valid_from=valid_from, valid_until=body.valid_until, status="vigente", maintained_by="docente", is_synthetic=True,
        text=text, origin="web",
    )
    if db.scalar(select(KnowledgeDocument.id).where(KnowledgeDocument.source_key == doc.source_key,
                                                    KnowledgeDocument.version == doc.version)) is not None:
        # Never reached while the lock holds; if it ever is, refuse instead of letting the pipeline update another upload.
        raise _conflict("upload_conflict", "Otra persona ha subido un documento a la vez. Vuelve a intentarlo.")
    known_names = list(db.scalars(select(Person.display_name)))
    embedder, setup_error = build_embedder(dry_run=False)
    try:
        result = ingest_document(db, doc, known_names, embedder)
    except IntegrityError:
        db.rollback()
        raise _conflict("upload_conflict", "Otra persona ha subido un documento a la vez. Vuelve a intentarlo.") from None
    finally:
        if embedder is not None:
            embedder.close()
    if result.action == "rejected":
        db.commit()  # keeps the rejection in the audit trail; nothing of the document was stored
        raise _rejection(result.reason)
    stored = db.scalar(select(KnowledgeDocument).where(KnowledgeDocument.source_key == doc.source_key,
                                                       KnowledgeDocument.version == doc.version))
    if previous is not None:
        previous.status = "obsoleto"
        audit.record(db, p, "knowledge.document.retired", TARGET, str(previous.id),
                     source_key=previous.source_key, version=previous.version, replaced_by=doc.version)
    audit.record(db, p, "knowledge.document.uploaded", TARGET, str(stored.id), source_key=doc.source_key, version=doc.version,
                 cohort_id=cohort.id, file_type=body.file_name.rsplit(".", 1)[-1].lower(), chunks=result.chunks,
                 embedded=result.embedded)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _conflict("upload_conflict", "Otra persona ha subido un documento a la vez. Vuelve a intentarlo.") from None
    db.refresh(stored)
    if previous is not None:
        db.refresh(previous)
    return KnowledgeUploadOut(document=_out(stored, True), replaced=_out(previous, True) if previous else None,
                              embedding_error=result.embedding_error or setup_error)


def retire(db: Session, p: Principal, document_id: uuid.UUID) -> KnowledgeDocumentOut:
    doc = _load(db, document_id)
    cohort = _cohort_of(db, doc)
    _forbidden_unless(p, KNOWLEDGE_MANAGE_PERMISSION, cohort)
    if doc.origin != "web":
        raise _conflict("corpus_document", "Los documentos del corpus del repositorio se retiran en el repositorio, no desde la web.")
    if doc.status != "vigente":
        raise _conflict("already_retired", "Este documento ya estaba retirado.")
    doc.status = "obsoleto"
    audit.record(db, p, "knowledge.document.retired", TARGET, str(doc.id), source_key=doc.source_key, version=doc.version)
    db.commit()
    db.refresh(doc)
    return _out(doc, True)


def delete(db: Session, p: Principal, document_id: uuid.UUID) -> None:
    doc = _load(db, document_id)
    cohort = _cohort_of(db, doc)
    _forbidden_unless(p, KNOWLEDGE_MANAGE_PERMISSION, cohort)
    if doc.origin != "web":
        raise _conflict("corpus_document", "Los documentos del corpus del repositorio no se borran desde la web.")
    if doc.status != "obsoleto":
        raise _conflict("retire_first", "Retira el documento antes de borrarlo, para que el asistente deje de usarlo.")
    audit.record(db, p, "knowledge.document.deleted", TARGET, str(doc.id), source_key=doc.source_key, version=doc.version,
                 chunks=len(doc.chunks))
    db.delete(doc)
    db.commit()
