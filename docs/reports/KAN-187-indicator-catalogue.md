# KAN-187 — Indicator catalogue and PostgreSQL evidence / Catálogo de indicadores y evidencia en PostgreSQL

Companion of [KAN-187-progress-overview.md](KAN-187-progress-overview.md), which holds the endpoint contract and privacy rules. This file lists each indicator and records the PostgreSQL run. It was checked against `dev@a8fd47c`; it does not approve any KPI target.

Complemento de [KAN-187-progress-overview.md](KAN-187-progress-overview.md), que recoge el contrato y la privacidad. Aquí se define cada indicador y se registra la ejecución en PostgreSQL. Se contrastó con `dev@a8fd47c`; no aprueba ningún objetivo de KPI.

All indicators come from `GET /api/v1/cohorts/{cohort_id}/progress-overview`. Common population: enrollments of the cohort except `baja_voluntaria`; finished enrollments stay.

Todos salen de esa ruta. Población común: matrículas de la cohorte salvo `baja_voluntaria`; las finalizadas permanecen.

## EN — Indicators

| Field | Definition | Unit and period | No data |
|---|---|---|---|
| `attendance.totals.enrollments` | Population size | Enrollments | `null` when suppressed |
| `attended_days` | Held-session fraction with status present or late | Learner-days (full day 1, half 0.5); inclusive attendance period | `0` when nothing was attended; `null` when suppressed |
| `late_days` | Subset of attended days with status late; never add it to attended | Learner-days | same |
| `justified_absence_days` / `unjustified_absence_days` | Recorded absences by justification | Learner-days | same |
| `unrecorded_days` | Held sessions with no record; not an absence | Learner-days | same |
| `attendance_rate` | `attended / (attended + justified + unjustified)`, 4 decimals | Ratio 0–1 | `null` when nothing is recorded |
| `submissions.assignments[].counts` | `on_time`, `late`, `pending`, `overdue` add up to the population; lateness uses the first submission against `due_at`; `reviewed` overlaps and is not added | Enrollments per published assignment, at `as_of` | `counts: null` when suppressed |
| `competencies.distribution[].counts` | Latest assessment per enrollment and competency: `level_1`, `level_2`, `level_3`, `not_assessed`; they add up to the population | Enrollments per competency of the assigned framework | No framework: `framework_version: null`, empty list |

Sessions after today in the cohort timezone are not held and are not counted.

Below `min_group_size`, every attendance total (including `enrollments`, the day sums and `attendance_rate`), every delivery and competency `counts` and each section `has_data` are `null` for every role. When not suppressed:

- Attendance without any record: day sums are `0` except `unrecorded_days`, `attendance_rate` is `null` and `has_data` is `false`.
- No published assignments: empty list and `has_data: false`. Published assignments without submissions: `has_data: true`, with pending or overdue counts.
- Framework without assessments: `has_data: false` and everyone under `not_assessed`.

Not covered: dropout risk indicators (separate work), the 70% administrative metric (`evals/automation/README.md`), historical snapshots, and any completion percentage or threshold.

## ES — Indicadores

| Campo | Definición | Unidad y periodo | Sin datos |
|---|---|---|---|
| `attendance.totals.enrollments` | Tamaño de la población | Matrículas | `null` si se suprime |
| `attended_days` | Fracción de sesiones celebradas con presente o retraso | Días-persona (día completo 1, media 0,5); periodo inclusivo | `0` si no se asistió; `null` si se suprime |
| `late_days` | Parte de lo asistido con retraso; no se suma a lo asistido | Días-persona | igual |
| `justified_absence_days` / `unjustified_absence_days` | Ausencias registradas según justificación | Días-persona | igual |
| `unrecorded_days` | Sesiones celebradas sin registro; no es ausencia | Días-persona | igual |
| `attendance_rate` | `asistido / (asistido + justificada + no justificada)`, 4 decimales | Proporción 0–1 | `null` si no hay registros |
| `submissions.assignments[].counts` | `on_time`, `late`, `pending`, `overdue` suman la población; el retraso compara la primera entrega con `due_at`; `reviewed` se solapa y no se suma | Matrículas por actividad publicada, a fecha `as_of` | `counts: null` si se suprime |
| `competencies.distribution[].counts` | Última evaluación por matrícula y competencia: niveles 1–3 y sin evaluar; suman la población | Matrículas por competencia del marco asignado | Sin marco: `framework_version: null`, lista vacía |

Las sesiones posteriores a hoy, en la zona horaria de la cohorte, no cuentan.

Por debajo de `min_group_size`, todos los totales de asistencia (también `enrollments`, las sumas de días y `attendance_rate`), los `counts` de entregas y competencias y el `has_data` de cada bloque son `null` para todos los roles. Sin supresión:

- Asistencia sin ningún registro: las sumas son `0` salvo `unrecorded_days`, `attendance_rate` es `null` y `has_data` es `false`.
- Sin actividades publicadas: lista vacía y `has_data: false`. Actividades publicadas sin entregas: `has_data: true`, con pendientes o vencidas.
- Marco sin evaluaciones: `has_data: false` y todas las matrículas en `not_assessed`.

Fuera de alcance: riesgo de abandono (trabajo aparte), métrica administrativa del 70 %, fotos históricas y cualquier porcentaje de avance o umbral.

## Evidence / Evidencia — 27/11/2026

Disposable PostgreSQL 16 with pgvector, synthetic data only, local Windows, Python 3.13. / PostgreSQL 16 desechable con pgvector, solo datos sintéticos, Windows local, Python 3.13.

| Command (from `api/`) | Result / Resultado |
|---|---|
| `pytest tests/test_progress_overview*.py` before this change / antes del cambio | 44 passed, including the 8 PostgreSQL cases the earlier report listed as not run / incluidos los 8 casos que constaban sin ejecutar |
| `pytest tests/test_progress_overview_definitions.py` | 3 passed |
| `pytest tests/test_academic_activation_journey.py tests/test_contract.py` | 6 passed |
| Injected fault: withdrawals counted again / Fallo inyectado: contar las bajas | The withdrawal test failed as expected; fault reverted / La prueba falló como se esperaba; revertido |
| `ruff check . --select E4,E7,E9,F` (0.17.6; CI pins 0.17.5) | passed |

The browser journey `e2e/cohort-overview.mjs` was not run locally; the `e2e-f1` workflow runs it. / El recorrido de navegador no se ejecutó en local; lo ejecuta el workflow `e2e-f1`.

## Open points / Puntos abiertos

- Product Owner acceptance of these definitions and client validation of KPIs. / Aceptación de la PO de estas definiciones y validación de KPIs por el cliente.
- Jira dependency PF2-AI-02 (risk) is not part of this overview. / La dependencia PF2-AI-02 (riesgo) no forma parte de este resumen.
- Cross-review by Anas. / Revisión cruzada de Anas.
