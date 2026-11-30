# KAN-242 · KPIs y criterios de filtro del seguimiento de coordinación

Contrastado con `dev@8e20699` el 29/11/2026. Historia: [KAN-70](https://anasfady87-1789923749606.atlassian.net/browse/KAN-70). Responsable: David. Revisión: Yohanna. Versión en inglés: [KAN-242-coordination-kpis-en.md](KAN-242-coordination-kpis-en.md).

## 1. Propósito y alcance

Este documento define los indicadores que usa Coordinación para entender el volumen, el estado, las plazas y el avance académico, y los criterios con los que se filtran. Documenta lo que ya calcula el servidor. No introduce fórmulas nuevas en el código ni fija objetivos o umbrales: su validación corresponde a la Product Owner y a la Fundación (criterio A10 de KAN-70).

## 2. Principios de medición

- **Fuente única.** Todos los indicadores salen de la API. Ninguno se calcula ni se guarda en el navegador.
- **Población académica.** Matrículas de la cohorte, salvo las `baja_voluntaria`. Las matrículas finalizadas sí cuentan.
- **Privacidad por agregación.** Coordinación solo recibe totales (`aggregate_only=true`). Si un grupo tiene menos de 5 personas (`min_group_size`), sus cifras se ocultan. En admisión, además, se oculta cada etapa con entre 1 y 2 candidaturas (`min_cell_size` = 3). Una cifra oculta es una protección de privacidad, no un cero.
- **«Sin datos» no es «cero».** La ausencia de registros se informa como tal y nunca se presenta como un resultado nulo.
- **Trazabilidad.** Cada consulta del resumen de una convocatoria queda en la auditoría (`call.summary_viewed`), sin texto libre.

## 3. Catálogo de KPIs

| ID | Indicador | Pregunta que responde | Definición | Unidad | Fuente |
| --- | --- | --- | --- | --- | --- |
| KPI-01 | Presión de demanda | ¿Cuánta demanda hay para las plazas ofertadas? | Candidaturas totales / plazas ofertadas | Candidaturas por plaza | `GET /api/v1/calls` y `GET /api/v1/calls/{call_id}/summary` |
| KPI-02 | Embudo de admisión | ¿En qué etapa se concentran las candidaturas? | Candidaturas en cada etapa / candidaturas totales de la convocatoria | Recuento y proporción por etapa | `GET /api/v1/calls/{call_id}/summary` (`by_stage`) |
| KPI-03 | Tasa de asistencia | ¿Asiste el grupo a las sesiones celebradas? | Días asistidos / (asistidos + faltas justificadas + faltas sin justificar). Los retrasos forman parte de lo asistido. | Proporción 0–1 | `GET /api/v1/cohorts/{cohort_id}/progress-overview` (`attendance`) |
| KPI-04 | Cobertura del registro de asistencia | ¿Es fiable el dato de asistencia? | Días sin registro / días-persona de las sesiones celebradas | Proporción 0–1 | Ídem (`unrecorded_days` y las sumas de días) |
| KPI-05 | Estado de entregas | ¿Va el grupo al día con las actividades publicadas? | Por actividad: a tiempo, con retraso, pendiente y vencida, sobre la población. «Revisada» se solapa con las demás y no se suma. | Matrículas por estado y actividad | Ídem (`submissions`) |
| KPI-06 | Distribución de competencias | ¿Cómo progresa el grupo en C1–C10? | Por competencia: última evaluación de cada matrícula en nivel 1, 2, 3 o sin evaluar, sobre la población | Matrículas por nivel y competencia | Ídem (`competencies`) |

**Notas de interpretación**

- KPI-03: sin ningún registro, la tasa es nula (sin datos), no 0.
- KPI-04: el servidor entrega los componentes y la proporción se obtiene de ellos. Un valor alto indica un problema de registro, no faltas del alumnado.
- KPI-06: no existe un «porcentaje de avance» global. Se lee competencia a competencia.

**Ejemplo con el seed sintético recién cargado** (lo comprueba `e2e/coordination-dashboard.mjs`, primer recorrido del workflow `e2e-f1` sobre una base desechable, en cada push a `dev`): en el programa IA, 50 candidaturas para 25 plazas (KPI-01 = 2,0 candidaturas por plaza). En el embudo, 16 están en «enviada» y 12 en «convocada»; «admitida» aparece oculta por ser una cifra pequeña, y «lista de espera» muestra un 0 real. Una convocatoria con menos de 5 candidaturas oculta el total y todo el desglose.

## 4. Criterios de filtro

| Ámbito | Filtro | Comportamiento |
| --- | --- | --- |
| Admisión (KPI-01 y KPI-02) | Programa → Convocatoria | La lista de convocatorias se limita al programa elegido. Al cambiar de programa se reinicia la convocatoria. |
| Seguimiento académico (KPI-03 a KPI-06) | Cohorte | Solo cohortes dentro del ámbito autorizado de la cuenta. |
| Asistencia (KPI-03 y KPI-04) | Periodo (`attendance_from` / `attendance_to`, inclusivo) | Filtra solo la asistencia. Entregas y competencias usan su estado actual. |

Regla general: los filtros solo estrechan el ámbito, nunca lo amplían. El servidor vuelve a comprobar el permiso en cada consulta.

## 5. Estado de implementación

| KPI | Calculado en el servidor | Visible para Coordinación |
| --- | --- | --- |
| KPI-01 | Sí (componentes) | Sí, en Inicio. Se muestran plazas y candidaturas; el cociente no se muestra. |
| KPI-02 | Sí | Sí, en Inicio. |
| KPI-03 a KPI-06 | Sí | No. La API los sirve a Coordinación dentro de su ámbito, pero su pantalla («Analítica del grupo») solo está en el menú docente (`src/gistar/config.ts`). |

Por la norma 7 del equipo, estas ampliaciones quedan como trabajo futuro: mostrar el cociente de KPI-01 y llevar los indicadores académicos a la vista de Coordinación.

## 6. Verificación

**Automática**

- `e2e/coordination-dashboard.mjs`: filtros, cifras del seed, supresión, recuperación ante fallo y actualización tras un registro manual.
- `api/tests/test_progress_overview_*.py`: definiciones, supresión y exclusión de bajas.
- `api/tests/test_attendance.py`: Coordinación ve totales y nunca filas por persona.
- `src/gistar/__tests__/data-source.test.ts`: el dashboard de Coordinación usa la API.

**Manual**

Con `coordinacion@gistar.example`, abrir Inicio, cambiar Programa y Convocatoria, y comprobar las plazas, el total y el desglose por etapa.

Comprobado el 30/11/2026 en local, sobre una base de desarrollo cargada con un seed anterior (por eso las cifras difieren del ejemplo):

- El menú de Coordinación muestra Inicio, Eventos, Calendario y Cohortes, sin «Analítica del grupo».
- En «Desarrollo IA Aplicada», convocatoria de primavera de 2027: 25 plazas y 6 candidaturas (KPI-01 = 0,24). Las etapas con 1 o 2 candidaturas aparecen como «Oculta» y los ceros reales como 0.
- En el programa de datos, con menos de 5 candidaturas, se ocultan el total y el desglose.
- Cohortes muestra solo el directorio, sin indicadores académicos.

## 7. Pendiente de validación

- Aceptación de estas definiciones por la Product Owner.
- Validación por la Fundación de qué KPIs se usan y con qué objetivos.

## Referencias

- [KAN-187 · Catálogo de indicadores](KAN-187-indicator-catalogue.md)
- [KAN-187 · Resumen agregado](KAN-187-progress-overview.md)
- [Matriz RBAC](RBAC_MATRIX_2026-11-18.md)
- [Dashboard de Coordinación](../../src/gistar/views/api/ApiCoordinationDashboard.tsx)
