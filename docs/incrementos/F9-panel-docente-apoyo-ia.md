# Incremento F9 · Apoyo de IA en el panel docente (KAN-58)

**Fecha:** 2026-12-01 · **Estado:** EN REVISIÓN · **Alcance:** frontend. Sin cambios de API, contrato, modelos ni migraciones.

**EN summary:** the teacher home now shows what is waiting for the teacher's decision in the selected cohort (alerts to review, feedback drafts to validate) from two existing reads, with a shortcut to each screen. Each support only proposes. Nothing is invented: a failed read says so and is never shown as zero.

## Problema

- El panel docente solo ofrecía accesos. El abandono y el feedback con IA estaban en pantallas separadas y no se veía que había trabajo esperando a una persona.
- La visión del stakeholder («Riesgo y tutoría», «Feedback + dashboards», «Cada agente propone; el equipo docente valida y decide») no tenía reflejo en la web real.

## Qué añade

- `src/gistar/teacherSupport.ts`: reglas puras. Cuenta como «feedback por validar» solo el borrador (`draft`); «sin borrador» y «aprobado» no cuentan. Si la cola supera la página leída (100), dice «al menos». Un fallo de lectura es «desconocido», nunca cero.
- `src/gistar/views/api/TeacherSupport.tsx`: tarjeta «Apoyo de IA para tu cohorte» con selector de cohorte (reutiliza la cohorte del docente) y tres filas: Radar de abandono (alertas pendientes), Revisor de feedback (borradores por validar) y Mentor de documentación (acceso al asistente). ES/EN.
- `ApiHome.tsx`: `PersonalHome` acepta un bloque opcional `extra`; solo el rol `docente` lo recibe.
- `ApiFeedbackDeliveries.tsx`: el acceso a Entregas conserva la cohorte elegida desde Inicio. / The feedback shortcut retains the cohort selected on the dashboard.

## Lecturas existentes (sin API nueva)

`GET /cohorts/{id}/risk-alerts?state=pending&limit=1` (usa `total`) y `GET /cohorts/{id}/feedback-queue?limit=100`. Los permisos los sigue aplicando el servidor.

## Reglas respetadas

El inicio se construye solo con datos de la sesión (decisión PO 30/11): no hay cifras de la demo local. No se muestran estados «Activo»/«En espera» ni métricas de uso porque no existe fuente que los respalde. La evidencia de alertas se rotula «sintética, solo para revisión humana».

## Qué NO hace

No incluye «Archivista» ni «Guía» del diseño: no hay datos que mostrar para el docente (el corpus y la preselección no son suyos). No crea alertas: sin KAN-66 completo (importación + mapeo) la fila de alertas mostrará 0.

## Evidencia del parche original (2026-12-01, sandbox)

| Comprobación | Resultado |
|---|---|
| `pnpm exec tsc --noEmit -p tsconfig.json` | OK |
| `pnpm test` | OK: 402/402 (9 nuevas en `teacherSupport.test.tsx`) |
| `pnpm build` | OK (avisos de tamaño ya existentes) |
| E2E autenticado en navegador, accesibilidad manual | **NOT_RUN** |

La adaptación a `dev` añade una comprobación para una primera página sin borradores y una cola incompleta. La validación completa de esa adaptación corresponde a CI.

## Pendiente (PO)

1. Confirmar nombres de los apoyos («Radar», «Revisor», «Mentor») y si se muestran en el inicio o solo en Analítica.
2. Completar KAN-66 (importación y mapeo, decisión sobre alertas precargadas) para que la fila de alertas tenga contenido.
3. Revisión de accesibilidad y UX (KAN-74, KAN-254).
