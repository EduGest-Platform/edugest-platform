# KAN-284 — Operational increment / Incremento operativo

## ES — Alcance del 01/12/2026

Se revisó el proyecto Jira completo con `project = KAN AND statusCategory != Done`: **101 incidencias en dos páginas**, incluidas épicas, documentos sustituidos y trabajo en pruebas. La [instantánea](jira-open-snapshot-2026-12-01.json) conserva claves, estados y fechas observados. Un ticket abierto no prueba que falte código: gran parte del mapa ya tiene implementaciones integradas y necesita aceptación o evidencia. Solo #366 estaba abierto al comenzar la revisión; trata documentación ética y no se duplica.

El incremento contribuye a los puntos **1 y 2** de [KAN-284](https://anasfady87-1789923749606.atlassian.net/browse/KAN-284), enlazados con KAN-49 y KAN-56. Añade tres operaciones web sobre endpoints existentes. La baja desde el expediente queda cubierta por el #368, ya integrado en `dev`, cuyo flujo actualiza los datos y conserva los borradores. KAN-284 no tiene `duedate` en el registro consultado.

| Operación | Pantalla y control | Contrato reutilizado | Condición |
|---|---|---|---|
| Renuncia/baja desde candidatura admitida (#368) | Expediente → matrícula → Registrar renuncia o baja | POST applications/{id}/admission-withdrawals | Administración/Selección; motivo y confirmación; backend comprueba ámbito |
| Salida desde matrícula | Cohortes → Renuncias y bajas voluntarias | Roster autorizado + POST enrollments/{id}/admission-withdrawals | Docente; nombre y matrícula, sin acceso nuevo a expedientes |
| Publicar actividad | Entregas → Nueva actividad | POST cohorts/{id}/assignments + listado | Cohorte docente, plazo Madrid, enlace HTTPS opcional incorporado a descripción |
| Cerrar revisión de entrega | Entregas → Revisar feedback → Marcar entrega como revisada | POST submissions/{id}/review | Revisión exacta observada; confirmación; no publica feedback automáticamente |

### Seguridad y recuperación

- La interfaz no concede permisos. Se reutilizan las verificaciones, auditoría e idempotencia del backend. Los 89 casos PostgreSQL de entregas y bajas se recopilaron; no se ejecutaron localmente.
- Renuncia y baja reflejan una decisión voluntaria comunicada por la persona. El servidor distingue el tipo según la documentación. Se conserva el historial, se libera una sola plaza y nunca se promueve a alguien automáticamente.
- Los selectores de contexto y la navegación se protegen mientras se trabaja. No se puede cerrar una escritura pendiente de forma accidental. Los borradores no se prometen persistentes tras pérdida de la pestaña.
- Las bajas recuperan la primera operación mediante el mismo endpoint idempotente y el mismo motivo. Crear actividades no dispone de idempotencia en el contrato existente: una respuesta perdida bloquea la republicación y exige revisar el listado. La coincidencia de título no se trata como prueba de identidad de una operación; si no es verificable, se escala.
- El cierre de revisión utiliza `expected_revision`; ante conflicto o respuesta incierta se recarga la evidencia existente del modal. No confundir revisión cerrada con feedback aprobado.
- Se interpreta el plazo como hora de `Europe/Madrid`, independientemente de la zona del navegador. Se rechazan horas inexistentes o ambiguas del cambio horario en lugar de elegir un desplazamiento silenciosamente.
- Los enlaces opcionales se guardan como texto en la descripción existente; se exige HTTPS sin usuario/contraseña. La plataforma no abre, ejecuta ni descarga ese contenido.

### Cobertura y pendientes del mapa

| Grupo Jira | Aportación real de este PR | Qué sigue pendiente |
|---|---|---|
| KAN-284 puntos 1–2; KAN-49/KAN-56 | Tres acciones web, manual y recorrido de transporte. La baja desde expediente se cubre en #368 | Validación integrada con PostgreSQL y aceptación humana |
| KAN-284 punto 3; KAN-276 | Sin cambio | Decisión PO sobre calendario de servidor antes del freeze |
| KAN-284 punto 4 | Sin cambio | Decisión PO sobre aceptación de plaza y condiciones del alta coder |
| KAN-284 punto 5; KAN-258/KAN-277 | Sin activación externa | Invitación real por correo después de la demo, destinatarios/configuración aprobados |
| KAN-284 punto 6; KAN-42 | Sin nueva política de retención | Confirmación sobre acceso al estado tras siete días y actualización de ADR-0009 |
| KAN-69/KAN-71/KAN-139/KAN-206 | No se inventan métricas ni aceptación | Revisión humana, fórmula/unidad y límites de evidencia |
| KAN-75/KAN-279/KAN-280 | Manual actualizado para estas acciones | Revisión documental completa por el equipo |
| KAN-211/KAN-256 | Alcance y límites explícitos | Decisión/aceptación PO; no se modifica el freeze ni Jira |

## EN — Scope and review

The complete open-work Jira query returned 101 issues across two pages, including epics, superseded documents and already-implemented work awaiting review. The linked snapshot records workflow state, not missing functionality or completion. Open PR #366 concerns ethics documentation and is not duplicated.

This increment contributes to KAN-284 sections 1–2 by exposing three existing backend operations: teacher enrollment departure, published assignment creation and exact-version submission review. The dossier uses the departure control from #368, already in `dev`, which refreshes the data and preserves drafts. The learner sees published activities and review state through the existing read-only deliveries flow. No contract, migration, permission grant, deployment, external delivery or Jira edit is introduced.

Departure replays recover the original audited operation; assignment creation has no backend idempotency guarantee, so uncertain results block another write until the teacher inspects the published list. Matching content is not authoritative reconciliation. Navigation/context guards protect ongoing work; browser-session loss is not covered by draft persistence. Exact-version review retains existing stale-write checks and remains separate from feedback publication.

Madrid wall-clock input is converted independently of browser timezone; ambiguous/nonexistent DST times are rejected. Optional HTTPS links are text in the existing description, never fetched or executed. Backend PostgreSQL authorization and transaction cases remain required; browser fixtures certify UI transport behavior only.

The calendar inclusion decision, acceptance-of-place policy, real email invitation and seven-day status retention remain separate Product/release dependencies. Human acceptance, measured automation claims and freeze decisions cannot be completed by code. Request review from Anas; Product acceptance remains Elizabeth's responsibility.

## Validation / Validación

- TypeScript check passed. Twelve focused deadline/payload tests passed; the full web suite passed **362 tests / 45 files** during implementation.
- The final synthetic browser journey passed **14/14 checks**, including double submit, lost creation response, exact-version review, cohort navigation, duplicate activity/feedback titles and idempotent departure recovery. Application-dossier departure was inspected in code; its authenticated end-to-end path was not independently run locally.
- Production build passed with existing chunk-size/plugin-time warnings.
- PostgreSQL suites: **89 cases collected only** (29 submissions, 60 departures). No local database runtime certification. CI and human review remain required.
