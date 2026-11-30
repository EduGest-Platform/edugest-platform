# KAN-56 — Registrar resultados de pruebas / Record submission check results

## ES

**Por qué.** En la auditoría de staging del 28/11/2026 no se pudo generar feedback de una entrega nueva. El borrador necesita resultados de pruebas; quien aprende no puede declararlos y la web no permitía registrarlos, así que «Generar borrador» respondía 409. El `PUT` de entrega no servía: borra el enlace si se omite, sube la revisión y la cola docente no da sus datos.

**Qué hace.**

- `PUT /api/v1/submissions/{submission_id}/check-results` (`passed`, `total`, `expected_revision`), solo con `submissions.review` en la cohorte. No cambia enlace, fechas, autor ni revisión. Auditado.
- 409 si la entrega está revisada, la revisión está desfasada o la matrícula está de baja.
- Un borrador escrito con otros resultados ya no se puede editar ni publicar (409 `feedback_results_changed`). Lo ya publicado no se reescribe.
- `FeedbackDraftList` añade `current_check_results` y `results_editable`; la cola añade `latest_results_current`. En la ficha de feedback se registran o corrigen los resultados.
- La auditoría guarda los valores nuevos y los sustituidos. En la web, números escritos antes de una reentrega no se pueden guardar, y no se puede publicar con una corrección a medias.

**Pendiente de decisión.** Dos correcciones desde la misma revisión se aceptan y gana la última (queda auditado). Una entrega marcada como revisada sin resultados ya no admite borrador.

**Límites.** Son datos escritos a mano; la plataforma no ejecuta código ni usa IA generativa. Sin migración. Depende del PR 344 (KAN-164). No comprobado en staging.

## EN

**Why.** The 2026-11-28 staging audit could not produce feedback for a new delivery. A draft needs check results; learners cannot report them and the web could not record them, so "Generar borrador" returned 409. The delivery `PUT` was not usable: it clears the link when omitted, bumps the revision, and the teacher queue does not expose what it needs.

**What it does.** Adds `PUT /api/v1/submissions/{submission_id}/check-results` for staff with `submissions.review` on the cohort, which leaves link, dates, author and revision untouched and is audited. It returns 409 for reviewed deliveries, stale revisions and withdrawn enrollments. A draft written from other results can no longer be edited or published (`feedback_results_changed`); published feedback is not rewritten. `FeedbackDraftList` gains `current_check_results` and `results_editable`, the queue gains `latest_results_current`, and the feedback panel records or corrects results. The audit keeps new and replaced values. The web refuses numbers typed before a resubmission and will not publish while a correction is half typed.

**Open for decision.** Two corrections from the same revision are both accepted and the last one wins (audited). A delivery marked reviewed without results can no longer get a draft.

**Limits.** Values are typed by a person; no code is executed and no generative AI is used. No migration. Depends on PR 344 (KAN-164). Not verified on staging.
