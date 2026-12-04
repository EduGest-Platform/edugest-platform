# KAN-156 · Contrato de decisión y lista de espera / Decision and waiting-list contract

## Contrato vigente a 03/12/2026 / Current contract as of 2026-12-03

Contrastado con / Checked against `dev@8b66801`. Las notas del 27–30/11 de abajo son históricas, incluida la afirmación de que la admisión crea la matrícula. / The 27–30 November notes below are historical, including the statement that admission creates an enrollment.

| Paso / Step | Comportamiento vigente / Current behavior | Evidencia / Evidence |
| --- | --- | --- |
| Evaluación y voto / Evaluation and vote | Cada votante puntúa de 1 a 5 todos los criterios activos de la convocatoria antes de votar. La puntuación no decide; la decisión la aplican los votos humanos con el quórum configurado. / Each voter scores all active call criteria from 1 to 5 before voting. Scores do not decide; the configured human quorum applies the decision. | [#405](https://github.com/EduGest-Platform/edugest-platform/pull/405) · [Pruebas de puntuación / Scoring tests](../../api/tests/test_selection_scoring.py) |
| Admisión definitiva / Definitive admission | Reserva una plaza y deja la aceptación pendiente; no crea `Enrollment`. / It reserves one place and leaves acceptance pending; it does not create an `Enrollment`. | [Decisión PO / PO decision](https://anasfady87-1789923749606.atlassian.net/browse/KAN-49?focusedCommentId=10534) · [#372](https://github.com/EduGest-Platform/edugest-platform/pull/372) |
| Aceptar plaza / Accept the place | Selección o Administración registra la aceptación; se crea una sola matrícula, con documentación pendiente, y se habilita el alta como coder. Repetir la aceptación no crea otra matrícula ni consume otra plaza. / Selection or Administration records acceptance; it creates a single enrollment with documentation pending and enables coder activation. Repeating acceptance does not create a second enrollment or take another place. | [Pruebas de aceptación / Acceptance tests](../../api/tests/test_place_acceptance.py) · [Recorrido F2 / F2 journey](../../e2e/f2-admission-enrollment.mjs) |
| Formalización documental / Documentary formalization | Requiere plaza aceptada, matrícula activa y documentación acreditada por Administración. La acreditación actúa sobre la misma matrícula. / Requires an accepted place, an active enrollment and documentation accredited by Administration. Accreditation acts on the same enrollment. | [#381](https://github.com/EduGest-Platform/edugest-platform/pull/381) |
| Lista de espera / Waiting list | Se calcula a partir de las etapas y decisiones; el orden es orientativo. Una promoción fuera de orden exige motivo, queda auditada y no es automática. / It is computed from stages and decisions; order is advisory. Out-of-order promotion requires a reason, is audited and is not automatic. | [Reglas de cupo / Capacity rules](KAN-147-decision-rules.md) · [Escenarios / Scenarios](KAN-163-acceptance-matrix.md) |

**Pendiente de revisión / Review pending:** David revisa KAN-156. El acceso académico mientras la documentación sigue pendiente es una decisión aparte en [KAN-49](https://anasfady87-1789923749606.atlassian.net/browse/KAN-49?focusedCommentId=10595); no se da por aceptado aquí. / David reviews KAN-156. Academic access while documentation is pending is a separate KAN-49 decision and is not recorded here as accepted.

> **Actualización 30/11/2026** — PR #344 está fusionado en `dev` (`03a8cf4`). Las menciones inferiores a código sin publicar o a esa condición son históricas. La lista de tablas y la cabecera Alembic `0026` describen las versiones inspeccionadas; `dev` añade `admission_withdrawal` y `call_places_change`, y su cabecera es `0027_merge_withdrawal_zoom`.
>
> **Update 2026-11-30** — PR #344 is merged into `dev` (`03a8cf4`). Mentions below of unpublished code or of that condition are historical. The table list and the Alembic head `0026` describe the inspected versions; `dev` adds `admission_withdrawal` and `call_places_change`, and its head is `0027_merge_withdrawal_zoom`.

Fecha / Date: 2026-11-27. Código revisado / Code reviewed: `dev@746f386` (`api/app/modules/selection/`, `contracts/openapi.json`). Datos sintéticos / Synthetic data only.

**ES** — El título habla de `AdmissionDecision` y `WaitlistEntry`. En el código son `SelectionDecision` y `WaitingListEntry`.

**EN** — The title says `AdmissionDecision` and `WaitlistEntry`. The code names them `SelectionDecision` and `WaitingListEntry`.

**Adenda PO 28/11/2026 / PO addendum:** Elizabeth confirmó que se crea `Enrollment` al admitir y se formaliza después mediante acreditación documental. Queda resuelta para este incremento la pregunta 2 del apartado histórico «Pendiente». La implementación recuperada de renuncia/baja de KAN-164 sigue sin publicar. / Elizabeth confirmed creation of `Enrollment` at admission and later documentary formalisation. This resolves question 2 in the historical Pending section for this increment. Recovered KAN-164 resignation/withdrawal code remains unpublished. [Detalle / Details](KAN-164-admission-withdrawal.md).

## Contrato / Contract (`/api/v1`)

| Operación / Operation | Respuestas documentadas / Documented responses |
|---|---|
| `POST /applications/{id}/selection-decisions` | 201, 202, 403, 404, 409, 422 |
| `GET /applications/{id}/selection-decisions` | 200, 403, 404, 422 |
| `GET /calls/{id}/selection-overview` | 200, 403, 404, 422 |
| `GET`, `PUT /calls/{id}/selection-policy` | 200, 403, 404, 422 |

- **201** — ES: decisión aplicada (`SelectionDecisionOut`, con sus votos). EN: decision applied, with its votes.
- **202** — ES: voto guardado, falta acuerdo (`SelectionPendingOut`; `state` es `pending` o `disagreement`). EN: vote stored, agreement still missing.
- **GET** — `SelectionDecisionList`: `items`, `quorum`, `pending_votes`.
- **Decisiones / Decisions** — `admitida`, `lista_espera`, `no_admitida`. Entrada / Input: `decision`, `reason`, `cohort_id`.

## Lista de espera / Waiting list

**ES** — `WaitingListEntry` (`application_id`, `codigo`, `position`, `since`, `is_next`) **se calcula** en `selection-overview`; no hay una tabla propia. Las tablas del módulo son `selection_decision`, `selection_approval` y `selection_appointment`. El orden es por entrada en la lista, y la API lo marca como no confirmado (`waiting_order_confirmed`). Nadie se promueve solo.

**EN** — `WaitingListEntry` is **computed** in `selection-overview`; it has no table of its own. Order is by entry into the list, flagged by the API as unconfirmed (`waiting_order_confirmed`). Nobody is promoted automatically.

## Validaciones / Validations

Ámbito de convocatoria, etapa de la candidatura, cohorte de la convocatoria, persona no matriculada ya en la cohorte, cupo, sin comprobación de identidad pendiente para admitir (409 `dossier_check_pending`), un voto abierto por persona y motivo obligatorio y acotado. Una admisión crea la matrícula en la misma transacción. / Call scope, application stage, cohort belongs to the call, person not already enrolled, capacity, no pending identity check when admitting (409 `dossier_check_pending`), one open vote per person, mandatory bounded reason. An admission creates the enrollment in the same transaction.

## Evidencia / Evidence

PostgreSQL 16.15 con pgvector, desechable y local; Python 3.13.15 (CI: 3.12). Sobre / On `dev@746f386`, **370 passed**: los archivos de prueba que mencionan un endpoint o modelo de selección, más solicitudes, matriz de permisos y contrato / every test file mentioning a selection endpoint or model, plus applications, RBAC matrix and contract. Incluye una prueba de KAN-175 aún en su propia rama / Includes a KAN-175 test still on its own branch. Principales / Main: `test_selection_decisions.py`, `test_selection_quorum.py`, `test_selection_vote_evidence.py`, `test_contract.py`.

No ejecutado / Not run: comprobación de que `src/shared/api/schema.gen.ts` está regenerado / freshness check of the generated TypeScript client.

## Decisiones de PO 28/11/2026 / PO decisions 2026-11-28

Responden a las cinco preguntas de abajo (histórico). / They answer the five questions below (historical).

**ES**

1. **Lista de espera calculada: aceptada para el MVP.** `WaitingListEntry` se calcula en cada lectura a partir de las etapas actuales y las decisiones registradas, así que no hay una lista aparte que sincronizar. Se persistirá solo si hace falta un orden almacenado.
2. **Admisión y matrícula en una transacción: aceptado.** La plaza se ocupa con la admisión definitiva (política del 22/11). El paso posterior de formalización documental (acreditar/revocar) actúa sobre esa matrícula y **no consume otra plaza**: lo demuestra `test_seat_acceptance_scenarios.py::test_scenario_2_*`.
3. **Orden de espera:** por entrada en la lista, como referencia. Se puede promover fuera de orden con motivo obligatorio; la auditoría marca `out_of_waiting_order`. `waiting_order_confirmed` sigue en `false` porque la fundación aún no ha confirmado el criterio: no se le atribuye aprobación.
4. **Liberación de plaza:** aceptada tal como la implementa #344 (una plaza, un aviso, nadie promovido), condicionada a que #344 se fusione. Matriz de pruebas: [KAN-163-acceptance-matrix.md](KAN-163-acceptance-matrix.md).
5. **Revisión cruzada de David:** pendiente. No cierra el ticket este documento.

**EN**

1. **Computed waiting list: accepted for the MVP.** `WaitingListEntry` is computed on each read from current application stages and recorded decisions, so there is no separate stored list to keep in sync. It will be stored only if a stored rank is needed.
2. **Admission and enrollment in one transaction: accepted.** The place is taken at definitive admission (22/11 policy). The later documentary formalisation (accredit/revoke) acts on that enrollment and **takes no second place**, proven by `test_seat_acceptance_scenarios.py::test_scenario_2_*`.
3. **Waiting order:** entry into the list, as a reference. Out-of-order promotion needs the mandatory reason; the audit flags `out_of_waiting_order`. `waiting_order_confirmed` stays `false` because the foundation has not confirmed the criterion; no approval is attributed to it.
4. **Place release:** accepted as #344 implements it (one place, one notice, nobody promoted), conditional on #344 being merged. Test matrix: [KAN-163-acceptance-matrix.md](KAN-163-acceptance-matrix.md).
5. **David's cross-review:** pending. This document does not close the ticket.

**Verificación de #344 / #344 check (2026-11-28):** contrato OpenAPI y esquema al día, una cabecera Alembic (`0026`), sin deriva, 188 pruebas relacionadas en PostgreSQL local. Sin cambios de contrato en este PR. / OpenAPI contract and schema reference current, one Alembic head, no drift, 188 related tests on local PostgreSQL. No contract change in this PR.

---

## Histórico: preguntas del 27/11 / Historical: 27/11 questions

## Pendiente de aceptación de PO / Awaiting PO acceptance

**ES**

1. ¿Vale una lista de espera calculada, o `WaitlistEntry` debe persistirse?
2. La política del 22/11 (KAN-147) dice que la plaza se ocupa al admitir y que la matrícula posterior no la consume otra vez. Hoy admisión y matrícula ocurren a la vez. ¿Es aceptable?
3. Criterio definitivo de orden de la lista de espera.
4. La liberación de plaza por renuncia o baja no está en `dev` (KAN-164).
5. Revisión cruzada de David.

**EN**

1. Is a computed waiting list acceptable, or must `WaitlistEntry` be persisted?
2. The 22/11 policy (KAN-147) says the place is taken at admission and a later enrollment does not take it again. Today admission and enrollment happen together. Is that acceptable?
3. Final ordering rule for the waiting list.
4. Releasing a place after resignation or withdrawal is not on `dev` (KAN-164).
5. Cross-review by David.

> **ES** — `746f386` tenía una sola cabecera Alembic (`0024_merge_heads`). El `dev` posterior (`933e0e9`) tiene dos; las corrige PR #296.
> **EN** — `746f386` had a single Alembic head (`0024_merge_heads`). The later `dev` (`933e0e9`) has two; PR #296 fixes them.
