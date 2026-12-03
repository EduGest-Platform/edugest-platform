# KAN-206 · Evidencias e incertidumbres de preselección / Preselection evidence and uncertainties

**ES** — Preparación de Yohanna para revisión humana de Elizabeth, según la reasignación del 27/11. Base de evidencia: rama del PR #311 en `78f6e1d`. Datos sintéticos. Revisión de Producto pendiente.

**EN** — Prepared by Yohanna for Elizabeth's human review, following the 27 November reassignment. Evidence baseline: PR #311 branch at `78f6e1d`. Synthetic data. Product review pending.

[Jira KAN-206, reasignación / reassignment](https://anasfady87-1789923749606.atlassian.net/browse/KAN-206?focusedCommentId=10456) · [Matriz del MVP / MVP matrix](KAN-256-release-acceptance.md)

## Evidencia examinada / Evidence reviewed

| Control | Evidencia en esta base / Evidence on this baseline | Límite / Limit |
| --- | --- | --- |
| Requisitos y excepciones / Requirements and exceptions | Un requisito obligatorio pendiente deriva a revisión humana. El recorrido conserva la etapa y permite el traspaso por una persona autorizada. Las pruebas de flujo comprueban el historial de excepciones y el ámbito. / An outstanding required item routes to human review. The journey preserves the stage and permits authorised staff handoff. Flow tests check exception history and scope. [Prefiltro / Prefilter](../../api/tests/test_requirement_prefilter.py) · [Recorrido / Journey](../../api/tests/test_preselection_review_journey.py) | Falta decidir cómo puntúa un taller opcional y qué detalle del motivo puede ver cada perfil. / Optional-workshop weighting and who may read each level of reason detail remain open. [KAN-154](KAN-154-exception-ethics-evidence.md) |
| Reejecución y auditoría / Replay and audit | Las pruebas ejercitan idempotencia incluso con solicitudes concurrentes, denegaciones de ámbito y reversión cuando falla la auditoría. / Tests exercise idempotency under concurrent requests, scope denial and rollback when audit writing fails. [Registro / Execution record](../../api/tests/test_automation_executions.py) | Una evaluación registrada o un aviso simulado aporta trazabilidad. El ahorro sigue sin medir mediante ejecuciones reales elegibles. / Recorded evaluations and simulated reminders provide traceability. Savings from eligible real executions are still unmeasured. [KAN-199](KAN-199-metric-runner.md) |
| Decisión humana y trazabilidad / Human decision and traceability | Las pruebas ejercitan el quorum y los votos pendientes. El historial vinculado conserva discrepancias cuando hay filas históricas disponibles. / Tests exercise quorum and pending votes. Linked history retains dissent when the historical rows are available. [Quórum / Quorum](../../api/tests/test_selection_quorum.py) · [KAN-200](KAN-200-linked-decision-votes.md) | La política de quórum que devuelve la API es la vigente. Las decisiones antiguas pueden carecer de votos vinculados. / The returned quorum policy is current. Older decisions may lack linked votes. |
| Privacidad del resultado / Outcome privacy | Las pruebas de privacidad comprueban que el motivo interno no llega al resultado propio ni a personal de otra convocatoria. / Privacy tests check that the internal reason stays out of the applicant's own response and out of scope for staff from another call. [Pruebas / Tests](../../api/tests/test_selection_reason_privacy.py) · [KAN-175](KAN-175-reason-privacy.md) | La redacción externa del #346 y la integración de renuncia, baja y cupos del #344 ya están en `dev`; el criterio definitivo para excepciones al orden de espera sigue abierto. / The external wording in #346 and the integrated resignation, withdrawal and seat controls in #344 are on `dev`; the final policy for exceptions to waitlist order remains open. [#346](https://github.com/EduGest-Platform/edugest-platform/pull/346) · [#344](https://github.com/EduGest-Platform/edugest-platform/pull/344) |

## Revisión sobre `dev` / Follow-up on `dev`

**2026-12-03 · `bcc041c01f61829ae9401cf5c426a5ff1205b566`**

| Punto / Item | Evidencia actual / Current evidence | Qué no acredita / What it does not establish |
| --- | --- | --- |
| Resultado privado / Private outcome | [#346](https://github.com/EduGest-Platform/edugest-platform/pull/346) integra los mensajes genéricos para admisión, espera y no admisión. El paso F1 de lista de espera y resultado privado pasó en este SHA. / #346 integrates generic messages for admission, waitlisting and non-admission. The F1 waitlist and private-outcome step passed on this SHA. | No acredita correo real ni autoriza mostrar motivos internos. / Does not establish live email delivery or authorize exposing internal reasons. |
| Plaza y matrícula / Seat and enrollment | [#344](https://github.com/EduGest-Platform/edugest-platform/pull/344) integra la renuncia y baja; [#372](https://github.com/EduGest-Platform/edugest-platform/pull/372) separa reservar la plaza, registrar la aceptación que crea la matrícula y acreditar documentos. F1 completó su recorrido de matrícula y asistencia en este SHA. / #344 integrates resignation and withdrawal; #372 separates reserving a place, accepting it to create enrollment, and accrediting documents. F1 completed its enrollment and attendance journey on this SHA. | No resuelve qué acceso académico se acepta mientras falta acreditar documentación ([KAN-49](https://anasfady87-1789923749606.atlassian.net/browse/KAN-49)) ni los criterios de excepción por convocatoria ([KAN-282](https://anasfady87-1789923749606.atlassian.net/browse/KAN-282)). / Does not settle the accepted scope of academic access before documentary accreditation or call-specific exception criteria. |

[F1 del push a `dev` / Push F1 on `dev`](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47152892374). **ES** — Evidencia sintética del SHA indicado, no selección de candidato ni aceptación de Producto. Las cuatro decisiones de revisión siguen en la sección siguiente. **EN** — Synthetic evidence for the stated SHA, not candidate selection or Product acceptance. The four review decisions remain in the next section.

## Decisiones para la revisión humana / Decisions for human review

| Tema / Topic | Decisión pendiente / Pending decision | Evidencia necesaria / Evidence needed |
| --- | --- | --- |
| Taller opcional y datos incompletos / Optional workshop and missing data | Elizabeth confirma si el taller cuenta, con qué criterio y cómo tramitar casos incompletos o ambiguos. / Elizabeth confirms whether the workshop counts, the rule and how to handle incomplete or ambiguous cases. | Regla versionada y casos con dato ausente y señales contradictorias. / Versioned rule and cases with missing data and conflicting signals. |
| Motivos y excepciones / Reasons and exceptions | Elizabeth confirma si hacen falta un código y una nota restringida, qué perfiles los ven y cómo se conserva el historial. / Elizabeth confirms whether a code and restricted note are needed, which roles may see them and how history is retained. | Matriz de permisos y pruebas por ámbito, con evidencias redactadas. / Permission matrix and scoped tests with redacted evidence. |
| Evidencias históricas y criterios de espera / Historical evidence and waitlist criteria | Elizabeth revisa qué hacer si faltan firmas históricas y con qué criterio se justifica salir del orden de espera. El criterio definitivo sigue sujeto a validación de la Fundación. / Elizabeth reviews how to handle missing historical votes and justify departure from waitlist order. The final criterion still needs validation from the foundation. | Ejemplos sintéticos de desacuerdo, historial incompleto y promoción fuera de orden. / Synthetic examples of dissent, incomplete history and out-of-order promotion. [KAN-147](KAN-147-decision-rules.md) |
| Equidad y medición / Fairness and measurement | Elizabeth acuerda cómo evaluar resultados agregados y qué evidencia autoriza una afirmación sobre el proceso real. / Elizabeth agrees how to assess aggregate outcomes and which evidence supports a claim about actual practice. | Plan de validación, unidad y catálogo aprobados cuando corresponda. / Validation plan and an approved unit and catalogue where applicable. [Métrica / Metric](KAN-199-metric-runner.md) |

## Registro de revisión / Review record

| Campo / Field | Estado / Status |
| --- | --- |
| Base técnica / Technical baseline | PR #311 · `78f6e1d` |
| Ejecución local / Local run | 29/11/2026 · PostgreSQL 16 + pgvector desechable / disposable · 70 pruebas dirigidas correctas / 70 targeted tests passed |
| Revisora de Producto / Product reviewer | Elizabeth Sena |
| Fecha, decisión y enlace Jira / Date, decision and Jira link | Pendiente / Pending |
| Aceptación funcional, equidad y validación con la Fundación / Product acceptance, fairness and foundation validation | Pendiente / Pending |

**ES** — Registrar en KAN-206 la decisión por tema, la evidencia aprobada y quién se encarga de lo que quede pendiente. Las pruebas sintéticas acreditan los controles ejercitados en esta base. La revisión humana sigue siendo necesaria para aceptar KAN-206.

**EN** — Record each decision, the approved evidence and the owner of any follow-up in KAN-206. Synthetic tests cover the controls exercised on this baseline. Human review is still required for KAN-206 acceptance.
