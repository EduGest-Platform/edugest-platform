"""Loads the synthetic course corpus for the RAG knowledge ingest (KAN-130).

This is the only module that knows documents come from a folder (corpus.json plus one Markdown file each).
The pipeline receives SourceDocument objects, so a future upload endpoint can reuse it unchanged.
Error messages never echo manifest values or document content: a rejected entry is named by its id only when
the id is a safe identifier, otherwise by its position in the manifest (#3).
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from app.modules.knowledge.privacy import find_personal_data

MANIFEST = "corpus.json"
# Corpus cohorts (the letters used by the question bank) -> real cohort IDs of the synthetic seed.
COHORT_SCOPE = {"A": "COH-IA", "B": "COH-DATA"}
STATUSES = ("vigente", "obsoleto")
# The responsible area is a role, never a person's name (no personal data in the knowledge base).
# Melissa (round 3, Q16): the assistant is fed exclusively with materials shared by teachers.
MAINTAINER_ROLES = frozenset({"docente"})
REQUIRED_FIELDS = ("id", "file", "title", "cohort", "version", "valid_from", "status", "synthetic", "maintained_by")
# Ids and versions reach reports and audit events, so they follow a domain format with at most 3 digits:
# no DNI (8 digits), NIE (7) or phone number (9) can fit, and nothing can be glued with separators.
# The personal data detector still runs on them as a second check.
SAFE_KEY = re.compile(r"^[A-Za-z]{1,4}[0-9]{1,3}$")  # A1, B12, DOC7
SAFE_VERSION = re.compile(r"^v[0-9]{1,3}$")  # v1, v2, v10
MAX_TITLE = 200
# KAN-63: keys of documents uploaded from the web (WEB1, WEB2...). The corpus may not use them.
WEB_KEY_PREFIX = "WEB"


class CorpusError(ValueError):
    """The corpus, or one of its entries, cannot be loaded."""


@dataclass(frozen=True)
class SourceDocument:
    """One course document ready for the pipeline, whatever its origin."""

    source_key: str
    title: str
    version: str
    scope_type: str
    scope_id: str
    valid_from: date
    valid_until: date | None
    status: str
    maintained_by: str
    is_synthetic: bool
    text: str
    origin: str = "corpus"  # KAN-63: "web" for documents uploaded by the teaching team


@dataclass(frozen=True)
class RejectedEntry:
    source_key: str  # the safe id, or "#<position>" when the id itself is unsafe
    reason: str


def load_corpus(corpus_dir: str | Path) -> tuple[list[SourceDocument], list[RejectedEntry]]:
    """Returns the valid documents and the rejected entries. A broken manifest stops everything."""
    root = Path(corpus_dir).resolve()
    documents: list[SourceDocument] = []
    rejected: list[RejectedEntry] = []
    for position, entry in enumerate(_read_manifest(root / MANIFEST), start=1):
        try:
            documents.append(_to_document(root, entry))
        except CorpusError as exc:
            rejected.append(RejectedEntry(entry_reference(entry, position), str(exc)))
    return documents, rejected


def entry_reference(entry: dict, position: int) -> str:
    """The manifest id when it is a safe identifier, otherwise its position: metadata is never echoed."""
    value = entry.get("id")
    return value if _is_safe(SAFE_KEY, value) else f"#{position}"


def _is_safe(pattern: re.Pattern, value: object) -> bool:
    return isinstance(value, str) and pattern.fullmatch(value) is not None and not find_personal_data(value)


def _read_manifest(path: Path) -> list[dict]:
    if not path.is_file():
        raise CorpusError(f"{MANIFEST} not found in the corpus folder")
    try:
        entries = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise CorpusError(f"{MANIFEST} is not valid JSON (line {exc.lineno})") from exc
    if not isinstance(entries, list) or not all(isinstance(e, dict) for e in entries):
        raise CorpusError(f"{MANIFEST} must be a list of objects")
    ids = [e.get("id") for e in entries]
    duplicated = sorted({entry_reference(e, pos) for pos, e in enumerate(entries, start=1) if ids.count(e.get("id")) > 1})
    if duplicated:
        raise CorpusError(f"duplicated document ids: {', '.join(duplicated)}")
    return entries


def _to_document(root: Path, entry: dict) -> SourceDocument:
    missing = [field for field in REQUIRED_FIELDS if entry.get(field) in (None, "")]
    if missing:
        raise CorpusError(f"missing fields: {', '.join(missing)}")
    if not _is_safe(SAFE_KEY, entry["id"]):
        raise CorpusError("id must be 1-4 letters followed by 1-3 digits (for example A1)")
    if str(entry["id"]).upper().startswith(WEB_KEY_PREFIX):
        raise CorpusError(f"ids starting with {WEB_KEY_PREFIX} are reserved for documents uploaded from the web")
    if not _is_safe(SAFE_VERSION, entry["version"]):
        raise CorpusError("version must be v followed by 1-3 digits (for example v2)")
    if entry["synthetic"] is not True:
        raise CorpusError("only synthetic documents can be ingested")
    if entry["cohort"] not in COHORT_SCOPE:
        raise CorpusError("cohort has no scope mapping")
    if entry["status"] not in STATUSES:
        raise CorpusError(f"status must be one of {', '.join(STATUSES)}")
    if entry["maintained_by"] not in MAINTAINER_ROLES:
        raise CorpusError("maintained_by must be docente: the assistant only uses materials shared by teachers (Q16)")
    if len(str(entry["title"])) > MAX_TITLE:
        raise CorpusError(f"title is longer than {MAX_TITLE} characters")
    valid_from = _iso_date(entry, "valid_from")
    valid_until = _iso_date(entry, "valid_until") if entry.get("valid_until") else None
    if valid_until and valid_until < valid_from:
        raise CorpusError("valid_until is before valid_from")
    return SourceDocument(
        source_key=entry["id"],
        title=str(entry["title"]),
        version=entry["version"],
        scope_type="cohort",
        scope_id=COHORT_SCOPE[entry["cohort"]],
        valid_from=valid_from,
        valid_until=valid_until,
        status=entry["status"],
        maintained_by=entry["maintained_by"],
        is_synthetic=True,
        text=_read_text(root, str(entry["file"])),
    )


def _iso_date(entry: dict, field: str) -> date:
    try:
        return date.fromisoformat(str(entry[field]))
    except ValueError as exc:
        raise CorpusError(f"{field} is not an ISO date (YYYY-MM-DD)") from exc


def _read_text(root: Path, name: str) -> str:
    path = (root / name).resolve()
    if root not in path.parents:
        raise CorpusError("file must be inside the corpus folder")
    if not path.is_file():
        raise CorpusError("file not found")
    text = path.read_text(encoding="utf-8")
    if not text.strip():
        raise CorpusError("document is empty")
    return text
