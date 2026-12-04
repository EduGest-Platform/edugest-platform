# KAN-256 · Evidencia de aceptación del MVP / MVP acceptance evidence

**Base de la matriz / Matrix baseline:** `dev@e34b30ac1f7bb309988be8ad68a2244d21775ec6`, 29/11/2026.
**Responsable / Owner:** Elizabeth. **Revisión / Reviewer:** Yohanna.

**ES** — Matriz técnica del recorrido prioritario y los objetivos del proyecto. Cada ejecución enlazada acredita su propio SHA, indicado junto al enlace. Los informes y scripts describen cobertura. Si falta una ejecución para el SHA candidato, se registra como `NOT_RUN`. La aceptación funcional y las comprobaciones del entorno se registran en sus tickets.

**EN** — Technical evidence matrix for the priority journey and project objectives. Each linked run covers its own SHA, listed alongside the link. Reports and scripts describe coverage. If a candidate SHA has no run, record `NOT_RUN`. Product acceptance and environment checks are recorded on their respective issues.

| Criterio de entrega / Delivery criterion | Evidencia inspeccionada / Evidence inspected | Pendiente de aceptación / Acceptance remaining |
| --- | --- | --- |
| Candidatura, requisitos, preselección y decisión humana / Application, requirements, preselection and human decision | Revisión con ámbito, quórum y votos, inscripción pública y recorrido F2. / Scoped review, quorum and voting, public intake and F2 journey. [Preselección / Preselection](KAN-256-preselection-acceptance.md) · [Reglas de decisión / Decision rules](KAN-147-decision-rules.md) | Reconciliar la formalización independiente y las reglas de cupo y espera con las decisiones de producto. / Reconcile separate formalization and the capacity and waitlist rules with product decisions. |
| Matrícula, asistencia y competencias / Enrollment, attendance and competencies | F2 repite matrícula y asistencia sobre PostgreSQL. Los recorridos de analítica y progreso comprueban datos sintéticos y ámbito. / F2 replays enrollment and attendance on PostgreSQL. Overview and progress journeys exercise synthetic records and scope. [F2](../../e2e/F2-admission-enrollment.md) · [Activación por cohorte / Cohort activation](KAN-54-training-activation-policy.md) | Ensayo con el perfil autorizado y revisión funcional de los estados. / Rehearse with the authorized profile and review lifecycle states. |
| Automatización del 70 % / 70% automation target | Evaluador, inventario de tareas y escenarios hipotéticos reproducibles. / Evaluator, task inventory and reproducible hypothetical scenarios. [Métricas / Metrics](KAN-199-metric-runner.md) | Validar catálogo, unidad y ejecuciones elegibles con evidencia aprobada. Ahorro real sin medir. / Validate the catalogue, unit and eligible executions with approved evidence. Actual savings remain unmeasured. |
| Asistente con citas y ámbito / Scoped assistant with citations | Banco de preguntas y controles de ámbito disponibles. El recorrido de teclado verifica respuesta, fallo, cancelación y foco. / A question bank and scope controls are available. The keyboard journey covers response, failure, cancellation and focus. [Ámbito / Scope](KAN-207-live-assistant-scope.md) · [Prueba Chromium / Chromium test](../../e2e/assistant-keyboard.mjs) | Confirmar en el entorno autorizado el corpus y el comportamiento de cita o abstención. / Confirm the corpus and citation or abstention behavior in the authorized environment. |
| Riesgo de abandono y revisión humana / Dropout risk and human review | Baseline sintético y revisión humana de alertas por cohorte, integrada en `dev`. / Synthetic baseline and human review of scoped alerts, integrated in `dev`. [Experimento / Experiment](../../ml/README.md) · [#273](https://github.com/EduGest-Platform/edugest-platform/pull/273) | Verificar las alertas en el SHA candidato y registrar la aceptación del alcance sintético. / Verify alerts on the candidate SHA and record acceptance of the synthetic scope. |
| Feedback revisado por docentes / Teacher-reviewed feedback | El backend guarda borradores versionados y publica por aprobación explícita. La pantalla se integró en `dev@7fcd99e`. / The backend versions drafts and requires explicit approval to publish. The screen was merged at `dev@7fcd99e`. [#272](https://github.com/EduGest-Platform/edugest-platform/pull/272) · [#274](https://github.com/EduGest-Platform/edugest-platform/pull/274) | Verificar la pantalla de revisión en el SHA candidato. / Verify the review screen on the candidate SHA. |
| Demo segura, respaldo y documentación / Secure demo, fallback and documentation | CI y F1 E2E en verde en `dev@e34b30a`. Hay guía de respaldo y comprobación de restauración desechable. / CI and F1 E2E passed on `dev@e34b30a`. The local fallback guide and disposable restore evidence are available. [CI](https://github.com/EduGest-Platform/edugest-platform/actions/runs/46292606151) · [F1](https://github.com/EduGest-Platform/edugest-platform/actions/runs/46292606115) · [Respaldo / Fallback](../deploy/KAN-212-local-fallback.md) | Registrar el ensayo humano y el gate del entorno, completar la revisión de los manuales y recoger aceptación. / Record the presenter rehearsal and environment gate, finish manual reviews and capture acceptance. |

## Registro para la versión candidata / Release candidate record

Para la revisión humana del prefiltro, las excepciones y la decisión, usar el [registro de KAN-206](KAN-206-preselection-review.md). / Use the [KAN-206 record](KAN-206-preselection-review.md) for human review of prefiltering, exceptions and the decision.

**ES** — Al preparar la versión para el ensayo, pegar el SHA candidato y los enlaces a CI y F1 para ese mismo SHA. Para cada fila, enlazar la evidencia ejecutada y registrar fecha, entorno, resultado y quién acepta. Si una prueba vive en un PR abierto, registrar el PR como pendiente de integración. Si falta evidencia del candidato, usar `NOT_RUN` y señalar quién debe obtenerla.

**EN** — For the rehearsal candidate, record the candidate SHA and link CI and F1 runs for that SHA. For each criterion, link the executed evidence and record date, environment, outcome and approver. Track tests from open PRs as pending integration. When candidate evidence is missing, record `NOT_RUN` and identify who will obtain it.

**ES** — La presencia de una prueba o informe en la rama de aceptación y su ejecución sobre el candidato se registran por separado. Una referencia histórica acredita únicamente la ejecución que identifica.

**EN** — Record the presence of a test or report on the acceptance branch separately from its execution on the candidate. A historical reference documents only the run it identifies.

| Evidencia / Evidence | Integración / Integration | Resultado en el candidato / Candidate result |
| --- | --- | --- |
| Segunda entrevista y reprogramación de jornada / Second interview and group-day rescheduling | [#309](https://github.com/EduGest-Platform/edugest-platform/pull/309) y/and [#319](https://github.com/EduGest-Platform/edugest-platform/pull/319) · Integrados en `dev` en `a8fd47c` / Merged into `dev` at `a8fd47c` | Pendiente para el candidato final / Pending on the final candidate. [F1 de integración / Integration F1](https://github.com/EduGest-Platform/edugest-platform/actions/runs/46170753308) · [Checks del commit integrado / Integrated commit checks](https://github.com/EduGest-Platform/edugest-platform/commit/a8fd47c0d19e37c290dba108fa96a60b425d7983/checks) |
| Alertas con revisión docente / Teacher-reviewed alerts | [#273](https://github.com/EduGest-Platform/edugest-platform/pull/273) · Integrado en `dev` en `bde178ed` / Merged into `dev` at `bde178ed` | Pendiente para el candidato final / Pending on the final candidate. Evidencia de integración / Integration evidence: [CI](https://github.com/EduGest-Platform/edugest-platform/actions/runs/46165747324) · [F1](https://github.com/EduGest-Platform/edugest-platform/actions/runs/46165747281) |
| Publicación de feedback / Feedback publication | [#274](https://github.com/EduGest-Platform/edugest-platform/pull/274) · `dev@7fcd99e` | Verificación del SHA candidato pendiente / Candidate SHA verification pending |
| Gate de seguridad / Security gate | [#308](https://github.com/EduGest-Platform/edugest-platform/pull/308) · `dev@0205006` | Pendiente de verificar el entorno autorizado / Authorized environment verification pending |
| Guion y ensayo / Checklist and rehearsal | [#310](https://github.com/EduGest-Platform/edugest-platform/pull/310) · Incluido en [#311](https://github.com/EduGest-Platform/edugest-platform/pull/311) / Included in #311 | Ensayo humano pendiente / Presenter rehearsal pending · [Acta / Record](KAN-221-demo-rehearsal.md) |
| Carga sintética y sus límites / Synthetic seed and its limits | [#312](https://github.com/EduGest-Platform/edugest-platform/pull/312) · Incluido en #311 / Included in #311 | Verificación del seed candidato pendiente / Candidate seed verification pending · [Informe / Report](KAN-79-synthetic-seed-coverage.md) |

### Integración de #425 en dev / #425 integration into dev

**ES** — El paquete [#425](https://github.com/EduGest-Platform/edugest-platform/pull/425) entró en `dev@f73a15b4d5eca37e57062bb507c6fbd31829d624` el 03/12/2026. Para ese push pasaron el [job API de CI](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47178660056/job/144511465366) (incluida la restauración sintética) y [F1 push a dev](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47178660038) (incluido el recorrido de entrevista). El resultado de un job no acredita el CI completo: consultar el [workflow CI del mismo push](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47178660056). Esta referencia no selecciona el candidato.

**EN** — The [#425 bundle](https://github.com/EduGest-Platform/edugest-platform/pull/425) reached `dev@f73a15b4d5eca37e57062bb507c6fbd31829d624` on 3 Dec 2026. The [API CI job](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47178660056/job/144511465366) passed, including synthetic restore, and [F1](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47178660038) passed, including the interview journey. A passing job does not establish full CI success; check the [CI workflow for the same push](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47178660056). This entry does not select a candidate.

| Pendiente / Still pending | Dónde registrarlo / Where to record it |
| --- | --- |
| SHA final y checks del mismo push / Final SHA and checks from the same push | [KAN-211](KAN-211-scope-freeze-proposal.md) y esta matriz / and this matrix |
| Ensayo humano en el entorno autorizado / Presenter rehearsal in the authorized environment | [Acta KAN-221](KAN-221-demo-rehearsal.md), con tiempos y resultado por etapa / with timings and stage outcomes |
| Aceptación de Producto y gate del entorno / Product acceptance and environment gate | [KAN-256](https://anasfady87-1789923749606.atlassian.net/browse/KAN-256) y/and [KAN-73](https://anasfady87-1789923749606.atlassian.net/browse/KAN-73) |

### Verificar CI y F1 en el SHA candidato / Verify CI and F1 on the candidate SHA

**ES** — Desde el repositorio, consultar las ejecuciones del SHA completo que se quiere aceptar. Usar ejecuciones de integración (`push` a `dev`) para evaluar ese candidato. Registrar el enlace de CI y el de F1 solo cuando ambos tengan el mismo `headSha` y hayan terminado en `success`. Un resultado de una rama hija sirve como evidencia de esa rama.

**EN** — From the repository, inspect runs for the full SHA under review. Use integration runs (`push` to `dev`) for that candidate. Record CI and F1 links when both show the same `headSha` and completed with `success`. A child branch run is evidence for that branch.

```sh
candidate='<full candidate SHA>'
for workflow in ci.yml e2e-f1.yml; do
  gh run list --workflow "$workflow" --branch dev --event push --commit "$candidate" --limit 1 \
    --json name,headSha,status,conclusion,url
done
```

**ES** — Si hay varias ejecuciones de un workflow para el mismo SHA, usa la más reciente. Una lista vacía indica que ese workflow no tiene una ejecución para el candidato.

**EN** — If a workflow has multiple runs for a SHA, use the latest one. An empty list means that workflow has no run for the candidate.

| Resultado / Result | Qué anotar en el acta / What to record |
| --- | --- |
| CI y F1 completados con éxito para el candidato / CI and F1 completed successfully for the candidate | Enlaces, SHA y entorno que ejecutó las comprobaciones. La aceptación humana se registra aparte. / Links, SHA and execution environment. Record human acceptance separately. |
| Ejecución pendiente o ausente / Pending or missing run | Identificar el workflow y conservar el resultado como pendiente o `NOT_RUN`. / Identify the workflow and keep the outcome pending or `NOT_RUN`. |
| Ejecución fallida o cancelada / Failed or cancelled run | Enlazar la ejecución y registrar el check bloqueante para ese SHA. / Link the run and record the blocking check for that SHA. |

### Disponibilidad de la evidencia hasta la defensa / Evidence availability through the defense

**ES** — En el CI en verde del SHA elegido, comprueba los resúmenes de web, API y restauración sintética. Registra el nombre, ID y caducidad de cada artefacto. Comprueba que el nombre lleva el SHA completo del candidato. La fecha de subida del primero no se deduce de cuándo terminó el workflow. F1 se acredita con su propia ejecución, no con los artefactos de CI.

**EN** — On the selected SHA's successful CI run, check the web, API and synthetic restore summaries. Record each artifact's name, ID and expiration, and verify that the name contains the candidate's full SHA. Do not infer the earliest upload from the workflow's completion time. F1 is documented by its own run, not by CI artifacts.

```sh
ci_run='<CI run ID for the candidate push on dev>'
gh api --paginate "repos/{owner}/{repo}/actions/runs/$ci_run/artifacts" \
  --jq '.artifacts[] | [.name, .id, .expired, .expires_at] | @tsv'
```

| Comprobación / Check | Acción / Action |
| --- | --- |
| Hay un artefacto ausente, caducado o de otro SHA / Artifact missing, expired or for a different SHA | Registra la evidencia como no disponible; no uses artefactos de otro SHA. / Record the evidence as unavailable; do not substitute a different SHA's artifacts. |
| La primera caducidad cae antes de acabar la defensa, o aún no hay hora confirmada / The earliest expiry precedes the end of the defense, or the time is unconfirmed | Antes de que caduque, conserva solo los resúmenes técnicos permitidos en el espacio del equipo autorizado. Registra enlaces, SHA de origen, ejecución y fecha de copia. Si no está autorizado, anota el bloqueo; no amplíes el acceso. / Before expiry, preserve only approved technical summaries in the authorized team space. Record links, source SHA, run and copy date. If unauthorized, record the blocker without broadening access. |
| Hay copia o evidencia disponible para todo el periodo / Evidence or approved copy covers the full window | Verifica que el equipo puede abrirla. La disponibilidad no sustituye el ensayo humano ni la validación del entorno. / Verify team access. Availability does not replace the human rehearsal or environment validation. |

**Estado / Status:** revisión técnica completada para esta base. La conformidad con el briefing y la aceptación de producto quedan para revisión de Elizabeth y Yohanna. / Technical reconciliation complete for this baseline. Elizabeth and Yohanna still need to review briefing conformance and product acceptance.

[Alcance y fechas / Scope and dates](KAN-211-scope-freeze-proposal.md) · [Plan de proyecto / Project plan](../../projectplan.md)
