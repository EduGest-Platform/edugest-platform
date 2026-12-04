# KAN-79 · Cobertura del seed sintético / Synthetic seed coverage

**Base / Baseline:** `dev@67357d0`, 28/11/2026. **Responsable / Owner:** Yohanna. **Revisión / Reviewer:** Elizabeth.

## Ejecución verificada / Verified run

**ES** — Se ejecutaron `alembic upgrade head` y dos cargas normales con `python -m app.seed` en PostgreSQL 16 desechable. La segunda carga encontró los datos ya presentes. Las suites de integridad del seed base y académico pasaron **18 pruebas** en esa ejecución. La comprobación utilizó recuentos agregados de la primera carga, sin exportar expedientes ni credenciales.

**EN** — Ran `alembic upgrade head` and two standard `python -m app.seed` loads on disposable PostgreSQL 16. The second load found the fixtures already present. The base and academic seed integrity suites passed **18 tests**. The inventory used aggregate counts from the initial load.

| Criterio / Criterion | Observado / Observed | Límite / Limit |
| --- | --- | --- |
| Convocatorias, cohortes y perfiles / Calls, cohorts and profiles | 100 candidaturas en 2 convocatorias. 20 matrículas en 2 cohortes con datos académicos. Las fichas de demo cubren cinco roles internos y los estados aspirante y coder. / 100 applications across 2 calls. 20 enrollments across 2 cohorts with academic records. Demo accounts cover five staff roles plus applicant and learner states. | Aspirante y coder se derivan del ciclo de vida. / Applicant and learner are lifecycle states. |
| Estados y procedencia / Stages and origin | Ocho etapas persistidas. Las 100 candidaturas precargadas tienen origen `formulario`. / Eight persisted stages. All 100 seeded applications have the `formulario` origin. | Faltan ejemplos precargados de otros orígenes. La entrada manual se prueba por separado. / The baseline lacks seeded examples from other origins. Manual intake has separate coverage. |
| Asistencia y competencias / Attendance and competencies | 52 medias jornadas, 230 presencias, 6 faltas justificadas, 4 sin justificar y competencias C1–C10. / 52 half-days, 230 present records, 6 excused and 4 unexcused absences, and competencies C1–C10. | La carga base carece de sesiones de jornada completa. La suite académica verifica que una jornada completa preexistente se conserva al reejecutar la carga. / The baseline lacks full-day sessions. The academic suite checks preservation of an existing full-day session on rerun. |
| Analítica, métrica y ML / Analytics, metric and ML | La analítica consulta registros PostgreSQL. El evaluador del 70 % usa ocurrencias elegibles con catálogo explícito. El baseline de abandono usa sus propios escenarios sintéticos. / Analytics reads PostgreSQL records. The 70% evaluator needs eligible task occurrences and an explicit catalogue. Dropout evaluation uses separate synthetic scenarios. | Las 100 candidaturas precargadas solo acreditan volumen del seed. La alineación de variables, periodos y recuentos con los escenarios de ML queda por revisar. / The 100 seeded applications establish dataset size. Alignment of variables, periods and counts with ML scenarios is pending. |

## Prueba de recarga frente al seed compartido / Rerun test versus the shared seed

**ES** — En [#423](https://github.com/EduGest-Platform/edugest-platform/pull/423), la suite de API de [CI en `89a38d8b`](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47168504304) pasó en PostgreSQL desechable. La [regresión](https://github.com/EduGest-Platform/edugest-platform/blob/89a38d8b71562791ec5d5e9da8a03b3b3ace8f24/api/tests/test_seed_base_integrity.py) carga el seed, crea los casos por API y vuelve a cargarlo para verificar que conserva sus identificadores y valores. El 03/12/2026, #423 llegó a `dev` a través de [#425](https://github.com/EduGest-Platform/edugest-platform/pull/425), en `f73a15b4d5eca37e57062bb507c6fbd31829d624`. La [regresión integrada](https://github.com/EduGest-Platform/edugest-platform/blob/f73a15b4d5eca37e57062bb507c6fbd31829d624/api/tests/test_seed_base_integrity.py) está incluida en la suite del [job API de CI](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47178660056/job/144511465366), que pasó en el push a ese SHA.

**EN** — The [#423](https://github.com/EduGest-Platform/edugest-platform/pull/423) [API CI run at `89a38d8b`](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47168504304) passed on disposable PostgreSQL. The regression loads the seed, creates the cases through the API, and reloads the seed to verify that their IDs and values survive. On 3 Dec 2026, #423 reached `dev` through [#425](https://github.com/EduGest-Platform/edugest-platform/pull/425), at `f73a15b4d5eca37e57062bb507c6fbd31829d624`. The [integrated regression](https://github.com/EduGest-Platform/edugest-platform/blob/f73a15b4d5eca37e57062bb507c6fbd31829d624/api/tests/test_seed_base_integrity.py) is part of the [successful API CI job](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47178660056/job/144511465366) for that push.

| Criterio / Criterion | Verificado en la prueba aislada / Verified in the isolated test | Seed compartido / Shared seed |
| --- | --- | --- |
| Canales de entrada / Intake channels | Cinco altas manuales de orígenes distintos sobreviven a la recarga. / Five manual intake records with distinct origins survive the rerun. | No añade ejemplos precargados de otros canales. / No new preloaded examples for other channels. |
| Retirada / Withdrawal | Una retirada expresa antes de la admisión conserva su etapa. / An explicit pre-admission withdrawal keeps its stage. | No añade una retirada precargada. / No preloaded withdrawal is added. |
| Jornada completa / Full-day attendance | Se conservan una sesión de peso 1, su matrícula y el registro de asistencia. / A full-weight session, its enrolment and attendance record survive. | No añade una jornada completa precargada. / No preloaded full-day session is added. |

**Decisión pendiente / Pending decision:** Producto debe confirmar si basta la cobertura aislada o si exige incorporar esos ejemplos al seed compartido ([auditoría KAN-79](https://anasfady87-1789923749606.atlassian.net/browse/KAN-79?focusedCommentId=10519)). La prueba no verifica alineación con ML ni convierte el volumen del seed en casos elegibles para la métrica. / Product must confirm whether isolated coverage is sufficient or whether these examples must be part of the shared seed. This test does not verify ML alignment or establish metric eligibility.

## Reproducir / Reproduce

**ES** — Configurar `GISTAR_DATABASE_URL` y `GISTAR_TEST_DATABASE_URL` para que apunten a la misma base PostgreSQL desechable nueva. Cargar el dataset dos veces, tomar los recuentos y ejecutar las suites.

**EN** — Point both `GISTAR_DATABASE_URL` and `GISTAR_TEST_DATABASE_URL` to the same fresh disposable PostgreSQL database. Load the dataset twice, capture the counts, and run the suites.

```sh
cd api
alembic upgrade head
python -m app.seed
# Capture aggregate counts below.
python -m app.seed
# Capture the counts again and compare before running pytest.
python -m pytest tests/test_seed_base_integrity.py tests/test_seed_academic.py
```

### Recuentos agregados / Aggregate counts

**ES** — Ejecutar estas consultas en la misma base desechable después de cada carga y antes de pytest. Guardar solo los recuentos y comparar las dos salidas. Así se comprueba que la segunda carga mantiene la distribución por origen, etapa, turno y estado de asistencia.

**EN** — Run these queries in the same disposable database after each load and before pytest. Save only the counts and compare the two outputs. This checks that the second load preserves the distribution of application origins and stages, session shifts, and attendance statuses.

```sql
BEGIN READ ONLY;
SELECT origin_channel, stage, count(*)
  FROM application GROUP BY origin_channel, stage ORDER BY origin_channel, stage;
SELECT shift, duration_fraction, count(*)
  FROM attendance_session GROUP BY shift, duration_fraction ORDER BY shift, duration_fraction;
SELECT status, justification, count(*)
  FROM attendance_record GROUP BY status, justification ORDER BY status, justification;
COMMIT;
```

**Resultado / Result:** Las dos ejecuciones devolvieron los mismos recuentos por categoría. / Both loads produced the same counts by category.

**Pendiente / Pending:** acordar con Producto qué ejemplos adicionales deben pasar a la carga compartida y revisar la coherencia entre escenarios. / Agree which additional examples belong in the shared baseline and review cross-scenario consistency.

[Integridad del seed / Seed integrity](KAN-131-seed-base-integrity.md) · [Evaluador de automatización / Automation evaluator](../../evals/automation/README.md) · [Baseline ML](../../ml/README.md)
