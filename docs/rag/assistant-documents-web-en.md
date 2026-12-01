# Assistant documents from the web (KAN-63)

The **«Documentos del asistente»** (Assistant documents) screen lets the teaching team upload, retire and delete the documents of its cohort that the assistant answers from, without touching the repository. It uses the same pipeline as the corpus ingest ([knowledge-ingest-en.md](knowledge-ingest-en.md)).

## Who can do what

| Profile | See the list | Upload, retire and delete |
|---|---|---|
| Teacher | Their cohorts | Their cohorts |
| Administration | All | All |
| Coordination | Their scope | No |
| Coder, recruitment and selection | No (the tab is not shown and the API answers 403) | No |

The server decides it with the `knowledge.manage` permission (`api/app/core/authz.py`). Only the teacher profile has it because the assistant is fed exclusively with materials shared by the teaching team (Melissa, round 3, Q16). Hiding the tab is not enough: every request is checked by the API.

## What can be uploaded

- **PDF with selectable text**, **Markdown (.md)** or **plain text (.txt)** in UTF-8. Up to 5 MB and, for PDF, up to 60 pages.
- A scanned PDF (an image of text), a password-protected or a damaged PDF is refused with a clear reason.
- PDF text arrives line by line. It is rebuilt into paragraphs, and short lines without a full stop that open a paragraph are treated as section headings, so each section is its own passage and sentences are not cut.
- The file is not stored: only its text, which goes through the **personal data check** (emails, DNI or NIE, phone numbers and names of registered people). If it finds any, nothing is stored and a `knowledge.document.rejected` event is audited.
- The person confirms that the document only contains fictitious data (the project works with synthetic data).

Each uploaded document gets a key `WEB1`, `WEB2`... in the same format as the corpus keys, so the assistant can cite it. The corpus may not use keys starting with `WEB`.

## Versions, retiring and deleting

| Action | What happens |
|---|---|
| Upload document | New document `WEBn`, version `v1`, valid from today unless another date is given |
| Upload new version | Same key and next version (`v2`...). The previous one is retired in the same step |
| Retire | Becomes `obsoleto`. The assistant stops using it at once, because search only uses valid documents |
| Delete | Only once retired. It is deleted with its chunks and a `knowledge.document.deleted` event is audited |

**Simultaneous uploads:** choosing the key and the version, the ingest and the commit run under a transaction-scoped PostgreSQL lock (`pg_advisory_xact_lock`), so two uploads at the same time never share a key or a version and neither can move another document to a different cohort. If they still clashed, the second one is refused with a 409 and nothing changes.

**Only documents uploaded from the web can be managed** (column `origin = 'web'`, migration 0036). Corpus documents are listed as «Del repositorio» (from the repository) and are changed in `evals/rag/corpus/`. This way the corpus ingest, which runs when the container starts, never retires what was uploaded from the web, and the web never overwrites the corpus.

## Embeddings and changing data

- Embeddings are computed on upload when `GISTAR_RAG_EMBED` is on and a Gemini key is set. If they fail, the document is stored anyway and searched by words only; the screen says so.
- A document is only chunked and embedded again when its content changes (SHA-256 fingerprint of title and text).
- Live learner data (absences, submissions, competencies) is **not** turned into embeddings: the assistant reads it at question time with the query tools and only gives group totals. It is never stale and no personal data is copied into an index.

## API

| Method and path | Permission |
|---|---|
| `GET /api/v1/cohorts/{cohort_id}/knowledge-documents` | `knowledge.read` |
| `POST /api/v1/cohorts/{cohort_id}/knowledge-documents` (file in Base64) | `knowledge.manage` |
| `POST /api/v1/knowledge-documents/{document_id}/retire` | `knowledge.manage` |
| `DELETE /api/v1/knowledge-documents/{document_id}` | `knowledge.manage` |

## Audit

| Event | Stored data |
|---|---|
| `knowledge.documents_viewed` | cohort and number of documents |
| `knowledge.document.uploaded` | document, key, version, cohort, file type, chunks and whether it has embeddings |
| `knowledge.document.retired` | document, key, version and, for a new version, which one replaces it |
| `knowledge.document.deleted` | document, key, version and number of chunks |
| `knowledge.document.rejected` | key, version, reason and kinds of data found |

The title, the text and the value of any personal data are never stored in the audit.

## Tests

- API: `api/tests/test_knowledge_manage.py` (permissions per profile, the three formats, broken files, personal data, versions, retiring, deleting and coexistence with the corpus ingest).
- Web: `src/gistar/__tests__/assistantDocuments.test.tsx` (who sees the tab, form validation and the actions of each row).

## Limits

- No text is read from images (no OCR) and Word documents are not accepted.
- The personal data check does not find a single first name or the name of an unregistered person (see [knowledge-ingest-en.md](knowledge-ingest-en.md)).
- Documents are per cohort; there are no programme documents from the web.
