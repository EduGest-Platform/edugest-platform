"""KAN-63 (T60): turns a file uploaded from the web into plain text for the knowledge pipeline.

Accepted: Markdown, plain text and PDF with selectable text. A scanned PDF (an image of text), an encrypted PDF or a
file that is not what its name says is refused with a short reason. Nothing is stored here and the file itself is
never kept: only the extracted text reaches the pipeline, which still runs the personal data check (fail closed).
Error messages never echo the content of the file.
"""

from __future__ import annotations

import io
import logging

from pypdf import PdfReader
from pypdf.errors import PdfReadError

MAX_BYTES = 5 * 1024 * 1024  # 5 MB: a course brief or calendar is far smaller
MAX_PDF_PAGES = 60
MAX_CHARS = 200_000  # bounds chunking and the embedding cost of one upload
TEXT_SUFFIXES = (".md", ".txt")
PDF_SUFFIX = ".pdf"
ACCEPTED = (*TEXT_SUFFIXES, PDF_SUFFIX)

# pypdf logs warnings about malformed files with page details; they add nothing for the user and stay out of the logs.
logging.getLogger("pypdf").setLevel(logging.ERROR)


class UploadProblem(Exception):
    """Why a file cannot be used. `code` is stable for the web; `message` is plain Spanish for the user."""

    def __init__(self, code: str, message: str):
        super().__init__(code)
        self.code = code
        self.message = message


def extract_text(file_name: str, data: bytes) -> str:
    """The text of an uploaded file, or UploadProblem."""
    name = file_name.strip().lower()
    if not name.endswith(ACCEPTED):
        raise UploadProblem("unsupported_type", "Solo se admiten documentos PDF, Markdown (.md) o de texto (.txt).")
    if not data:
        raise UploadProblem("empty_file", "El archivo está vacío.")
    if len(data) > MAX_BYTES:
        raise UploadProblem("too_large", f"El archivo supera el máximo de {MAX_BYTES // (1024 * 1024)} MB.")
    text = _pdf_text(data) if name.endswith(PDF_SUFFIX) else _plain_text(data)
    text = text.replace("\r\n", "\n").replace("\x00", "").strip()
    if not text:
        raise UploadProblem("no_text", "El documento no tiene texto que se pueda leer.")
    if len(text) > MAX_CHARS:
        raise UploadProblem("too_long", f"El documento es demasiado largo (máximo {MAX_CHARS:,} caracteres).".replace(",", "."))
    return text


def _plain_text(data: bytes) -> str:
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise UploadProblem("not_utf8", "El archivo de texto tiene que estar guardado en UTF-8.") from None


def _pdf_text(data: bytes) -> str:
    if not data.startswith(b"%PDF-"):
        raise UploadProblem("not_a_pdf", "El archivo no es un PDF válido.")
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise UploadProblem("encrypted_pdf", "El PDF está protegido con contraseña. Súbelo sin protección.")
        if len(reader.pages) > MAX_PDF_PAGES:
            raise UploadProblem("too_many_pages", f"El PDF tiene más de {MAX_PDF_PAGES} páginas.")
        pages = [page.extract_text() or "" for page in reader.pages]
    except UploadProblem:
        raise
    except (PdfReadError, ValueError, KeyError, TypeError, AttributeError, IndexError, RecursionError):
        raise UploadProblem("unreadable_pdf", "No se pudo leer el PDF. Comprueba que no está dañado.") from None
    text = "\n\n".join(page.strip() for page in pages if page.strip())
    if not text:
        raise UploadProblem("no_text", "El PDF no tiene texto seleccionable (parece escaneado). Sube una versión con texto.")
    return text
