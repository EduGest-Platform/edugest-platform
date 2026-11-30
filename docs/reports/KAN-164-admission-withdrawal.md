# KAN-164 — Resignation and voluntary withdrawal / Renuncia y baja voluntaria

Status / Estado: API implemented; **no web screen** to record a departure. Database migration / Migración: `0026_admission_withdrawal`.
Reviewer / Revisión: David.

**EN:** After Zoom landed on `dev`, `0027_merge_withdrawal_zoom` joined the two migration histories. The tests scope rollback to the withdrawal branch with `0026_admission_withdrawal@0025_merge_staff_history_head` and verify that the Zoom revision and tables remain.

**ES:** Tras la integración de Zoom en `dev`, `0027_merge_withdrawal_zoom` unió los dos historiales de migración. Las pruebas limitan la reversión a la rama de bajas con `0026_admission_withdrawal@0025_merge_staff_history_head` y verifican que la revisión y las tablas de Zoom se conservan.

## Local verification / Verificación local — 2026-11-28

**EN:** `VERIFIED_RUNNING` for the checks below on the recovered original implementation (`7e85d69` plus its working changes), locally integrated with `dev@7fcd99e`. The original checkout was preserved; this is a prepared merge with no new commit or publication. These results do not complete David's cross-review, the full API suite, browser acceptance or release approval.

**ES:** `VERIFIED_RUNNING` para las comprobaciones siguientes sobre la implementación original recuperada (`7e85d69` y sus cambios locales), integrada localmente con `dev@7fcd99e`. La copia original se conservó; el merge está preparado, sin commit nuevo ni publicación. Esta evidencia no sustituye la revisión de David, la suite completa de API, aceptación en navegador ni aprobación de entrega.

| Check / Comprobación | Actual result / Resultado real |
|---|---|
| PostgreSQL 16.15 + pgvector, disposable synthetic database / BD sintética desechable | PASS: **315 API tests**, 0 failures/errors, 20 files listed below / 20 archivos indicados abajo |
| Migration guard and roundtrip repeated separately / Protección y reversión repetidas aparte | PASS: **4 tests**; `alembic check`: no new upgrade operations detected / sin cambios de esquema pendientes |
| `alembic heads` | PASS: only / solo `0026_admission_withdrawal (head)`; parent / padre `0025_merge_staff_history_head` |
| TypeScript / build / Vitest | PASS: typecheck, local build, **190 tests in 33 files** / build local y 190 pruebas en 33 archivos |
| `ruff check api --select E4,E7,E9,F` | PASS |
| OpenAPI / schema reference checks | PASS: generated contract/client/reference synchronized; reference check does not inspect a database / contrato, cliente y referencia sincronizados; la referencia no inspecciona BD |
| Real local HTTP / HTTP local real | PASS: F2 repeated without duplicate enrollment/attendance; scoped teacher resignation and accredited-enrollment withdrawal, 401/403, one place and notice, history and repeated request / F2 repetido, renuncia y baja desde docente, sin duplicados |
| Cleanup / Limpieza | PASS: temporary API processes and PostgreSQL containers removed / procesos API y contenedores temporales eliminados |
| Full API suite / browser departure screen / new-head CI | NOT_RUN; no departure screen exists and no new head was published / suite completa, pantalla de salida y CI de un HEAD nuevo no ejecutados; no se ha publicado |

**Reproduce only against an owned disposable synthetic database / Reproducir solo contra una BD sintética desechable propia.** Configure `GISTAR_TEST_DATABASE_URL` as documented in `commands.md`; fixtures clear their database. From `api` / desde `api`:

```sh
python -m pytest -o addopts= -q \
  tests/test_admission_withdrawal.py tests/test_seat_reuse.py tests/test_call_places.py \
  tests/test_admission_withdrawal_migration.py tests/test_selection_decisions.py \
  tests/test_selection_quorum.py tests/test_own_selection_outcome.py \
  tests/test_admission_outcome_journeys.py tests/test_waitlist_last_place.py \
  tests/test_academic_activation_journey.py tests/test_attendance.py \
  tests/test_competencies.py tests/test_submissions.py tests/test_feedback_drafts.py \
  tests/test_enrollment_documentation_accreditation.py tests/test_enrollment_documentation_security.py \
  tests/test_staff_access_revocation.py tests/test_risk_review.py \
  tests/test_contract.py tests/test_data_dictionary_drift.py
```

**EN:** The approved three-month rule is provisional for the synthetic MVP, not foundation approval or permission to deploy. Capacity remains per call, as in the recovered implementation. There is no web operation for recording departures or changing places/reuse periods.

**ES:** Los tres meses están aprobados provisionalmente para el MVP sintético; no son confirmación de la fundación ni autorización de despliegue. El cupo sigue siendo por convocatoria. No hay operación web para registrar salidas o cambiar plazas/plazos.

## Español

### Decisiones de la PO

| Fecha | Decisión |
|---|---|
| 22/11/2026 | La admisión definitiva ocupa la plaza. La renuncia y la baja liberan exactamente una, conservan el historial, avisan al equipo y nunca promocionan a nadie |
| 26/11/2026 | La admisión sigue creando la matrícula. La matrícula está formalizada si su documentación se acreditó alguna vez, aunque se revoque después |
| 26/11/2026 | La registran selección, coordinación, docentes de la cohorte y administración, en su ámbito. Basta una persona. Nadie registra su propia salida |
| 27/11/2026 | Los docentes registran la salida desde la matrícula, solo en sus cohortes y sin acceso al expediente |
| 27/11/2026 | No se registran evaluaciones de competencias ni entregas nuevas de una persona dada de baja. El motivo sigue visible para quien tiene permiso de registrar la salida en ese ámbito |
| 27/11/2026 | Tampoco se genera, edita ni aprueba feedback de una persona dada de baja. Lo existente se conserva |
| 27/11/2026 | El número de plazas de una convocatoria se puede cambiar, también con la cohorte en marcha, por captación, selección, coordinación o administración: una persona, con motivo y auditado. No baja de las ocupadas; las plazas añadidas son nuevas, sin plazo; no se promociona a nadie |
| 26/11/2026 | Una plaza liberada se puede ocupar hasta 3 meses después del inicio de la cohorte (por defecto). Captación, selección, coordinación o administración cambian el plazo de su convocatoria; basta una persona |

La fundación (Melissa) **no ha confirmado** la regla del plazo. El 28/11/2026 Elizabeth aprobó provisionalmente los tres meses para el **MVP sintético**, sin atribuir aprobación a la fundación. En la misma revisión confirmó que sigue vigente crear `Enrollment` al admitir y formalizarlo después mediante acreditación documental; esta decisión sustituye para este incremento la separación propuesta en D2 del 22/11.

### Qué ocurre

| | Renuncia (matrícula sin formalizar) | Baja (formalizada alguna vez) |
|---|---|---|
| Candidatura | `retirada` | sigue `admitida` |
| Matrícula | `baja_voluntaria` | `baja_voluntaria` |
| Plaza | se libera una | se libera una |
| Historial | se conservan decisión, votos, matrícula, CRM y registros académicos | igual |

El servidor decide el tipo; el cliente solo envía el motivo.

### API

| Ruta | Permiso | Respuestas |
|---|---|---|
| `POST /api/v1/applications/{id}/admission-withdrawals` | `admissions.withdraw` | 201 nueva · 200 ya registrada (devuelve la primera) · 403 · 404 · 409 `withdrawal_needs_admission` o `enrollment_not_active` · 422 |
| `POST /api/v1/enrollments/{id}/admission-withdrawals` | `admissions.withdraw` | la misma operación desde la matrícula, para docentes; la respuesta no incluye `application_id`; 404 `enrollment_not_found` |
| `GET` y `PUT /api/v1/calls/{call_id}/places` | `calls.places.configure` | plazas, libres, historial con motivo; `PUT` exige `expected_version` · 409 `places_below_occupied` o `places_changed_meanwhile` |
| `GET` y `PUT /api/v1/calls/{call_id}/seat-reuse-policy` | `selection.seat_reuse.configure` | 0 a 24 meses; 3 por defecto |
| `GET /api/v1/calls/{call_id}/selection-overview` | `selection.read` | añade `occupied`, `seat_reuse_months` y `vacancies` |

El resumen de selección sigue contando en `admitted` las candidaturas en etapa `admitida`; las plazas libres salen de `occupied`.

### Reglas

- **Una sola vez:** hay como máximo un registro por candidatura (restricción única). Las peticiones repetidas o simultáneas no cambian la salida ni crean otro aviso. Una repetición devuelve el motivo guardado, así que deja un evento de auditoría `admission.withdrawal_viewed`.
- **Registros académicos:** antes de guardar un primer registro de asistencia, una entrega (nueva o reentrega) o una evaluación, se relee la matrícula con bloqueo. Con la matrícula en `baja_voluntaria`, entregas y evaluaciones responden 409 `enrollment_withdrawn` (la entrega propia responde 403, como antes; si coincide con la salida en curso puede recibir el 409). La corrección de asistencia y la revisión de una entrega anterior siguen permitidas. Las matrículas `finalizada` no cambian de comportamiento en entregas y evaluaciones.
- **Concurrencia:** se bloquean candidatura y convocatoria, como en la admisión, y después la matrícula, en el mismo orden que la acreditación documental.
- **Atomicidad:** estado, registro, CRM y auditoría se guardan en una transacción.
- **Privacidad:** el motivo se guarda solo en `admission_withdrawal`. El CRM usa texto fijo y la auditoría no lleva texto libre.
- **Plazo:** primero se ocupan las plazas que nunca se han cubierto. El plazo solo limita una admisión que necesita una plaza liberada. Se cuenta en meses naturales desde el inicio de la cohorte **en la que entra la nueva persona**, en la zona horaria de esa cohorte, e incluye el último día. Con 0 meses termina el día de inicio.
- **Feedback:** generar, editar o aprobar un borrador de una matrícula de baja responde 409 `enrollment_withdrawn`. Los borradores existentes se conservan.
- **Catálogo público:** muestra las plazas de la convocatoria, así que un cambio se ve al momento, sin paso de publicación y sin cambiar `publication_version`.
- **Plazas liberadas:** la convocatoria guarda en `released_places_open` cuántas siguen vacantes. Una salida suma una; una admisión resta una solo cuando ya no quedan plazas nunca cubiertas. Al reducir plazas se quitan primero las liberadas.
- **Aviso:** es la lista `vacancies` del resumen de selección. No se envían correos. Solo lo ve quien tiene `selection.read`.

### Límites y pendientes

- No hay pantalla web para cambiar el número de plazas.
- No hay pantalla web para registrar la salida, ver los avisos ni cambiar el plazo.
- No hay readmisión ni corrección de una salida registrada.
- Una matrícula sin candidatura vinculada (datos del seed) no se puede dar de baja por esta ruta.
- Una persona con actividad académica pero sin documentación acreditada cuenta como renuncia. Su historial se conserva.
- El permiso docente se aplica a su ámbito: un docente asignado a un programa o convocatoria lo tiene sobre todas sus cohortes.
- El resumen de asistencia no muestra las matrículas dadas de baja; sus registros se conservan.
- Con varias cohortes en una convocatoria, las plazas se cuentan por convocatoria y el plazo por la cohorte de destino.

### Migración `0026_admission_withdrawal` (después de `0025_merge_staff_history_head`)

- Añade `call.seat_reuse_months` (entero, no nulo, 3 por defecto, de 0 a 24), `call.released_places_open` (0 por defecto) y las tablas `admission_withdrawal` y `call_places_change`.
- Antes de aplicarla, contar las matrículas vinculadas que ya estén en `baja_voluntaria`: quedan como plazas libres sin plazo ni aviso. No se inventan registros.
- Bajar de versión pierde motivos y avisos: el `downgrade` se niega si hay salidas, cambios de plazas o plazos distintos de 3.

## English

### PO decisions

| Date | Decision |
|---|---|
| 2026-11-22 | Definitive admission takes the place. Resignation and withdrawal release exactly one, keep the history, notify the team and never promote anybody |
| 2026-11-26 | Admission still creates the enrollment. An enrollment is formalised once its documentation has been accredited at least once, even if revoked later |
| 2026-11-26 | Selection, coordination, teachers of the cohort and administration record it, within their scope. One person is enough. Nobody records their own departure |
| 2026-11-27 | Teachers record the departure from the enrollment, only in their cohorts and with no access to the application |
| 2026-11-27 | No new competency assessments or submissions are recorded for a withdrawn person. The reason stays visible to whoever may record the departure in that scope |
| 2026-11-27 | No feedback is generated, edited or approved for a withdrawn person either. What exists is kept |
| 2026-11-27 | The number of places of a call may be changed, also while the cohort is running, by captación, selection, coordination or administration: one person, with a reason, audited. It never goes below the occupied places; added places are new, with no deadline; nobody is promoted |
| 2026-11-26 | A released place may be filled until 3 months after the cohort starts (default). Captación, selection, coordination or administration change the period of their call; one person is enough |

The foundation (Melissa) has **not confirmed** the period rule. On 2026-11-28 Elizabeth provisionally approved three months for the **synthetic MVP**, without claiming foundation approval. She also confirmed that admission still creates `Enrollment` and documentary accreditation formalises it later; for this increment that decision supersedes the separate operation proposed by D2 on 22 November.

### What happens

| | Resignation (never formalised) | Withdrawal (formalised at least once) |
|---|---|---|
| Application | `retirada` | stays `admitida` |
| Enrollment | `baja_voluntaria` | `baja_voluntaria` |
| Place | one is released | one is released |
| History | decision, votes, enrollment, CRM and academic records are kept | same |

The server decides the kind; the client only sends the reason.

### API

| Route | Permission | Responses |
|---|---|---|
| `POST /api/v1/applications/{id}/admission-withdrawals` | `admissions.withdraw` | 201 new · 200 already recorded (returns the first one) · 403 · 404 · 409 `withdrawal_needs_admission` or `enrollment_not_active` · 422 |
| `POST /api/v1/enrollments/{id}/admission-withdrawals` | `admissions.withdraw` | the same operation from the enrollment, for teachers; the answer has no `application_id`; 404 `enrollment_not_found` |
| `GET` and `PUT /api/v1/calls/{call_id}/places` | `calls.places.configure` | places, free ones, history with reasons; `PUT` needs `expected_version` · 409 `places_below_occupied` or `places_changed_meanwhile` |
| `GET` and `PUT /api/v1/calls/{call_id}/seat-reuse-policy` | `selection.seat_reuse.configure` | 0 to 24 months; 3 by default |
| `GET /api/v1/calls/{call_id}/selection-overview` | `selection.read` | adds `occupied`, `seat_reuse_months` and `vacancies` |

In the overview, `admitted` still counts applications in stage `admitida`; free places come from `occupied`.

### Rules

- **Once only:** at most one record per application (unique constraint). Repeated or simultaneous requests do not change the departure and add no notice. A repeat returns the stored reason, so it records an `admission.withdrawal_viewed` audit event.
- **Academic records:** before saving a first attendance record, a submission (new or resubmitted) or an assessment, the enrollment is re-read with a lock. With a `baja_voluntaria` enrollment, submissions and assessments answer 409 `enrollment_withdrawn` (a learner's own submission answers 403, as before; one racing the departure may get the 409). Correcting attendance and reviewing an earlier submission remain allowed. `finalizada` enrollments keep their previous behaviour for submissions and assessments.
- **Concurrency:** the application and call are locked, as in admission, then the enrollment, in the same order documentary accreditation uses.
- **Atomicity:** state, record, CRM entry and audit event are saved in one transaction.
- **Privacy:** the reason is stored only in `admission_withdrawal`. The CRM uses fixed text and the audit holds no free text.
- **Period:** never-filled places are used first. The deadline only limits an admission that needs a released place. It counts calendar months from the start of the cohort **the new person joins**, in that cohort's time zone, last day included. With 0 months it ends on the start day.
- **Feedback:** generating, editing or approving a draft for a withdrawn enrollment answers 409 `enrollment_withdrawn`. Existing drafts are kept.
- **Public catalogue:** it shows the places of the call, so a change is visible at once, with no publication step and no new `publication_version`.
- **Released places:** the call stores in `released_places_open` how many are still vacant. A departure adds one; an admission takes one only when no never-filled place is left. Removing places takes released ones first.
- **Notice:** it is the `vacancies` list of the selection overview. No email is sent. Only holders of `selection.read` see it.

### Limits and pending work

- There is no web screen to change the number of places.
- There is no web screen to record a departure, see the notices or change the period.
- There is no readmission or correction of a recorded departure.
- An enrollment with no linked application (seed data) cannot be withdrawn through this route.
- Someone with academic activity but no accredited documentation counts as a resignation. Their history is kept.
- The teacher permission follows its scope: a teacher assigned to a program or call holds it over all of its cohorts.
- The attendance summary does not list withdrawn enrollments; their records are kept.
- With several cohorts in one call, places are counted per call and the deadline uses the destination cohort.

### Migration `0026_admission_withdrawal` (after `0025_merge_staff_history_head`)

- Adds `call.seat_reuse_months` (integer, not null, default 3, 0 to 24), `call.released_places_open` (default 0) and the `admission_withdrawal` and `call_places_change` tables.
- Before applying it, count linked enrollments already in `baja_voluntaria`: they stay as free places with no deadline or notice. No records are invented for them.
- Downgrading loses reasons and notices: the `downgrade` refuses when there are departures, changes of places or periods other than 3.
