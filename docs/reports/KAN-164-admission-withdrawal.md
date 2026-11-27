# KAN-164 — Resignation and voluntary withdrawal / Renuncia y baja voluntaria

Status / Estado: API implemented; **no web screen** to record a departure. The migration is pending; local tests used a temporary schema.
Reviewer / Revisión: David.

## Español

### Decisiones de la PO

| Fecha | Decisión |
|---|---|
| 22/11/2026 | La admisión definitiva ocupa la plaza. La renuncia y la baja liberan exactamente una, conservan el historial, avisan al equipo y nunca promocionan a nadie |
| 26/11/2026 | La admisión sigue creando la matrícula. La matrícula está formalizada si su documentación se acreditó alguna vez, aunque se revoque después |
| 26/11/2026 | La registran selección, coordinación, docentes de la cohorte y administración, en su ámbito. Basta una persona. Nadie registra su propia salida |
| 27/11/2026 | Los docentes registran la salida desde la matrícula, solo en sus cohortes y sin acceso al expediente |
| 27/11/2026 | No se registran evaluaciones de competencias ni entregas nuevas de una persona dada de baja. El motivo sigue visible para quien tiene permiso de registrar la salida en ese ámbito |
| 26/11/2026 | Una plaza liberada se puede ocupar hasta 3 meses después del inicio de la cohorte (por defecto). Captación, selección, coordinación o administración cambian el plazo de su convocatoria; basta una persona |

La fundación (Melissa) **no ha confirmado** la regla del plazo.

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
| `POST /api/v1/enrollments/{id}/admission-withdrawals` | `admissions.withdraw` | la misma operación desde la matrícula, para docentes; 404 `enrollment_not_found` |
| `GET` y `PUT /api/v1/calls/{call_id}/seat-reuse-policy` | `selection.seat_reuse.configure` | 0 a 24 meses; 3 por defecto |
| `GET /api/v1/calls/{call_id}/selection-overview` | `selection.read` | añade `occupied`, `seat_reuse_months` y `vacancies` |

El resumen de selección sigue contando en `admitted` las candidaturas en etapa `admitida`; las plazas libres salen de `occupied`.

### Reglas

- **Una sola vez:** hay como máximo un registro por candidatura (restricción única). Las peticiones repetidas o simultáneas no cambian la salida ni crean otro aviso. Una repetición devuelve el motivo guardado, así que deja un evento de auditoría `admission.withdrawal_viewed`.
- **Registros académicos:** antes de guardar un primer registro de asistencia, una entrega (nueva o reentrega) o una evaluación, se relee la matrícula con bloqueo. Con la matrícula en `baja_voluntaria`, entregas y evaluaciones responden 409 `enrollment_withdrawn` (la entrega propia responde 403, como antes). La corrección de asistencia y la revisión de una entrega anterior siguen permitidas. Las matrículas `finalizada` no cambian de comportamiento en entregas y evaluaciones.
- **Concurrencia:** se bloquean candidatura y convocatoria, como en la admisión, y después la matrícula, en el mismo orden que la acreditación documental.
- **Atomicidad:** estado, registro, CRM y auditoría se guardan en una transacción.
- **Privacidad:** el motivo se guarda solo en `admission_withdrawal`. El CRM usa texto fijo y la auditoría no lleva texto libre.
- **Plazo:** primero se ocupan las plazas que nunca se han cubierto. El plazo solo limita una admisión que necesita una plaza liberada. Se cuenta en meses naturales desde el inicio de la cohorte **en la que entra la nueva persona**, en la zona horaria de esa cohorte, e incluye el último día. Con 0 meses termina el día de inicio.
- **Aviso:** es la lista `vacancies` del resumen de selección. No se envían correos. Solo lo ve quien tiene `selection.read`.

### Límites y pendientes

- No hay pantalla web para registrar la salida, ver los avisos ni cambiar el plazo.
- No hay readmisión ni corrección de una salida registrada.
- Una matrícula sin candidatura vinculada (datos del seed) no se puede dar de baja por esta ruta.
- Una persona con actividad académica pero sin documentación acreditada cuenta como renuncia. Su historial se conserva.
- El permiso docente se aplica a su ámbito: un docente asignado a un programa o convocatoria lo tiene sobre todas sus cohortes.
- El cálculo de plazas liberadas supone que `plazas` no cambia. Hoy ninguna ruta la modifica; si se amplía a mano después de reocupar una plaza, el plazo puede limitar una plaza nueva.
- El resumen de asistencia no muestra las matrículas dadas de baja; sus registros se conservan.
- Con varias cohortes en una convocatoria, las plazas se cuentan por convocatoria y el plazo por la cohorte de destino.

### Migración pendiente (0024, después de `0023_application_origin`)

- Añade `call.seat_reuse_months` (entero, no nulo, 3 por defecto, de 0 a 24) y la tabla `admission_withdrawal` con sus restricciones.
- Antes de aplicarla, contar las matrículas vinculadas que ya estén en `baja_voluntaria`: contarían como plazas liberadas sin aviso. No se inventan registros.
- Bajar de versión pierde motivos y avisos: el `downgrade` debe negarse si hay salidas o plazos distintos de 3.

## English

### PO decisions

| Date | Decision |
|---|---|
| 2026-11-22 | Definitive admission takes the place. Resignation and withdrawal release exactly one, keep the history, notify the team and never promote anybody |
| 2026-11-26 | Admission still creates the enrollment. An enrollment is formalised once its documentation has been accredited at least once, even if revoked later |
| 2026-11-26 | Selection, coordination, teachers of the cohort and administration record it, within their scope. One person is enough. Nobody records their own departure |
| 2026-11-27 | Teachers record the departure from the enrollment, only in their cohorts and with no access to the application |
| 2026-11-27 | No new competency assessments or submissions are recorded for a withdrawn person. The reason stays visible to whoever may record the departure in that scope |
| 2026-11-26 | A released place may be filled until 3 months after the cohort starts (default). Captación, selection, coordination or administration change the period of their call; one person is enough |

The foundation (Melissa) has **not confirmed** the period rule.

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
| `POST /api/v1/enrollments/{id}/admission-withdrawals` | `admissions.withdraw` | the same operation from the enrollment, for teachers; 404 `enrollment_not_found` |
| `GET` and `PUT /api/v1/calls/{call_id}/seat-reuse-policy` | `selection.seat_reuse.configure` | 0 to 24 months; 3 by default |
| `GET /api/v1/calls/{call_id}/selection-overview` | `selection.read` | adds `occupied`, `seat_reuse_months` and `vacancies` |

In the overview, `admitted` still counts applications in stage `admitida`; free places come from `occupied`.

### Rules

- **Once only:** at most one record per application (unique constraint). Repeated or simultaneous requests do not change the departure and add no notice. A repeat returns the stored reason, so it records an `admission.withdrawal_viewed` audit event.
- **Academic records:** before saving a first attendance record, a submission (new or resubmitted) or an assessment, the enrollment is re-read with a lock. With a `baja_voluntaria` enrollment, submissions and assessments answer 409 `enrollment_withdrawn` (a learner's own submission answers 403, as before). Correcting attendance and reviewing an earlier submission remain allowed. `finalizada` enrollments keep their previous behaviour for submissions and assessments.
- **Concurrency:** the application and call are locked, as in admission, then the enrollment, in the same order documentary accreditation uses.
- **Atomicity:** state, record, CRM entry and audit event are saved in one transaction.
- **Privacy:** the reason is stored only in `admission_withdrawal`. The CRM uses fixed text and the audit holds no free text.
- **Period:** never-filled places are used first. The deadline only limits an admission that needs a released place. It counts calendar months from the start of the cohort **the new person joins**, in that cohort's time zone, last day included. With 0 months it ends on the start day.
- **Notice:** it is the `vacancies` list of the selection overview. No email is sent. Only holders of `selection.read` see it.

### Limits and pending work

- There is no web screen to record a departure, see the notices or change the period.
- There is no readmission or correction of a recorded departure.
- An enrollment with no linked application (seed data) cannot be withdrawn through this route.
- Someone with academic activity but no accredited documentation counts as a resignation. Their history is kept.
- The teacher permission follows its scope: a teacher assigned to a program or call holds it over all of its cohorts.
- Counting released places assumes `plazas` does not change. No route edits it today; if it is raised by hand after a place was refilled, the deadline may limit a brand new place.
- The attendance summary does not list withdrawn enrollments; their records are kept.
- With several cohorts in one call, places are counted per call and the deadline uses the destination cohort.

### Pending migration (0024, after `0023_application_origin`)

- Adds `call.seat_reuse_months` (integer, not null, default 3, 0 to 24) and the `admission_withdrawal` table with its constraints.
- Before applying it, count linked enrollments already in `baja_voluntaria`: they count as released places without a notice. No records are invented for them.
- Downgrading loses reasons and notices: the `downgrade` must refuse when there are departures or periods other than 3.
