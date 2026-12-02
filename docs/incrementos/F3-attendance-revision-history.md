# Incremento F3 · Historial de asistencia (KAN-55) / Attendance revision history

**Fecha / Date** · 2026-12-02

**Estado / Status** · Historial integrado en `dev` por el [PR #377](https://github.com/EduGest-Platform/edugest-platform/pull/377). Regresión en revisión en el [PR #378](https://github.com/EduGest-Platform/edugest-platform/pull/378). / History landed in `dev` through PR #377. The regression is under review in PR #378.

## Alcance / Scope

En **Asistencia**, el docente selecciona una sesión celebrada y una matrícula con un registro existente. Al abrir **Historial de asistencia**, la aplicación consulta `GET /api/v1/attendance-records/{record_id}/revisions` con los permisos de lectura de la cohorte. La tabla muestra el registro inicial y las correcciones, con fecha en la zona horaria de la cohorte, estado, modalidad, justificación, autor y motivo cuando constan.

In **Attendance**, a teacher selects a completed session and an enrollment with an existing attendance record. Opening **Attendance history** fetches the revisions through the existing cohort-scoped endpoint. The table shows the initial record and corrections with their cohort-local timestamps, status, modality, justification, author, and reason where available.

## Evidencia / Evidence

El recorrido [`e2e/academic-operations.mjs`](../../e2e/academic-operations.mjs) amplía la cobertura del flujo **F1 registration E2E**. Con respuestas sintéticas, comprueba que la consulta se hace al abrir el historial y que, tras un fallo de conexión, el reintento conserva el borrador de corrección y muestra ambas versiones. La fecha sintética de la segunda versión cambia de día al convertirla de UTC a la zona de la cohorte.

The existing **F1 registration E2E** workflow runs the academic operations journey. With synthetic responses, the test verifies that opening the history triggers the request and that retrying after a connection failure preserves the correction draft and displays both revisions. The second fixture timestamp crosses midnight when converted from UTC to the cohort time zone.

| Comprobación / Check | Resultado / Result |
| --- | --- |
| `node e2e/academic-operations.mjs` · Chromium local, 2026-12-02 | 31/31 |
| Persistencia y permisos / Persistence and authorization | Cubiertos por las pruebas de API existentes / Covered by the existing API tests |

Al cambiar a una matrícula sin asistencia registrada, la prueba comprueba que desaparece el historial anterior y se reinicia el campo de motivo. / When switching to an enrollment without an attendance record, the test verifies that the previous history is hidden and the reason field is reset.

Más contexto / Further context. [Modelo y contrato de asistencia / Attendance data model and contract](../reports/KAN-55-57-attendance-competencies-data-model.md) · [KAN-55](https://anasfady87-1789923749606.atlassian.net/browse/KAN-55)
