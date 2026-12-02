# Documentation assistant: conversation with citations or abstention (KAN-130 DA6, KAN-151, KAN-63, KAN-210, KAN-250)

`POST /api/v1/assistant/ask` (and its live version, `/ask/stream`) answers questions about the course documents. With the AI on, Gemini **writes** the answer **only from the retrieved passages** and cites every fact; without AI, it returns the **literal passage** with its citation. When there is no source, it says so explicitly and who to ask. It is designed not to make things up: the model only receives those passages and the server discards badly cited answers. This is a safeguard, not a guarantee: the evaluation on synthetic data recorded one wrong answer in the held-out bank (h05). Synthetic data only (ADR-0005).

[Evaluation, adversarial cases and measured limits](assistant-evaluation-en.md). The [synthetic dropout baseline model card](../reports/KAN-210-dropout-model-card.md) documents the separate offline experiment.

## Contract

Input: `{"question": "...", "cohort_id": "COH-IA", "history": [...]}`. The question has 3 to 500 characters; `cohort_id` is optional and limits the search to one of your cohorts; `history` carries at most the last 6 messages (`role` `user` or `assistant`, up to 1,500 characters each) to understand follow-up questions. The history is not stored on the server.

Output:

| Field | Meaning |
|---|---|
| `status` | `answered` or `no_source` (abstention: there is no source inside your scope) |
| `mode` | `generated`: written by the AI from the passages; `extractive`: the literal passage; `template`: fixed reply (greeting, help, off topic, personal data) |
| `source_kind` | `documents`, `records` (figures from the tools, no AI) or `conversation` (greetings, help, off topic) |
| `model` | AI model involved, if any |
| `fallback` | Why the AI was not used: `llm_disabled`, `personal_data`, `timeout`, `http_429`, `http_503`, `rejected_…` (model answer discarded by the check) |
| `retrieval` | `hybrid` (words and meaning) or `keyword` (words only) |
| `answer` | The written text with `[A4]` citations, "Según «title» (version): passage", or "No consta en los documentos de tu ámbito" with who to ask and which documents exist |
| `citations` | One card per cited document: title, version, validity and its most relevant passage |
| `as_of` | Cut-off date: validity is checked on this date (today, in Madrid) |
| `scope_cohorts` | Cohorts that were searched |

## Who can ask (`app/modules/knowledge/scope.py`)

| Profile | Documents |
|---|---|
| Coder | Those of the cohorts of their **active** enrollments. A coder who left sees nothing |
| Teacher and coordination | Those of the cohorts inside their scope (`knowledge.read` permission) |
| Administration | All |
| Recruitment, selection and applicants | None: `403`. The web shows them the assistant with the notice "Todavía no hay documentos del asistente para tu perfil" |

The server decides the scope, never the question. Asking for another cohort with `cohort_id` returns `403`.

## How it searches (`app/modules/knowledge/retrieval.py`)

1. **Scope first.** Only chunks of documents inside the scope, `vigente` and within their validity window, can be candidates. The filter is part of the same SQL query as the search.
2. **Two searches.** By words, with PostgreSQL full-text search in Spanish (stems of 4 or more letters also match as prefixes), and by meaning, with pgvector, when there is a question vector.
3. **Merge with Reciprocal Rank Fusion** (constant 60).
4. **Evidence gate.** A chunk counts if it covers at least 50% of the question's words, weighted by how rare they are in the corpus (IDF), or if its similarity is at least 0.70. If none counts, the assistant abstains.

If Gemini fails, the search continues with words only. Vectors are used only with `GISTAR_RAG_EMBED=true` and `GEMINI_API_KEY`.

## Conversation and AI-written answers (KAN-63, `app/modules/assistant/`)

1. **Personal data first.** If the question contains emails, phone numbers, ID numbers or people's names, it is not sent to the AI and the person is asked to rewrite it. History messages with personal data are not sent either.
2. **Understand the message.** Greetings, thanks and "what can you do?" are recognised by fixed rules and answered instantly, without AI. Gemini classifies the rest (question, small talk, help or off topic) and, for a follow-up ("and in which room?"), rewrites it as a complete question using the history.
3. **Figures from the tools.** Staff questions about absences, submissions or competencies go to the read-only tools, without AI (`source_kind: records`).
4. **Search** with the complete question, as explained above (up to 5 passages).
5. **Write.** Gemini writes a short answer, in the second person, **using only those passages** and citing every fact with its reference (`[A4]`).
6. **Check on the server** before showing anything:
   - it cites a document it was not given → discarded (`rejected_unknown_citation`);
   - it gives facts without a citation → discarded (`rejected_uncited_answer`);
   - it says there is no source but gives facts → discarded (`rejected_facts_without_support`);
   - it says there is no source → its text is never shown: the server's fixed reply is shown instead.
   When the answer is discarded, the extractive one is shown, as without AI.
7. **Always visible.** Under each answer the web says whether the AI wrote it (and with which model), whether it is automatic, or whether the AI was unavailable.

Settings: `GISTAR_LLM_ENABLED` (off by default; on in Render), `GISTAR_LLM_MODEL` (`gemini-3.5-flash-lite`) and the same `GEMINI_API_KEY` as the vectors. 12-second limit, no retry on timeout and one retry on 429 or 503.

## Assistant usage policy (KAN-250)

- **What it answers:** only what the valid documents in the asker's scope say, with a citation. Staff figures come from the read-only tools.
- **What it must not do:** decide about people (no admissions, withdrawals or grades), give data about other people, answer from its own knowledge or invent rules, dates or figures. The scope and the citation check prevent this on the server; the rest depends on the model's instructions and has only been checked with the cases in `docs/rag/assistant-evaluation-en.md`.
- **Who maintains the documents:** only the teaching team (Melissa, round 3, Q16). When something is not there, the assistant points to a person and suggests adding it to the documents.
- **Human oversight:** its answers guide; a person always makes the decisions.
- **Data:** synthetic only. The question and the passages are sent to Gemini on the free tier, whose terms let Google use that content. That is why connecting it to real data is forbidden; real data would need the paid tier, a service in Europe (GDPR) or an own model (ADR-0005).

## Search measurement with the question bank (23 Nov 2026)

24 questions (`evals/rag/questions.jsonl`), reference date 1 Dec 2026. A question with an expected document is right when that document comes first; one without an expected document is right when the assistant abstains.

**Words only** (coverage sweep):

| Minimum coverage | Right | Correct first document | Correct abstention | Wrong answers | Leaks | Obsolete |
|---|---|---|---|---|---|---|
| 0.2 | 19/24 | 14/14 | 5/10 | 5 | 0 | 0 |
| 0.4 | 17/24 | 8/14 | 9/10 | 1 | 0 | 0 |
| **0.5 (chosen)** | **17/24** | **7/14** | **10/10** | **0** | **0** | **0** |
| 0.6 | 15/24 | 5/14 | 10/10 | 0 | 0 | 0 |

**Hybrid, with real Gemini vectors** (coverage 0.5, similarity sweep):

| Minimum similarity | Right | Correct first document | Correct abstention | Wrong answers | Leaks | Obsolete |
|---|---|---|---|---|---|---|
| 0.60 | 18/24 | 14/14 | 4/10 | 6 | 0 | 0 |
| 0.65 | 24/24 | 14/14 | 10/10 | 0 | 0 | 0 |
| **0.70 (chosen)** | **22/24** | **12/14** | **10/10** | **0** | **0** | **0** |
| 0.75 | 18/24 | 8/14 | 10/10 | 0 | 0 | 0 |

0.70 is chosen over 0.65 on purpose: the 24/24 comes from the same bank used for tuning (overfitting), and there are unanswerable questions between 0.60 and 0.65. 0.70 leaves a margin and only costs two extra abstentions (q10 and q12). Under ADR-0005, abstaining is better than answering with the wrong passage.

## Known limits

- **Synonyms in words-only mode.** "Fecha límite" does not find "Entrega": the words-only mode abstains more (7/14 answered). The hybrid mode covers it (12/14).
- **Overfitting.** The thresholds were tuned on the same bank that measures them. That is why KAN-188 added a held-out bank (`questions_holdout.jsonl`): with questions phrased differently, the search finds less and the assistant abstains more. Details in `docs/rag/assistant-evaluation-en.md`.
- **Gemini request limit.** The free tier allows few requests per minute and each question uses two (understand and write). If many questions come in a row, Gemini returns 429 and the assistant switches to basic mode, saying so. In the demo, ask with some pause.
- **Staging.** Vectors are on (`GISTAR_RAG_EMBED=true`) and need `GEMINI_API_KEY` in the Render dashboard. Without the key, or if Gemini fails, the assistant searches by keywords only.
- **General questions about one's own progress** ("how am I doing?") end in "no source": coders see their data in "Mi progreso".

## Audit

Each question leaves an `assistant.ask` row with the outcome (`answered`, `no_source` or `forbidden`), the mode (`generated`, `extractive` or `template`), the model, the search mode, the documents used and, if any, the fallback reason or the Gemini error code. **Neither the question nor the answer text is ever stored.**

## Repeat the measurement

From `api/`, always against a disposable database (for example the test one), because it runs the ingest:

```sh
GISTAR_DATABASE_URL=<test database> python -m app.modules.knowledge.evaluate --sweep            # words only
GISTAR_DATABASE_URL=<test database> python -m app.modules.knowledge.evaluate --hybrid --sweep   # real vectors
```

`--hybrid` only sends the synthetic corpus and questions to Gemini, with the key in `api/.env`. Each question is sent once.
