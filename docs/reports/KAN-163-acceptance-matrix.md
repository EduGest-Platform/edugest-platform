# KAN-163 · Matriz de aceptación de plazas / Place acceptance matrix

> **Actualización 30/11/2026** — PR #344 está fusionado en `dev` (`03a8cf4`), así que la condición de no fusionar antes ya se cumple. La evidencia del 28/11 (cabecera `0026`, recuentos de pruebas) corresponde a la base indicada abajo; en `dev` la cabecera es `0027_merge_withdrawal_zoom`.
>
> **Update 2026-11-30** — PR #344 is merged into `dev` (`03a8cf4`), so the do-not-merge-before condition is met. The 28/11 evidence (head `0026`, test counts) belongs to the base stated below; on `dev` the head is `0027_merge_withdrawal_zoom`.

Fecha / Date: 2026-11-28 · Base: PR #344 (`fix/KAN-164-recovered-integration@464b98d`) sobre `dev@c1bfce0` · Datos sintéticos / Synthetic data only.

**ES** — Reconcilia los diez escenarios de aceptación del PO (comentario KAN-163 del 22/11) con las pruebas de `dev` (PR #95, #97/#98, #147, #298) y con la liberación de plazas de #344. Las pruebas de #298 (evidencia PostgreSQL) siguen vigentes; #344 añade las que antes faltaban. Tabla por escenario: prueba que lo demuestra.

**EN** — Reconciles the ten PO acceptance scenarios (KAN-163 comment of 22/11) with the `dev` tests (PR #95, #97/#98, #147, #298) and the place release from #344. The #298 PostgreSQL evidence stays valid; #344 adds what was missing.

| # | Escenario / Scenario | Prueba / Test (`api/tests/`) |
|---|---|---|
| 1 | Admisión de la última plaza / Last-seat admission | **Nueva / New** `test_seat_acceptance_scenarios.py::test_scenario_1_*`; `test_selection_decisions.py::test_admission_stops_when_the_places_of_the_call_are_taken` |
| 2 | La matrícula no consume otra plaza / Enrollment takes no second place | **Nueva / New** `test_scenario_2_*` (acreditar, revocar y acreditar: plazas sin cambio) |
| 3 | Renuncia antes de matricular libera una plaza / Pre-enrollment resignation releases one | `test_admission_withdrawal.py::test_exactly_one_place_is_released[resignation]`, `::test_resignation_before_formalisation_*` |
| 4 | Baja tras matricular libera una plaza / Post-enrollment withdrawal releases one | `::test_exactly_one_place_is_released[withdrawal]`, `::test_leaving_after_formalisation_*` |
| 5 | Repetir la renuncia no libera más / Repeated resignation releases none | **Nueva / New** `test_scenario_5_*` (ambas vías, con plazas nunca ocupadas para detectar doble liberación); `test_admission_withdrawal.py::test_a_repeated_request_returns_the_first_record_*`, `::test_simultaneous_requests_release_one_place_*` |
| 6 | Peticiones simultáneas por la última plaza / Concurrent requests for the last place | `test_selection_decisions.py::test_two_simultaneous_admissions_never_exceed_the_places`, `test_waitlist_last_place.py::*`, `test_admission_withdrawal.py::test_two_admissions_cannot_both_take_the_released_place` |
| 7 | Admitir tras liberar una plaza / Admission after a released place | **Nueva / New** `test_scenario_7_*` (desde lista de espera, una sola vez); `test_admission_withdrawal.py::test_exactly_one_place_is_released` |
| 8 | Admisión fuera del periodo autorizado rechazada / Admission outside the authorised period rejected | `test_seat_reuse.py::test_a_released_place_is_open_until_the_deadline_included`, `::test_extending_the_period_reopens_the_released_place` — **provisional**, ver límites / see limits |
| 9 | Renuncia no autorizada rechazada / Unauthorised resignation rejected | `test_admission_withdrawal.py::test_profiles_without_permission_change_nothing`, `::test_another_scope_is_denied_even_after_the_record_exists`, `::test_staff_cannot_record_their_own_admission`, `::test_a_session_is_required` |
| 10 | El historial sobrevive a la baja / History survives the withdrawal | **Nueva / New** `test_scenario_10_*`; `test_admission_withdrawal.py::test_after_resigning_the_applicant_still_sees_the_applied_decision`, `::test_leaving_ends_academic_access_without_deleting_the_enrollment` |

## Evidencia / Evidence (2026-11-28)

PostgreSQL 16 + pgvector local y desechable; Python 3.13 (CI usa 3.12). / Disposable local PostgreSQL 16 + pgvector.

- Nuevas / New: `test_seat_acceptance_scenarios.py` — **8 passed** (escenarios 5, 7 y 10 parametrizados: renuncia y baja).
- Relacionadas de #344 y `dev` / Related: `test_admission_withdrawal*.py`, `test_call_places.py`, `test_seat_reuse.py`, `test_selection_decisions.py`, `test_selection_quorum.py`, `test_final_quorum_transaction.py`, `test_waitlist_last_place.py` — **188 passed**.
- Mutaciones / Mutations: ignorar la baja al contar plazas ocupadas, y liberar dos plazas por salida, hacen fallar las pruebas nuevas (5 y 7; 5). / Ignoring the withdrawal when counting occupied places, and releasing two places per departure, each make the new tests fail.
- `alembic heads` = `0026_admission_withdrawal` (una cabecera / one head); `alembic check` sin deriva / no drift; downgrade −1 y upgrade; `export_openapi --check`, `export_schema_reference --check`, `ruff`, `tsc`, `pnpm test` (190): PASS.
- **No ejecutado / Not run:** suite completa de la API en esta rama, E2E, CI publicado. / Full API suite on this branch, E2E, published CI.

## Límites / Limits

**ES**

- Escenario 8: la «ventana autorizada» es la de #344 (3 meses tras el inicio de la cohorte, solo para plazas liberadas, provisional para el MVP sintético). La regla de ingreso fuera de plazo sigue **pendiente de Melissa**; no se le atribuye aprobación.
- Las pruebas de este PR dependen del código de #344: no deben fusionarse antes de #344.
- La concurrencia real se prueba con hilos contra PostgreSQL local; no sustituye una prueba de carga.

**EN**

- Scenario 8: the "authorised window" is the one in #344 (3 months after the cohort start, released places only, provisional for the synthetic MVP). The late-intake rule is still **pending from Melissa**; no approval is attributed to her.
- These tests depend on the #344 code: do not merge before #344.
- Real concurrency is exercised with threads against local PostgreSQL; it is not a load test.
