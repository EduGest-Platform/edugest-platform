# Equipo de agentes del Asistente EduGest / EduGest Assistant agent team

## ES

El Asistente EduGest es el punto de entrada. En modo servidor, **Mentor** usa el chat documental existente: FastAPI conserva la autorización por rol y cohorte, las citas y la abstención. Gemini redacta solo si el despliegue ya lo tiene configurado; no se añade otro cliente, clave ni llamada al proveedor. Los accesos de **Revisor**, **Radar** y **Archivista** abren Entregas, Alertas y Documentos, con los permisos habituales. No publican feedback, importan señales, consultan GitHub ni indexan automáticamente. **Guía** solo está en el prototipo local y no puntúa postulantes ni decide admisiones.

Para probar los cinco juntos, inicia la web **sin** `VITE_GISTAR_API_URL`, elige **Docente → Asistente**, y pulsa **Simular recorrido**. Archivista entrega una fuente ficticia a Mentor; Revisor, Radar y Guía presentan propuestas para revisión humana. En **Sin fuente ni señal**, Mentor, Archivista y Radar se abstienen. Todo es determinista, sin llamadas a IA, red o escrituras de negocio. La simulación no está disponible en modo servidor.

## EN

The EduGest Assistant is the entry point. In server mode, **Mentor** uses the existing document chat: FastAPI retains role and cohort checks, citations and abstention. Gemini is only used when already configured on the server; no additional provider calls, keys or client are added. **Reviewer**, **Radar** and **Archivist** open Submissions, Alerts and Documents with existing permissions. They do not publish feedback, import signals, contact GitHub or index anything automatically. **Guide** runs only in the local prototype and never scores applicants or decides admissions.

To try all five, start the web app **without** `VITE_GISTAR_API_URL`, select **Teacher → Assistant**, and click **Run simulation**. Archivist passes a fictional source to Mentor; Reviewer, Radar and Guide produce items for human review. In **Without source or signal**, Mentor, Archivist and Radar abstain. No live AI, network, or product writes occur in the simulation. The simulation is unavailable in server mode.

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
