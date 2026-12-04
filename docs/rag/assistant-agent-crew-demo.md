# Equipo de agentes del Asistente EduGest / EduGest Assistant agent team

## ES

El Asistente EduGest es el punto de entrada. En modo servidor, **Mentor** usa el chat documental existente: FastAPI conserva la autorización por rol y cohorte, las citas y la abstención. Gemini redacta solo si el despliegue ya lo tiene configurado; no se añade otro cliente, clave ni llamada al proveedor. Los accesos de **Revisor**, **Radar** y **Archivista** abren Entregas, Alertas y Documentos, con los permisos habituales. No publican feedback, importan señales, consultan GitHub ni indexan automáticamente. **Guía** no aparece entre los accesos del servidor. En la simulación docente, propone preparar una tutoría y deja el seguimiento en manos de Docencia.

Para probar los cinco juntos, inicia la web **sin** `VITE_GISTAR_API_URL`, elige **Docente → Asistente**, y pulsa **Simular recorrido**. Archivista entrega una fuente ficticia a Mentor; Revisor, Radar y Guía presentan propuestas para revisión humana. En **Sin fuente ni señal**, Mentor, Archivista y Radar se abstienen. Todo es determinista, sin llamadas a IA, red o escrituras de negocio. La simulación no está disponible en modo servidor.

## EN

The EduGest Assistant is the entry point. In server mode, **Mentor** uses the existing document chat: FastAPI retains role and cohort checks, citations and abstention. Gemini is only used when already configured on the server; no additional provider calls, keys or client are added. **Reviewer**, **Radar** and **Archivist** open Submissions, Alerts and Documents with existing permissions. They do not publish feedback, import signals, contact GitHub or index anything automatically. **Guide** is not a server shortcut. In the teacher simulation, it suggests preparing a tutoring meeting and leaves follow-up to the teacher.

To try all five, start the web app **without** `VITE_GISTAR_API_URL`, select **Teacher → Assistant**, and click **Run simulation**. Archivist passes a fictional source to Mentor; Reviewer, Radar and Guide produce items for human review. In **Without source or signal**, Mentor, Archivist and Radar abstain. No live AI, network, or product writes occur in the simulation. The simulation is unavailable in server mode.

## Alumnado / Learners

**ES:** En modo servidor, **Alumnado → Asistente → Ayuda para mis estudios** ofrece dos accesos. **Mentor** enfoca el chat documental para que la persona escriba una pregunta sobre un ejercicio; no la envía automáticamente. **Revisor** abre **Mis entregas → Feedback de la entrega**: se mantienen la matrícula propia y la publicación por Docencia como condiciones del flujo existente. No hay un lector nuevo de notas ni se envía el feedback al modelo. El panel docente, las alertas y la simulación local no cambian. El PDF incluye capturas de ambos recorridos simulados.

**EN:** In server mode, **Learner → Assistant → Help with my studies** offers two shortcuts. **Mentor** focuses the existing document chat so the learner can ask about an exercise; it never submits a prompt automatically. **Reviewer** opens **My submissions → Submission feedback**, preserving the existing own-enrollment and teacher-publication rules. No new grades reader is added and feedback is not sent to the model. The teacher panel, alerts, and local simulation are unchanged. The PDF includes screenshots of both simulated journeys.

### Simulación local para alumnado / Local learner simulation

**ES:** Sin API, abre **Alumnado → Asistente → Simular recorrido**. En el caso con evidencia, Archivista comparte el enunciado ficticio con Mentor, Revisor muestra feedback propio ficticio ya publicado, Radar recuerda un plazo personal (no una alerta de abandono) y Guía sugiere el siguiente paso. En el segundo caso faltan enunciado y feedback publicado: Mentor, Archivista y Revisor se abstienen; Radar y Guía solo muestran el recordatorio y la orientación que siguen disponibles. No hay notas, borradores docentes, expediente de terceros ni escrituras.

**EN:** Without the API, open **Learner → Assistant → Run simulation**. In the evidence case, Archivist passes the fictional brief to Mentor, Reviewer displays fictional published feedback on the learner’s own work, Radar reminds them about a deadline (not a dropout alert), and Guide suggests a next step. Without the brief and published feedback, Mentor, Archivist and Reviewer abstain; Radar and Guide only show the remaining reminder and guidance. No grades, teacher drafts, third-party records or writes.

## Alcance y hoja de ruta / Scope and roadmap

**ES:** El panel de servidor **Herramientas de Docencia** reúne accesos a pantallas existentes. No añade agentes que se repartan trabajo ni modifica el orquestador de pasos fijos del [ADR-0005](../adr/0005-stack-ia-asistente-es.md). Los intercambios entre tarjetas solo ocurren en la simulación local. El prototipo queda fuera de la versión de la defensa.

**EN:** The **Teaching tools** panel in server mode links to existing screens. It does not add agents that delegate work to one another or change the fixed-step orchestration in [ADR-0005](../adr/0005-stack-ia-asistente-en.md). Handoffs between cards only occur in the local simulation. The prototype is outside the defence release scope.

**ES:** Como propuesta futura, explorar un servidor *Model Context Protocol* (MCP) para que el alumnado conecte su propio asistente de IA y consulte, en solo lectura, los enunciados de su cohorte y el feedback publicado de sus propias entregas. Requiere una decisión de Producto y una revisión de arquitectura y privacidad. El servidor tendría que autenticar a cada persona y comprobar matrícula, permisos y publicación en cada consulta; no expondría borradores, alertas, datos de otras personas ni acciones de escritura. Este PR no implementa MCP.

**EN:** For future work, explore a *Model Context Protocol* (MCP) server so learners can connect their own AI assistant and read their cohort’s exercise briefs and published feedback on their own submissions. This requires a Product decision and architecture and privacy review. The server would have to authenticate the learner and check enrollment, permissions and publication on every request; it would not expose drafts, risk alerts, anyone else’s records or write actions. This PR does not implement MCP.

## Reproducción / Reproduction

```bash
pnpm dev --host 127.0.0.1 --port 5173
# In another terminal / En otra terminal:
WEB_URL=http://127.0.0.1:5173/ CHROME_BIN=chromium node e2e/assistant-crew.mjs
```

Optional API-mode UI test / Prueba opcional de UI en modo API:

```bash
VITE_GISTAR_API_URL=http://127.0.0.1:5175 pnpm dev --host 127.0.0.1 --port 5175
# Run with both Vite servers started / Ejecutar con los dos Vite iniciados:
WEB_URL=http://127.0.0.1:5173/ CREW_API_WEB_URL=http://127.0.0.1:5175/ CHROME_BIN=chromium node e2e/assistant-crew.mjs
```

The second test intercepts the API in Chromium, including session and streamed response. It verifies the client wiring, not a live Gemini run or backend authorisation. / La segunda prueba intercepta la API en Chromium, incluida la sesión y la respuesta en streaming. Verifica la conexión del cliente, no una ejecución real de Gemini ni la autorización del servidor.

[Asistente documental / Document assistant](assistant-ask-en.md) · [Modelo de abandono / Dropout model](../reports/KAN-210-dropout-model-card.md)
