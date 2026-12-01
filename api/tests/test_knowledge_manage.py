"""KAN-63 (T60): the teaching team manages the assistant documents of its cohorts from the web.

Covers who may list and manage, the three formats, the personal data check, new versions, retiring, deleting and
that the corpus ingest never touches documents uploaded from the web.
"""

import base64
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import io
import shutil

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from sqlalchemy import delete, select, text

from app.core.config import settings
from app.main import app
from app.modules.audit.models import AuditEvent
from app.modules.identity.models import RoleAssignment, User
from app.modules.knowledge import manage
from app.modules.knowledge.ingest import run_ingest
from app.modules.knowledge.models import KnowledgeChunk, KnowledgeDocument
from app.modules.knowledge.retrieval import retrieve
from app.modules.catalog.models import Cohort
from app.modules.knowledge.scope import KnowledgeScope
from app.modules.knowledge.chunking import split_into_chunks
from app.modules.knowledge.upload import UploadProblem, extract_text, reflow_pdf_page
from tests.conftest import ADMIN, CAPT_IA, CODER, COORD, DOCENTE, login

COHORT = "COH-IA"
URL = f"/api/v1/cohorts/{COHORT}/knowledge-documents"
BRIEF = ("# Brief del taller de visualización\n\nLa entrega del taller de visualización es el viernes a las 18:00. "
         "Hay que subir el cuaderno con las tres gráficas y una conclusión breve.")


@pytest.fixture(autouse=True)
def _empty_knowledge(_fresh_data, db):
    db.execute(text("TRUNCATE knowledge_chunk, knowledge_document"))
    db.commit()


def pdf_with_text(line: str) -> bytes:
    """A one-page PDF whose text pypdf can extract, written by hand so the tests need no PDF tool."""
    stream = f"BT /F1 12 Tf 72 720 Td ({line}) Tj ET".encode("latin-1")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = io.BytesIO(), []
    out.write(b"%PDF-1.4\n")
    for number, body in enumerate(objects, start=1):
        offsets.append(out.tell())
        out.write(b"%d 0 obj\n" % number + body + b"\nendobj\n")
    xref = out.tell()
    out.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1))
    for offset in offsets:
        out.write(b"%010d 00000 n \n" % offset)
    out.write(b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref))
    return out.getvalue()


def blank_pdf() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def encrypted_pdf() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    writer.encrypt("synthetic-password")
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def body(data: bytes = BRIEF.encode(), file_name: str = "brief-taller.md", title: str = "Brief del taller de visualización", **over):
    return {"file_name": file_name, "content_base64": base64.b64encode(data).decode(), "title": title,
            "synthetic_confirmed": True, **over}


def upload(client, headers, **over):
    return client.post(URL, headers=headers, json=body(**over))


def ia_scope(db) -> KnowledgeScope:
    return KnowledgeScope(cohorts=frozenset({COHORT}), programs=frozenset({db.get(Cohort, COHORT).program_id}))


def found(db, question: str) -> set[str]:
    return {hit.source_key for hit in retrieve(db, ia_scope(db), question, today=date.today(), k=5).hits}


def events(db, action):
    return list(db.scalars(select(AuditEvent).where(AuditEvent.action == action)))


# --- who may do what -------------------------------------------------------------------------------------------


def test_a_teacher_uploads_a_markdown_document_and_sees_it_listed(client, db):
    teacher = login(client, DOCENTE)
    created = upload(client, teacher)
    assert created.status_code == 201, created.text
    doc = created.json()["document"]
    assert (doc["source_key"], doc["version"], doc["status"], doc["origin"]) == ("WEB1", "v1", "vigente", "web")
    assert doc["chunks"] >= 1 and doc["can_retire"] and not doc["can_delete"]
    listing = client.get(URL, headers=teacher).json()
    assert listing["can_upload"] is True and [item["source_key"] for item in listing["items"]] == ["WEB1"]
    stored = db.scalar(select(KnowledgeDocument))
    assert stored.scope_id == COHORT and stored.is_synthetic and stored.origin == "web"


def test_coordination_reads_the_list_but_cannot_upload_retire_or_delete(client, db):
    doc_id = upload(client, login(client, DOCENTE)).json()["document"]["id"]
    coordination = login(client, COORD)
    listing = client.get(URL, headers=coordination).json()
    assert listing["can_upload"] is False and listing["items"][0]["can_retire"] is False
    assert upload(client, coordination).status_code == 403
    assert client.post(f"/api/v1/knowledge-documents/{doc_id}/retire", headers=coordination).status_code == 403
    assert client.delete(f"/api/v1/knowledge-documents/{doc_id}", headers=coordination).status_code == 403


@pytest.mark.parametrize("email", [CODER, CAPT_IA])
def test_coders_and_admissions_staff_see_nothing(client, email):
    headers = login(client, email)
    assert client.get(URL, headers=headers).status_code == 403
    assert upload(client, headers).status_code == 403


def test_a_teacher_cannot_manage_a_cohort_outside_their_assignments(client, db):
    teacher = db.scalar(select(User).where(User.email == DOCENTE))
    db.execute(delete(RoleAssignment).where(RoleAssignment.user_id == teacher.id, RoleAssignment.scope_id == COHORT))
    db.commit()
    assert upload(client, login(client, DOCENTE)).status_code == 403


def test_administration_can_manage_through_its_global_role(client):
    assert upload(client, login(client, ADMIN)).status_code == 201


def test_without_the_synthetic_confirmation_nothing_is_stored(client, db):
    assert upload(client, login(client, DOCENTE), synthetic_confirmed=False).status_code == 422
    assert db.scalar(select(KnowledgeDocument)) is None


# --- formats ---------------------------------------------------------------------------------------------------


def test_a_pdf_with_text_is_indexed_and_the_assistant_can_find_it(client, db):
    created = upload(client, login(client, DOCENTE), data=pdf_with_text("La defensa del proyecto de visualizacion es el lunes"),
                     file_name="Calendario.PDF", title="Calendario de la defensa")
    assert created.status_code == 201, created.text
    chunk = db.scalar(select(KnowledgeChunk))
    assert "defensa del proyecto" in chunk.text
    assert "WEB1" in found(db, "¿Cuándo es la defensa del proyecto de visualización?")


@pytest.mark.parametrize(("data", "name", "code"), [
    (b"%PDF-1.4 not really", "roto.pdf", "unreadable_pdf"),
    (b"just text", "falso.pdf", "not_a_pdf"),
    (b"MZ\x90\x00", "programa.exe", "unsupported_type"),
    ("Calendario en latin-1: ñ".encode("latin-1"), "calendario.txt", "not_utf8"),
    (b"   \n  ", "vacio.md", "no_text"),
])
def test_unusable_files_are_refused_with_a_reason(client, db, data, name, code):
    refused = upload(client, login(client, DOCENTE), data=data, file_name=name)
    assert refused.status_code == 422 and refused.json()["code"] == code
    assert db.scalar(select(KnowledgeDocument)) is None


def test_a_scanned_pdf_and_an_encrypted_pdf_are_explained():
    with pytest.raises(UploadProblem) as scanned:
        extract_text("escaneado.pdf", blank_pdf())
    assert scanned.value.code == "no_text" and "escaneado" in scanned.value.message
    with pytest.raises(UploadProblem) as locked:
        extract_text("protegido.pdf", encrypted_pdf())
    assert locked.value.code == "encrypted_pdf"


def test_pdf_lines_become_paragraphs_with_headings_so_each_section_is_its_own_passage():
    page = ("Hackathon interno\nFechas\nSe celebra el miércoles 16 de diciembre, de 9:30 a 17:30.\nEquipos\n"
            "Cada equipo elige un reto: un panel de\ndatos abiertos o un clasifi-\ncador de reseñas.")
    text = reflow_pdf_page(page)
    assert "## Fechas" in text and "## Equipos" in text
    assert "un panel de datos abiertos o un clasificador de reseñas." in text
    chunks = split_into_chunks("Hackathon", text)
    assert any(chunk.startswith("Hackathon · Fechas: Se celebra") for chunk in chunks)
    assert any(chunk.startswith("Hackathon · Equipos: Cada equipo") for chunk in chunks)


def test_a_file_bigger_than_the_limit_is_refused_before_reading_it(monkeypatch):
    from app.modules.knowledge import upload as module

    monkeypatch.setattr(module, "MAX_BYTES", 10)
    with pytest.raises(UploadProblem) as caught:
        extract_text("grande.md", b"x" * 11)
    assert caught.value.code == "too_large"


def test_text_that_is_not_base64_is_refused(client):
    refused = client.post(URL, headers=login(client, DOCENTE), json={**body(), "content_base64": "@@@@"})
    assert refused.status_code == 422 and refused.json()["code"] == "invalid_file"


# --- personal data ---------------------------------------------------------------------------------------------


def test_personal_data_rejects_the_document_and_leaves_only_an_audit_event(client, db):
    refused = upload(client, login(client, DOCENTE), data=(BRIEF + "\nDudas: tutoria@example.test").encode())
    assert refused.status_code == 422 and refused.json()["code"] == "personal_data"
    assert "correo electrónico" in refused.json()["detail"] and "tutoria@" not in refused.text
    assert db.scalar(select(KnowledgeDocument)) is None
    assert [event.meta["reason"] for event in events(db, "knowledge.document.rejected")] == ["personal_data"]


# --- versions, retiring and deleting ---------------------------------------------------------------------------


def test_a_new_version_retires_the_previous_one_in_the_same_step(client, db):
    teacher = login(client, DOCENTE)
    first = upload(client, teacher).json()["document"]
    second = upload(client, teacher, data=(BRIEF + "\nSe amplía el plazo al sábado.").encode(), replaces_document_id=first["id"])
    assert second.status_code == 201, second.text
    payload = second.json()
    assert (payload["document"]["source_key"], payload["document"]["version"]) == ("WEB1", "v2")
    assert payload["replaced"]["status"] == "obsoleto"
    listing = client.get(URL, headers=teacher).json()["items"]
    assert [(item["version"], item["status"]) for item in listing] == [("v2", "vigente"), ("v1", "obsoleto")]
    assert events(db, "knowledge.document.retired")[0].meta["replaced_by"] == "v2"


def test_a_corpus_document_cannot_be_replaced_retired_or_deleted_from_the_web(client, db):
    run_ingest(db, settings.corpus_path)
    corpus_doc = db.scalar(select(KnowledgeDocument).where(KnowledgeDocument.source_key == "A1"))
    teacher = login(client, DOCENTE)
    assert upload(client, teacher, replaces_document_id=str(corpus_doc.id)).json()["code"] == "corpus_document"
    assert client.post(f"/api/v1/knowledge-documents/{corpus_doc.id}/retire", headers=teacher).json()["code"] == "corpus_document"
    assert client.delete(f"/api/v1/knowledge-documents/{corpus_doc.id}", headers=teacher).json()["code"] == "corpus_document"
    listed = {item["source_key"]: item for item in client.get(URL, headers=teacher).json()["items"]}
    assert listed["A1"]["origin"] == "corpus" and not listed["A1"]["can_retire"] and not listed["A1"]["can_delete"]


def test_retiring_takes_the_document_out_of_the_assistant_at_once(client, db):
    teacher = login(client, DOCENTE)
    doc_id = upload(client, teacher).json()["document"]["id"]
    retired = client.post(f"/api/v1/knowledge-documents/{doc_id}/retire", headers=teacher)
    assert retired.status_code == 200 and retired.json()["status"] == "obsoleto" and retired.json()["can_delete"]
    assert "WEB1" not in found(db, "¿Cuándo es la entrega del taller de visualización?")
    assert client.post(f"/api/v1/knowledge-documents/{doc_id}/retire", headers=teacher).json()["code"] == "already_retired"


def test_a_document_must_be_retired_before_it_is_deleted_and_the_delete_is_audited(client, db):
    teacher = login(client, DOCENTE)
    doc_id = upload(client, teacher).json()["document"]["id"]
    assert client.delete(f"/api/v1/knowledge-documents/{doc_id}", headers=teacher).json()["code"] == "retire_first"
    client.post(f"/api/v1/knowledge-documents/{doc_id}/retire", headers=teacher)
    assert client.delete(f"/api/v1/knowledge-documents/{doc_id}", headers=teacher).status_code == 204
    db.expire_all()
    assert db.scalar(select(KnowledgeDocument)) is None and db.scalar(select(KnowledgeChunk)) is None
    deleted = events(db, "knowledge.document.deleted")
    assert len(deleted) == 1 and deleted[0].meta["source_key"] == "WEB1" and "title" not in deleted[0].meta
    assert client.get(f"/api/v1/knowledge-documents/{doc_id}", headers=teacher).status_code in (404, 405)


def test_a_new_document_after_a_deleted_one_gets_a_new_key(client):
    teacher = login(client, DOCENTE)
    first = upload(client, teacher).json()["document"]["id"]
    second = upload(client, teacher, data=b"Normas del laboratorio: se trabaja por parejas y se rota cada semana.", file_name="normas.txt",
                    title="Normas del laboratorio").json()["document"]
    assert second["source_key"] == "WEB2"
    client.post(f"/api/v1/knowledge-documents/{first}/retire", headers=teacher)
    client.delete(f"/api/v1/knowledge-documents/{first}", headers=teacher)
    third = upload(client, teacher, data=b"Horario de tutorias: martes y jueves de 16:00 a 17:00.", file_name="tutorias.txt",
                   title="Horario de tutorías").json()["document"]
    assert third["source_key"] == "WEB3"
    # Deleting the highest key never frees it: the audit trail still names the deleted WEB3.
    client.post(f"/api/v1/knowledge-documents/{third['id']}/retire", headers=teacher)
    client.delete(f"/api/v1/knowledge-documents/{third['id']}", headers=teacher)
    fourth = upload(client, teacher, data=b"Material de apoyo: guia de estilo para los cuadernos del curso.", file_name="guia.txt",
                    title="Guía de estilo").json()["document"]
    assert fourth["source_key"] == "WEB4"


# --- the corpus ingest and the web live together ---------------------------------------------------------------


def test_the_corpus_ingest_never_retires_documents_uploaded_from_the_web(client, db, tmp_path):
    upload(client, login(client, DOCENTE))
    folder = tmp_path / "corpus"
    shutil.copytree(settings.corpus_path, folder)
    run_ingest(db, str(folder))
    run_ingest(db, str(folder))
    db.expire_all()
    web = db.scalar(select(KnowledgeDocument).where(KnowledgeDocument.origin == "web"))
    assert web.status == "vigente"


def test_the_corpus_may_not_use_the_keys_reserved_for_the_web(db, tmp_path):
    import json

    folder = tmp_path / "corpus"
    shutil.copytree(settings.corpus_path, folder)
    manifest = folder / "corpus.json"
    entries = json.loads(manifest.read_text(encoding="utf-8"))
    entries[0]["id"] = "WEB7"
    manifest.write_text(json.dumps(entries, ensure_ascii=False), encoding="utf-8")
    results = run_ingest(db, str(folder))
    assert any(r.action == "rejected" and "reserved" in (r.reason or "") for r in results)


def test_listing_and_uploading_never_put_titles_or_text_in_the_audit(client, db):
    teacher = login(client, DOCENTE)
    upload(client, teacher)
    client.get(URL, headers=teacher)
    for event in db.scalars(select(AuditEvent).where(AuditEvent.action.like("knowledge.%"))):
        dumped = str(event.meta)
        assert "visualización" not in dumped and "taller" not in dumped


# --- concurrent uploads (PostgreSQL) ---------------------------------------------------------------------------


def in_parallel(*requests):
    """Runs each request(client) on its own client and database session, all released at the same moment."""
    barrier = threading.Barrier(len(requests))

    def run(request):
        with TestClient(app) as client:
            barrier.wait()
            return request(client)

    with ThreadPoolExecutor(max_workers=len(requests)) as pool:
        return list(pool.map(run, requests))


def held_after(monkeypatch, name, parties=2):
    """Holds each upload right after manage.`name`. With the upload lock the other one cannot get there, so the gate breaks."""
    original = getattr(manage, name)
    gate = threading.Barrier(parties, timeout=2)

    def held(*args, **kwargs):
        result = original(*args, **kwargs)
        try:
            gate.wait()
        except threading.BrokenBarrierError:
            pass  # expected while the lock serialises the uploads
        return result

    monkeypatch.setattr(manage, name, held)


def upload_to(cohort_id, title, line):
    def request(client):
        headers = login(client, DOCENTE)
        return client.post(f"/api/v1/cohorts/{cohort_id}/knowledge-documents", headers=headers,
                           json=body(data=line.encode(), file_name="material.txt", title=title))
    return request


def scopes(db):
    db.expire_all()
    return {(doc.source_key, doc.version): doc.scope_id for doc in db.scalars(select(KnowledgeDocument))}


def test_two_uploads_to_different_cohorts_at_once_get_different_keys_and_keep_their_cohort(client, db, monkeypatch):
    held_after(monkeypatch, "_next_web_key")
    answers = in_parallel(upload_to("COH-IA", "Material de IA", "Guia sintetica del modulo de IA aplicada."),
                          upload_to("COH-DATA", "Material de datos", "Guia sintetica del modulo de datos y automatizacion."))
    assert [answer.status_code for answer in answers] == [201, 201], [answer.text for answer in answers]
    by_cohort = {answer.json()["document"]["title"]: answer.json()["document"]["source_key"] for answer in answers}
    assert sorted(by_cohort.values()) == ["WEB1", "WEB2"]
    stored = scopes(db)
    assert stored[(by_cohort["Material de IA"], "v1")] == "COH-IA"
    assert stored[(by_cohort["Material de datos"], "v1")] == "COH-DATA"
    assert len(stored) == 2


def test_two_new_versions_of_the_same_document_at_once_never_share_a_version(client, db, monkeypatch):
    first = upload(client, login(client, DOCENTE)).json()["document"]
    held_after(monkeypatch, "_next_version")

    def new_version(line):
        def request(other):
            return other.post(URL, headers=login(other, DOCENTE),
                              json=body(data=(BRIEF + line).encode(), replaces_document_id=first["id"]))
        return request

    answers = in_parallel(new_version("\nCambio A."), new_version("\nCambio B."))
    assert sorted(answer.status_code for answer in answers) == [201, 409]
    assert [answer.json()["code"] for answer in answers if answer.status_code == 409] == ["already_retired"]
    stored = scopes(db)
    assert sorted(stored) == [("WEB1", "v1"), ("WEB1", "v2")] and set(stored.values()) == {COHORT}


def test_without_the_lock_a_clash_is_refused_inside_the_transaction_and_no_document_moves(client, db, monkeypatch):
    """Defence in depth: even if two uploads chose the same key, the second one fails cleanly instead of overwriting."""
    monkeypatch.setattr(manage, "_lock_web_uploads", lambda db: None)
    held_after(monkeypatch, "_next_web_key")
    answers = in_parallel(upload_to("COH-IA", "Material de IA", "Guia sintetica del modulo de IA aplicada."),
                          upload_to("COH-DATA", "Material de datos", "Guia sintetica del modulo de datos y automatizacion."))
    assert sorted(answer.status_code for answer in answers) == [201, 409], [answer.text for answer in answers]
    assert [answer.json()["code"] for answer in answers if answer.status_code == 409] == ["upload_conflict"]
    winner = next(answer.json()["document"] for answer in answers if answer.status_code == 201)
    expected = "COH-IA" if winner["title"] == "Material de IA" else "COH-DATA"
    assert scopes(db) == {("WEB1", "v1"): expected}
