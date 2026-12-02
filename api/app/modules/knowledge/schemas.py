"""KAN-63 (T60): what the web sends and receives to manage the assistant documents of a cohort."""

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.modules.knowledge.upload import MAX_BYTES

# Base64 makes the file about 4/3 bigger; the limit of the decoded file is checked again on the server.
MAX_BASE64 = (MAX_BYTES * 4) // 3 + 4


class KnowledgeDocumentOut(BaseModel):
    """One version of one document as the staff of the cohort sees it. Never the text or who uploaded it."""

    id: uuid.UUID
    source_key: str = Field(description="Clave con la que el asistente cita el documento (A1, WEB3...)")
    title: str
    version: str
    status: Literal["vigente", "obsoleto"] = Field(description="Solo los vigentes se usan para responder")
    origin: Literal["corpus", "web"] = Field(description="corpus = carpeta del repositorio; web = subido por el equipo docente")
    valid_from: date
    valid_until: date | None
    chunks: int = Field(description="Fragmentos en los que se ha dividido para buscar")
    embedded: bool = Field(description="Verdadero si todos sus fragmentos tienen embeddings; si no, se busca solo por palabras")
    updated_at: datetime
    can_retire: bool = Field(description="La persona puede retirarlo ahora (subido desde la web, vigente y con permiso)")
    can_delete: bool = Field(description="La persona puede borrarlo ahora (subido desde la web, ya retirado y con permiso)")


class KnowledgeDocumentList(BaseModel):
    cohort_id: str
    can_upload: bool = Field(description="La persona puede subir documentos a esta cohorte")
    items: list[KnowledgeDocumentOut] = Field(description="Por clave y de la versión más reciente a la más antigua")


class KnowledgeUpload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    file_name: str = Field(min_length=5, max_length=200, description="Nombre del archivo; decide el formato (.pdf, .md o .txt)")
    content_base64: str = Field(min_length=4, max_length=MAX_BASE64, description="Contenido del archivo en Base64 (máximo 5 MB)")
    title: str = Field(min_length=3, max_length=200, description="Título con el que el asistente lo citará")
    valid_from: date | None = Field(default=None, description="Desde cuándo vale; si falta, desde hoy")
    valid_until: date | None = Field(default=None, description="Hasta cuándo vale; nulo si no caduca")
    replaces_document_id: uuid.UUID | None = Field(
        default=None, description="Documento vigente subido desde la web del que esta es una versión nueva; la anterior se retira")
    synthetic_confirmed: Literal[True] = Field(
        description="Confirmación de que el documento solo contiene datos ficticios (proyecto con datos sintéticos)")


class KnowledgeUploadOut(BaseModel):
    document: KnowledgeDocumentOut
    replaced: KnowledgeDocumentOut | None = Field(description="Versión anterior, ahora retirada; nulo si es un documento nuevo")
    embedding_error: str | None = Field(
        description="Código si no se pudieron calcular los embeddings (el documento se busca solo por palabras); nulo si todo fue bien")
