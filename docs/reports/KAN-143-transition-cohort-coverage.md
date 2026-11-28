# KAN-143 · Transitions and unauthorised cohorts / Transiciones y cohortes no autorizadas

PF2-ADM-01-T04 · Owner: Elizabeth · Cross-review: Yohanna (pending) · Tested on `dev@7fcd99e`; branch synced to `dev@c1bfce0` (no change in `api/` or the seed between them) · 28 November 2026.

**ES:** solo se añaden pruebas y este informe. No cambia código de producto, contrato, esquema ni migraciones. Datos sintéticos.

**EN:** this change adds tests and this report only. No product code, contract, schema or migration change. Synthetic data.

## What was already covered / Lo que ya estaba cubierto

| Area / Área | Existing tests / Pruebas existentes |
|---|---|
| Pre-selection permissions by role and scope, silence rules, concurrency, rollback / Permisos, silencio, concurrencia, rollback | `test_preselection_closure.py` |
| Only the call's staff advance an application / Solo el equipo de la convocatoria avanza | `test_preselection_review_journey.py` (PR #235) |
| Role matrix and scoped list / Matriz de roles y lista acotada | `test_rbac_matrix.py`, `test_application_pagination.py`, `test_recruitment_inbox.py` |
| Client cannot forge a stage-change event / No se falsifica un cambio de etapa | `test_crm_audit.py` |
| Cohort revocation in attendance and competencies / Revocación en asistencia y competencias | `test_live_academic_scope.py` |

## What this change adds / Lo que se añade

File / Archivo: `api/tests/test_transition_cohort_boundaries.py` (61 test cases).

| Cases | EN | ES |
|---|---|---|
| 1 + 36 | All 9 stages against all 4 decisions, written by hand; a new stage or decision fails the suite until classified. Allowed cells check stage, decision, CRM entry and audit row; refused cells change nothing. Many cells repeat earlier assertions. New ones include both silence decisions from `enviada`, `admitida`, `lista_espera`, `no_admitida` and `retirada` | Las 9 etapas contra las 4 decisiones; una etapa o decisión nueva obliga a clasificarla. Varias celdas repiten comprobaciones previas |
| 2 | Revoking a teacher's cohort closes pre-selection reads and decisions on the same session; the other cohort keeps working; an unassigned call of the same program stays closed | Revocar una cohorte cierra lectura y decisión en la misma sesión; la otra cohorte sigue |
| 2 | Cohort scope never opens the dossier, list, inbox or reminders | El ámbito de cohorte no abre expediente, lista, bandeja ni recordatorios |
| 1 | A teacher in scope cannot read or take the admission decision, nor change policies | El docente dentro de ámbito no decide la admisión ni cambia políticas |
| 1 | A call scope does not reach another call of the same program | El ámbito de convocatoria no alcanza otra del mismo programa |
| 18 | Filtering the board by stage never lists or counts foreign applications (captación by program, selección by call) | Filtrar por etapa no lista ni cuenta expedientes ajenos |

## Evidence / Evidencia

Local run: Windows, Python 3.12, disposable PostgreSQL 16 with pgvector on `127.0.0.1`, random password.
Ejecución local con PostgreSQL desechable y contraseña aleatoria.

| Check / Comprobación | Result / Resultado |
|---|---|
| `pytest` on `7fcd99e`: new file + `test_preselection_closure`, `test_preselection_review_journey`, `test_rbac_matrix`, `test_application_pagination`, `test_recruitment_inbox`, `test_teaching_team` | **PASS** — 228 passed (61 + 112 + 4 + 29 + 8 + 3 + 11) |
| New file again after the final docstring edit / Archivo nuevo tras el último cambio de texto | **PASS** — 61 passed |
| `ruff==0.17.5 check --select E4,E7,E9,F` on the new file | **PASS** |
| Full API suite, web, E2E / Batería completa, web, E2E | **NOT_RUN** locally; CI runs on the PR / se ejecutan en la CI del PR |
| `dev@7fcd99e` CI and F1 E2E (baseline, without this change) | **PASS** (GitHub Actions) |

### Do the new tests catch real breakage? / ¿Detectan fallos reales?

Each rule was broken on purpose in a disposable copy of `api/`. Control without changes: all selected tests passed.
Cada regla se rompió a propósito en una copia desechable. Control sin cambios: todo en verde.

| Deliberate defect / Defecto provocado | New tests / Nuevas | Earlier tests compared / Anteriores comparadas |
|---|---|---|
| M1 · silence decision accepted on a withdrawn application | 2 failed, 10 passed | 19 passed (subset of `test_preselection_closure`) |
| M2 · a call grant widened to the whole program in the list | 1 failed | 5 passed (list tests of `test_rbac_matrix`) |
| M3 · teacher role gains `applications.read` and `applications.crm` | 2 failed | 5 passed (teacher/no-access tests of `test_rbac_matrix`) |
| M4 · teacher role gains the admission decision | 1 failed | 8 passed (`other_profiles_cannot` in `test_selection_decisions`) |

**Limit / Límite:** only the listed earlier tests were compared; another test elsewhere could also catch a defect. The mutations were run before the final docstring-only edit.
Solo se compararon las pruebas indicadas. Las mutaciones se ejecutaron antes del último cambio, que fue solo de texto.

### Review before publishing / Revisión previa

QA and security agents plus `/code-review high`. This is automated review and **does not replace the human cross-review**. Architecture review skipped: no API or schema change.
Revisión automática; **no sustituye la revisión cruzada humana**.

Fixed / Corregido: the board test missed a call-to-program widening; the cohort dossier test did not prove its claim; allowed transitions did not check CRM or audit rows; two missing negative cases; two inaccurate docstrings.

## Open points for the PO / Puntos abiertos para la PO

These are not changed or locked in by this ticket, except where noted. / No se cambian aquí.

1. **KAN-44: «otras transiciones devuelven 422».** The API answers **409** with a plain message and a stable code for a refused transition; 422 is only for invalid input. The tests record the current 409. Align the story text or the API. / La API responde 409; hay que ajustar el texto de la historia o la API.
2. **KAN-44: «Coordinación puede leer los expedientes de su ámbito».** `coordinacion` has no `applications.read` and gets 403, as `test_rbac_matrix.py` asserts; KAN-275 states intake without reading dossiers. This criterion is **not met** today. / Este criterio hoy **no se cumple**.
3. **Withdrawal from `lista_espera`.** The new table records the current 409. KAN-119 listed it as undecided; no later decision was found (search not exhaustive). / La tabla fija el 409 actual; confirmar.

**ES:** otras observaciones de la revisión se siguen en Jira (KAN-143).

**EN:** other review observations are tracked in Jira (KAN-143).

## Reproduce / Reproducir

From `api/`, with `GISTAR_TEST_DATABASE_URL` pointing to a **disposable** database (tests empty it):

```bash
pytest tests/test_transition_cohort_boundaries.py tests/test_preselection_closure.py \
  tests/test_preselection_review_journey.py tests/test_rbac_matrix.py \
  tests/test_application_pagination.py tests/test_recruitment_inbox.py tests/test_teaching_team.py
```
