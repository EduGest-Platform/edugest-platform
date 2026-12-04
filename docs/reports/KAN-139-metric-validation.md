# KAN-139 · Validación de la métrica del 70 % / Validation of the 70% metric

**ES** — Propuesta para la reunión de validación con la Fundación. Elizabeth propuso usar el ahorro estimado de tiempo manual como indicador principal. Quedan por validar la fórmula, la unidad y las evidencias. La [fórmula del prototipo](../../evals/automation/README.md#es--métrica-y-evidencia) estima la sustitución completa de tareas. La comparación de tiempo observado con trabajo humano residual requiere mediciones aparte.

**EN** — Proposal for the validation meeting with the Foundation. Elizabeth proposed estimated manual time saved as the primary measure. The formula, unit and evidence still need validation. The [prototype formula](../../evals/automation/README.md#en--metric-and-evidence) estimates full task replacement. Comparing observed time with residual staff work requires separate measurements.

## Decisiones para la reunión / Decisions for the meeting

| Tema / Topic | Propuesta para validar / Proposal for validation |
| --- | --- |
| Indicador / Measure | Acordar si el objetivo se evalúa con el ahorro estimado del prototipo o con el ahorro observado en una prueba comparable. Mostrar aparte el porcentaje de tareas completadas. / Agree whether the target uses the prototype’s estimated time saved or observed savings in a comparable trial. Show task completion share separately. |
| Unidad / Unit | Usar una ocurrencia por candidatura cuando la actividad se hace individualmente. Medir como lote o convocatoria las actividades colectivas, con tamaño registrado. Acordar cualquier reparto antes de sumar minutos de distintas unidades. / Use a case-level occurrence for individual activities. Measure group work per batch or call, recording its size. Agree any allocation before adding minutes across units. |
| Catálogo y tramo / Catalogue and scope | Identificar cada actividad, su unidad y los eventos que abren y cierran la medición. Revisar el [inventario de tareas](KAN-121-160-task-rule-catalogue.md). Entrevistas, valoraciones y decisiones humanas quedan fuera del ahorro atribuido a la automatización. / Identify each activity, its unit and the events that delimit measurement. Review the [task inventory](KAN-121-160-task-rule-catalogue.md). Interviews, assessments and human decisions stay outside savings credited to automation. |
| Tiempos / Timing | Acordar la fuente de minutos manuales, el periodo y las condiciones de comparación. En la prueba observar también preparación, revisión, correcciones y reintentos humanos. / Agree the manual time source, observation period and comparison conditions. Also observe staff setup, review, corrections and retries in the trial. |
| Evidencia / Evidence | Cada finalización elegible necesita una referencia verificable ligada a la ocurrencia y a su resultado. Las evaluaciones y simulaciones cuentan como trazas de comportamiento. Acordar qué prueba de finalización acepta la Fundación. / Each eligible completion needs a verifiable reference tied to the occurrence and its outcome. Evaluations and simulations provide behaviour traces. Agree which completion evidence the Foundation accepts. |

## Cómo recoger la evidencia / How to collect evidence

**ES** — Preparar escenarios sintéticos comparables con la misma versión de catálogo y el mismo resultado esperado. Cronometrar el trabajo humano activo de la variante manual y de la variante asistida, incluidos los pasos residuales. Si una cifra de partida es estimada, identificar la fuente y conservarla como estimación. Registrar la espera o la duración del sistema aparte. Incluir fallos, recuperación y casos sin tareas elegibles en el informe. Para el mínimo de 100 del evaluador, contar candidaturas distintas con al menos una ocurrencia elegible. Registrar por separado cualquier lote, su tamaño y la regla de asignación acordada.

**EN** — Prepare comparable synthetic scenarios with the same catalogue version and expected outcome. Time active staff work in the manual and assisted variants, including residual steps. Label any baseline estimate and retain its source. Record waiting or system elapsed time separately. Include failures, recovery and cases with no eligible tasks in the report. For the evaluator’s 100-case minimum, count distinct applications with at least one eligible occurrence. Record each batch separately with its size and agreed allocation rule.

| Campo para la toma de datos / Field to capture | Contenido / Contents |
| --- | --- |
| Ocurrencia / Occurrence | Identificador sintético de candidatura o lote, actividad, convocatoria, versión del catálogo y periodo. / Synthetic case or batch identifier, activity, call, catalogue version and period. |
| Base manual / Manual baseline | Minutos, unidad, fuente y si se observaron o estimaron. / Minutes, unit, source and whether observed or estimated. |
| Recorrido asistido / Assisted workflow | Minutos humanos activos, tiempo del sistema si se registra, resultado y referencia de finalización verificable cuando exista. / Active staff minutes, system time if recorded, outcome and verifiable completion reference when available. |

**ES** — Registrar en [KAN-139](https://anasfady87-1789923749606.atlassian.net/browse/KAN-139) la fecha, la persona de la Fundación que valida, las opciones aceptadas y los puntos pendientes. Usar los [escenarios hipotéticos de KAN-205](KAN-205-scenario-results.md) para explicar las diferencias entre medidas. Los resultados sin evidencia suficiente quedan como no medidos. Los resultados medidos por debajo del objetivo se comunican con su valor observado.

**EN** — Record the date, Foundation approver, agreed choices and open points in [KAN-139](https://anasfady87-1789923749606.atlassian.net/browse/KAN-139). Use the [KAN-205 hypothetical scenarios](KAN-205-scenario-results.md) to explain how the measures differ. Report results with insufficient evidence as unmeasured. Report measured results below target at their observed value.

## Acta para completar con la Fundación / Foundation decision record

**Estado / Status: PENDIENTE / PENDING.** Completar solo después de la validación. Cada decisión aceptada debe enlazar su evidencia o el acuerdo en Jira. / Fill in only after validation. Link each accepted decision to its evidence or Jira decision.

| Decisión / Decision | Acuerdo, referencia o motivo de aplazamiento / Decision, reference or reason for deferral |
| --- | --- |
| Fecha, persona que valida por la Fundación y enlace al acuerdo / Date, Foundation approver and decision link | — |
| Indicador principal y fórmula exacta; qué queda como indicador secundario / Primary measure and exact formula; which measure stays secondary | — |
| Unidad por actividad: candidatura o lote. Si es lote, tamaño y regla de reparto si se acuerda / Unit by activity: application or batch. For batches, size and any agreed allocation rule | — |
| Versión de catálogo, actividades incluidas y excluidas, convocatorias y periodo / Catalogue version, included and excluded activities, calls and observation window | — |
| Base manual comparable, fuente y tratamiento del trabajo residual y los fallos / Comparable manual baseline, source, and treatment of residual work and failures | — |
| Evidencia de finalización admitida, control de duplicados y recuento de candidaturas elegibles / Accepted completion evidence, duplicate handling, and eligible application count | — |
| Qué queda pendiente, responsable y fecha de revisión / Open points, owner and review date | — |

**ES** — Probad antes una comparación manual/asistida con un caso sintético para confirmar que ambos recorridos terminan con el mismo resultado y que se captura el trabajo humano residual. Ese piloto comprueba el procedimiento; no satisface el mínimo de 100 candidaturas elegibles ni autoriza a comunicar un ahorro. Si no se acuerda una unidad común, presentad candidatura y lote por separado.

**EN** — Pilot one synthetic manual/assisted comparison to confirm both paths reach the same result and that residual staff work is captured. This pilot checks the method; it does not meet the minimum of 100 eligible applications or authorize a savings claim. If no common unit is agreed, report application and batch activities separately.
