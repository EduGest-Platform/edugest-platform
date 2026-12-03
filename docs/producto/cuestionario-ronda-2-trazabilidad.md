# Cuestionario de validación funcional (ronda 2) · Trazabilidad con la plataforma y preguntas abiertas

**Fecha / Date:** 2026-12-02 · **Estado / Status:** PROPUESTO para revisión de la PO; sin decisiones nuevas · **Base técnica / Technical baseline:** `dev@012a9b5` (03/12/2026) · **Fuente / Source:** cuestionario del 04/11/2026, Bloque A revisado (Melissa, Elizabeth). Los Bloques B y C siguen sin responder.

**EN:** [Traceability, discrepancies and open questions](#english-traceability-and-open-questions). The matrix records the Foundation’s 4 November answers and the platform evidence separately. Later recorded Product Owner decisions take precedence.

## 1. Cómo leer la matriz

| Estado | Significado |
|---|---|
| **Cubierto** | La plataforma hace lo que la Fundación describe |
| **Parcial** | Existe una parte; se indica qué falta |
| **Diferencia** | La respuesta y la plataforma no coinciden: hay que confirmarlo (sección 3) |
| **Pendiente** | La Fundación aún no lo ha respondido |

No es aceptación de release ni prueba de un recorrido completo. «Cubierto» significa que el código lo implementa y se puede comprobar en la fuente citada.

## 2. Matriz del Bloque A

| Pregunta | Respuesta de la Fundación (04/11) | Qué hace hoy la plataforma | Fuente | Estado |
|---|---|---|---|---|
| **A1** Canales de entrada | Formulario web, correo, teléfono, derivación, registro manual y redes. No marcan atención presencial | Seis canales de origen: `formulario`, `correo`, `telefono`, `derivacion`, `registro_manual`, `redes` | [`api/app/modules/admissions/schemas.py`](../../api/app/modules/admissions/schemas.py) | Cubierto |
| **A1** Herramienta de registro | HubSpot o Excel según el canal; Elizabeth debe averiguar cuál se usa y si se consolida | Base de datos propia como fuente de la verdad; sin conexión con HubSpot ni importador de hojas | [`docs/01-gap-to-be.md`](../01-gap-to-be.md), [`README.md`](../../README.md) | Pendiente |
| **A2** Orden de pasos | Registro (1) → jornada informativa (2; ejercicios, talleres y convocatoria a selección en paralelo) → requisitos (3) → jornada de selección (4) y entrevista → valoraciones (5) → deliberación (6) → resultado (7) → formalización (8) | Revisión de requisitos en paralelo y revisable a lo largo de la preselección; convocatoria a selección por decisión humana | [`docs/producto/funcionalidades-por-rol.md`](funcionalidades-por-rol.md) | Diferencia (D4) |
| **A3** Obligatorio o recomendado | Obligatorios: jornada informativa, jornada de selección, entrevista y documentación. Recomendados y no excluyentes: ejercicios y talleres | El prefiltro trata el taller recomendado como orientativo y deriva incumplimientos a revisión humana. Queda por acordar el tratamiento de los ejercicios y los justificantes de cada actividad | [`evals/automation/README.md`](../../evals/automation/README.md), [`docs/reports/KAN-121-160-task-rule-catalogue.md`](../reports/KAN-121-160-task-rule-catalogue.md) | Parcial |
| **A3** Requisitos de la convocatoria | Situación laboral, residencia (padrón), rango de edad y certificados de discapacidad; varían según la entidad financiadora | Requisitos versionados por convocatoria con revisión humana y excepciones; sin prioridades ni cupos por género, nacionalidad o vulnerabilidad | [`docs/producto/kan-107-5-resumen-ejecutivo-po.md`](kan-107-5-resumen-ejecutivo-po.md) | Parcial: criterios por financiador sin confirmar |
| **A4** Tiempos manuales | 20 min comprobar requisitos, 15 pedir documentos, 20 convocar o recordar, 5 corregir ejercicios, 30 registrar valoraciones, 45–60 comunicar resultado | El evaluador exige minutos manuales explícitos por tipo de tarea y sus ejemplos son hipotéticos. Las entrevistas quedan fuera de la métrica | [`evals/automation/README.md`](../../evals/automation/README.md) | Parcial: validar el catálogo de minutos y qué tareas entran |
| **A4** Volumen | 40–60 solicitudes, 35–45 convocadas, 25 admitidas | El prefiltro se probó con 100 candidaturas sintéticas. Para la métrica de ahorro, el evaluador exige 100 candidaturas distintas con al menos una tarea elegible | [`evals/automation/README.md`](../../evals/automation/README.md), [`docs/datos/seed-v2-es.md`](../datos/seed-v2-es.md) | Parcial |
| **A5** Excepciones | Incompleta: corregir. No cumple: valorar. No asiste o no entrega: recordatorio. No asiste a entrevista: contactar. Retira: sale. Aplaza: segunda jornada | Corrección y revisión humana; recordatorios simulados; cita `no_show` que puede reprogramarse; baja y retirada con historial | [`api/app/modules/selection/appointments.py`](../../api/app/modules/selection/appointments.py) | Parcial: el acceso desde una entrevista perdida al seguimiento en CRM ya está integrado en [#385](https://github.com/EduGest-Platform/edugest-platform/pull/385). Los recordatorios de este flujo son simulados |
| **A6** Quién hace qué | «Trabajador/a fundación» y «Colaborador/a selección» hacen todas las acciones; ni Administración ni Docente | Captación se presenta como «Personal fundación»; solo selección, coordinación y administración registran candidaturas a mano y deciden la admisión | [`api/app/core/authz.py`](../../api/app/core/authz.py), [`docs/producto/roles-y-permisos-objetivo.md`](roles-y-permisos-objetivo.md) | Diferencia (D2) |
| **A6** Decisión conjunta | Conjunta | El quórum exige votos coincidentes de personas distintas. Cada convocatoria admite de 1 a 5 y empieza con 2 | [`api/app/modules/selection/schemas.py`](../../api/app/modules/selection/schemas.py), [`api/app/modules/selection/service.py`](../../api/app/modules/selection/service.py) | Parcial: confirmar el mínimo de negocio |
| **A6** ¿Se registra quién decide? | No | Cada voto queda registrado por persona, con auditoría | [`api/app/modules/selection/models.py`](../../api/app/modules/selection/models.py) | Diferencia (D3) |
| **A7** Documentos por etapa | Sin completar; pendiente de una charla corta con el diagrama. Hay un documento imprescindible: el que acredita ser beneficiaria | Documentación de matrícula con estado `pending`/`accredited`; formalización exige plaza aceptada y documentación acreditada | [`docs/producto/KAN-18-admissions-document-validation.md`](KAN-18-admissions-document-validation.md) | Pendiente |
| **A8** Definición del 70 % | No definida; excluyen las entrevistas; aprobación final de personas | La PO fijó el ahorro de tiempo el 17/11; la aprobación formal de Melissa y el catálogo siguen pendientes | [`evals/automation/README.md`](../../evals/automation/README.md), [`docs/reports/KAN-139-metric-validation.md`](../reports/KAN-139-metric-validation.md) | Parcial (D5) |
| **A8** Conclusiones de entrevista | Dejar un hueco para las conclusiones del equipo | Campo de conclusiones (máx. 1000 caracteres) y valoración, solo si asistió | [`api/app/modules/selection/appointments.py`](../../api/app/modules/selection/appointments.py) | Cubierto |
| **A9** Evidencias aceptadas | Comparar manual y automatizado, medir tiempos, casos sintéticos (más de 100) y trazas | El evaluador exige al menos 100 candidaturas distintas con tareas elegibles. La prueba del prefiltro cubre exactamente 100 candidaturas sintéticas y sus trazas quedan fuera del cálculo de ahorro | [`evals/automation/README.md`](../../evals/automation/README.md), [`docs/reports/KAN-199-metric-runner.md`](../reports/KAN-199-metric-runner.md) | Parcial (D8): faltan la referencia manual, la comparación de tiempos y la confirmación del volumen aceptable |
| **A10** MVP | Operativo: inscripción, preselección, decisión supervisada, siete roles, competencias, RAG y riesgo. Simplificado: dashboard de coordinación y feedback automático. Recorrido: aspirante → preselección → decisión | El repositorio contiene el flujo de admisión con decisión humana, módulos académicos, asistente y alertas sintéticas. El panel de coordinación y el feedback requieren validación contra el alcance de la demo | [`docs/01-gap-to-be.md`](../01-gap-to-be.md), [KAN-67](https://anasfady87-1789923749606.atlassian.net/browse/KAN-67) y [KAN-70](https://anasfady87-1789923749606.atlassian.net/browse/KAN-70) | Parcial |
| **A11** Entorno | Aplicación accesible en internet o en un servidor controlado, con datos sintéticos. No marcan la demostración local | Plan de despliegue en Render **propuesto, no ejecutado**; el plan B es local con Compose | [`docs/deploy/README.md`](../deploy/README.md), [`docs/deploy/KAN-212-local-fallback.md`](../deploy/KAN-212-local-fallback.md) | Diferencia (D1) |
| **A11** Después de la defensa y recursos | Pendiente; la Fundación no aporta infraestructura ni créditos | Plan gratuito de Render con servicios que se duermen y base que caduca a los 30 días | [`docs/deploy/README.md`](../deploy/README.md) | Pendiente |
| **A12** Validación del diagrama | Melissa y personal de selección, por comentarios en el documento o Zoom | Esta matriz y el diagrama de flujo sirven de base | Este documento | Parcial |
| **A12** Integración con la web de la Fundación | Pregunta sin respuesta (¿campus virtual o aplicativo separado? ¿qué tecnología?) | Aplicativo separado; sin integración con su web | — | Pendiente (D7) |

## 3. Diferencias a confirmar

| Id | Diferencia | Por qué importa | Propuesta por defecto |
|---|---|---|---|
| **D1** | La Fundación espera un entorno accesible en internet o controlado y no marcó la demostración local; el despliegue sigue propuesto y hay un plan B local. La puesta en servicio de staging queda sujeta al gate G-ENV ([KAN-102](https://anasfady87-1789923749606.atlassian.net/browse/KAN-102)) | Es el mayor riesgo para el criterio de aceptación de la entrega | Confirmar por escrito si el plan B local es aceptable; si no, desplegar el staging sintético tras superar G-ENV |
| **D2** | A6 asigna al «Trabajador/a fundación» (captación) el registro de candidaturas y la deliberación; en el código captación no tiene `applications.create` ni `selection.decide` | Una persona de la Fundación podría no poder hacer lo que hace hoy | Confirmar quién puede actuar y en qué ámbito. Si se amplía captación, revisar los permisos del servidor y sus pruebas |
| **D3** | La Fundación responde que no se registra quién toma la decisión; la plataforma lo registra por voto | Trazabilidad y privacidad: conviene que la Fundación sepa que queda constancia | Mantenerlo y comunicarlo en la reunión |
| **D4** | En A2 la comprobación de requisitos va después de la jornada informativa; la plataforma la permite en paralelo | Define qué entra en la preselección | Confirmar el orden con el diagrama; la revisión en paralelo no obliga a un orden |
| **D5** | A8 (04/11) dice que el 70 % no está definido; la PO fijó el ahorro de tiempo el 17/11 y falta la aceptación de Melissa | Sin esa aceptación la métrica no es oficial | Presentar la ficha de [KAN-139](https://anasfady87-1789923749606.atlassian.net/browse/KAN-139) y registrar la aceptación |
| **D6** | La Fundación no marcó la atención presencial, y la herramienta de registro (HubSpot o Excel) varía por canal | Alcance de las integraciones | Mantener sin conexión en vivo hasta confirmar |
| **D7** | No hay respuesta sobre integrar con la web de la Fundación | Condiciona acceso único y campus virtual | Tratarlo como fuera del MVP hasta conocer su tecnología |
| **D8** | A9 pide más de 100 casos sintéticos. La evidencia del prefiltro cubre exactamente 100 y el umbral técnico del evaluador admite 100 candidaturas con tareas elegibles | El tamaño aceptado por la Fundación determina cuántos casos debe incluir la evidencia final | Confirmar si acepta 100 casos o si hay que superar esa cifra |

## 4. Preguntas abiertas para la reunión breve con Melissa

Ordenadas por urgencia para el cierre de desarrollo del 04/12 y el ensayo del 09/12.

| Nº | Pregunta | Desbloquea |
|---|---|---|
| 1 | ¿Es aceptable una demostración local como plan B, o necesitáis acceso por internet durante la evaluación? | [KAN-78](https://anasfady87-1789923749606.atlassian.net/browse/KAN-78), [KAN-102](https://anasfady87-1789923749606.atlassian.net/browse/KAN-102), [KAN-221](https://anasfady87-1789923749606.atlassian.net/browse/KAN-221) |
| 2 | ¿Aceptáis el ahorro de tiempo como definición del 70 % y los minutos de A4 como catálogo, incluidos los rangos? ¿La unidad es persona o lote? | [KAN-139](https://anasfady87-1789923749606.atlassian.net/browse/KAN-139), [KAN-69](https://anasfady87-1789923749606.atlassian.net/browse/KAN-69), [KAN-218](https://anasfady87-1789923749606.atlassian.net/browse/KAN-218) |
| 3 | Para A9, ¿aceptáis exactamente 100 candidaturas sintéticas o necesitáis que la evidencia supere los 100 casos? | [KAN-139](https://anasfady87-1789923749606.atlassian.net/browse/KAN-139), [KAN-69](https://anasfady87-1789923749606.atlassian.net/browse/KAN-69) |
| 4 | ¿Puede el personal de la fundación registrar candidaturas y votar en la admisión, o solo selección y coordinación? | [KAN-257](https://anasfady87-1789923749606.atlassian.net/browse/KAN-257), [KAN-282](https://anasfady87-1789923749606.atlassian.net/browse/KAN-282) |
| 5 | ¿Cuántas firmas exige la decisión final y queréis que se registre quién decidió? | [KAN-156](https://anasfady87-1789923749606.atlassian.net/browse/KAN-156), [KAN-282](https://anasfady87-1789923749606.atlassian.net/browse/KAN-282) |
| 6 | A7: ¿qué documentos se reciben, generan o firman en cada etapa y cuál acredita ser persona beneficiaria? | [KAN-18](https://anasfady87-1789923749606.atlassian.net/browse/KAN-18), [KAN-112](https://anasfady87-1789923749606.atlassian.net/browse/KAN-112) |
| 7 | ¿Los requisitos varían por entidad financiadora (por ejemplo Stellantis)? ¿Quién los fija por convocatoria? | [KAN-112](https://anasfady87-1789923749606.atlassian.net/browse/KAN-112), [KAN-282](https://anasfady87-1789923749606.atlassian.net/browse/KAN-282) |
| 8 | ¿Qué herramienta guarda cada canal (HubSpot o Excel) y queréis consolidarlos? | [KAN-45](https://anasfady87-1789923749606.atlassian.net/browse/KAN-45), [KAN-283](https://anasfady87-1789923749606.atlassian.net/browse/KAN-283) |
| 9 | ¿Integrar con la web de la Fundación como campus virtual o aplicativo separado? ¿Qué tecnología usa? | Fuera del MVP |
| 10 | Bloque B (señales de abandono, quién revisa una alerta, tres indicadores de coordinación, integraciones imprescindibles, licencia del código) | [KAN-65](https://anasfady87-1789923749606.atlassian.net/browse/KAN-65), [KAN-58](https://anasfady87-1789923749606.atlassian.net/browse/KAN-58), [KAN-242](https://anasfady87-1789923749606.atlassian.net/browse/KAN-242) |
| 11 | Bloque C (evaluación final, rúbrica antes de la defensa, actas) | Organización académica |

## 5. Límites de este documento

- Las respuestas son del 04/11; las decisiones de la PO del 17, 19 y 23/11 prevalecen donde difieren.
- No hay confirmación escrita de Melissa fuera del cuestionario.
- Una fila «Cubierto» no equivale a aceptación de la Fundación ni a un ensayo del recorrido con la persona que presenta.
- No contiene datos personales ni expedientes reales.


## English traceability and open questions

The 4 November answers describe the Foundation’s process. The table above links each answer to the repository evidence at the stated baseline. **Covered** means the cited behavior exists in the platform. **Partial** means evidence or a decision is missing. **Difference** means the two descriptions differ. **Pending** means the Foundation has yet to answer. Release acceptance requires its own evidence.

| Block A | Platform evidence and open points |
|---|---|
| A1 · Intake channels | The platform records six source channels. Confirm which channels are tracked in HubSpot or Excel and whether the Foundation wants to consolidate them. |
| A2 · Sequence | Staff can review requirements in parallel during preselection. Confirm when this happens relative to the information session. |
| A3 · Requirements | A recommended workshop is advisory, and unmet mandatory requirements go to human review. Confirm the exercises, the supporting documents and any funder-specific requirements. |
| A4 · Time and volume | The calculator uses explicit time estimates by task type. The reporting threshold is 100 distinct applications with an eligible task. Validate the task catalogue and time ranges. |
| A5 · Exceptions | Staff can follow up a missed interview in CRM. Reminders in this flow are simulated. Withdrawal and rescheduling have separate recorded actions. |
| A6 · Roles and decisions | Authorised roles act within their scope, votes identify the decision-makers, and the quorum is configurable from one to five, with a default of two. Confirm who may register or decide, the minimum quorum and the audit expectations. |
| A7 · Documents | Formalisation requires an accepted place and accredited documentation. Review the existing A7 guide to identify documents, owners and the evidence of beneficiary status. |
| A8 · Automation measure | The PO proposed time saved as the measure on 17 November. The Foundation still needs to validate the catalogue and whether to measure by application or batch. Interview conclusions have a dedicated field. |
| A9 · Evidence | The questionnaire asks for more than 100 synthetic cases. The prefilter covered exactly 100, and the evaluator’s technical threshold is 100 distinct applications with an eligible task. Confirm whether the Foundation accepts 100 or requires more. A measured manual baseline and eligible completion evidence are pending. |
| A10 · MVP | Admissions, academic workflows, the assistant and synthetic support alerts have repository evidence. Confirm the simplified coordination and feedback flows against the demo scope. |
| A11 · Environment | Confirm whether the Foundation accepts the local fallback. Staging requires the G-ENV checks and approval. Confirm the arrangements after the defence. |
| A12 · Workflow diagram | Review the diagram with the Foundation and the selection team. Confirm whether the Foundation needs integration with its website or a separate application. |

Discuss the environment first, then the measurement unit and catalogue, the minimum acceptable number of synthetic cases, staff responsibilities and quorum, supporting documentation, funder requirements, intake tools and any website integration. Blocks B and C remain open, including oversight of dropout alerts, coordination indicators, licensing, the final rubric and records. The review records questions and evidence for the PO and the Foundation. It contains no personal data.
