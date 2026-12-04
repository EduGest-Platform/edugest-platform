# Incremento F7 · Flujo de renuncia y baja visible en la web

**Fecha:** 2026-11-30 · **Estado:** PROPUESTO, sin commit ni PR · **Alcance:** frontend. Sin cambios de API, contrato ni migraciones.

**EN summary:** KAN-164 shipped the API to record a resignation or voluntary withdrawal but «no web operation». This adds the staff panel in the application dossier and shows released places in the selection panel. The server still decides the kind, frees one place and never promotes anybody.

## Problema

- La API registra renuncia/baja (`POST /applications/{id}/admission-withdrawals`) pero ningún perfil podía hacerlo desde la web (KAN-164: «no hay operación web»).
- Los avisos de plazas liberadas (`vacancies`) llegaban en `selection-overview` y no se mostraban.
- La pipeline de abandono con MLflow (`ml/dropout`) es offline y sintética; no está conectada a la API (ver `ml/README.md`). Este incremento no la toca.

## Qué añade

- `src/gistar/withdrawal.ts`: reglas puras (quién, cuándo, resultado 201/200/rechazo/incierto, guarda del formulario, texto de plazas liberadas).
- `src/gistar/views/api/ServerWithdrawal.tsx`: panel «Renuncia o baja» en la fase 5 del expediente, solo con la etapa `admitida` y para `admin`, `seleccion` y `coordinacion` (decisión PO 26/11). El servidor comprueba el ámbito; un 403 se muestra con su mensaje.
- Motivo obligatorio (máx. 500, «sin datos de salud ni situación personal») y confirmación explícita. Un envío repetido es seguro: devuelve el primero sin liberar otra plaza.
- `ServerSelection.tsx`: lista «Plazas liberadas» con la fecha hasta la que se pueden ocupar y la nota «no promociona a nadie».
- `ApiAdmissions.tsx`: monta el panel, protege el borrador al salir y recarga el expediente tras registrar.

## Reglas respetadas

Nadie registra su propia salida (lo aplica el servidor); la renuncia o baja la decide el servidor; no se promociona a nadie; el historial se conserva; el motivo no se muestra al aspirante.

## Evidencia ejecutada (2026-11-30, sandbox)

| Comprobación | Resultado |
|---|---|
| `pnpm exec tsc --noEmit -p tsconfig.json` | OK |
| `pnpm test` | OK: 377/377 (27 nuevas en `withdrawal.test.tsx`) |
| `pnpm build` | OK |
| pytest/PostgreSQL, E2E en navegador, revisión de accesibilidad | **NOT_RUN** |

## Pendiente (decisión PO)

1. Salida desde la matrícula para el equipo docente: la ruta existe, pero la alerta de apoyo no expone `enrollment_id`; requiere cambio de API.
2. Pantalla de alertas de abandono (`alertas`): hoy solo conecta a la API para el rol `docente`.
3. Mostrar scores del modelo de abandono: bloqueado hasta que exista adaptador (KAN-173) y definición aprobada (KAN-114).

## Revisión PR #368 — 01/12/2026 / Review follow-up

**ES** — Una salida confirmada o recuperada (`201`/`200`) incrementa una revisión de lectura del panel de selección. Se consultan de nuevo el historial y `selection-overview`, sin cambiar la clave del componente ni borrar propuesta, cohorte o motivo. Mientras se actualiza, el panel lo anuncia y no permite enviar un voto con la lectura pendiente. Los fallos de lectura se muestran y permiten actualizar de nuevo. La generación de las escrituras queda separada de las recargas para no descartar una respuesta de voto por una actualización de plazas.

**EN** — A recorded or replayed departure (`201`/`200`) invalidates the mounted selection panel's reads. History and seat overview are fetched again without remounting or resetting the decision/cohort/reason draft. Pending reads are announced and voting is disabled until refreshed. Read errors remain actionable. Write lifetime is independent of read refreshes, so an overview update does not discard an in-flight vote response.

**VERIFIED_RUNNING:** TypeScript; 377 web tests; production build (existing chunk warnings); **22/22 synthetic browser integration checks** using the real selection and withdrawal components, with 201, 200, 403 and 503 responses. No dossier reopening is needed in the fixture; drafts survive, counts and vacancy appear on success, and refusals/uncertain results do not trigger success refresh. The regression is included in the web CI job.

**CODE_PRESENT_NOT_RUN:** authenticated full-dossier/backend E2E and fresh CI completion. The fixture uses synthetic browser responses, not PostgreSQL or real accounts. No API/migration/permission changes.

Run the local browser regression / Ejecutar la regresión local:

```bash
VITE_GISTAR_API_URL=http://127.0.0.1:8897 pnpm dev --host 127.0.0.1 --port 8897
# In another terminal / En otra terminal:
WEB_URL=http://127.0.0.1:8897/ CHROME_BIN=chromium node e2e/withdrawal-refresh.mjs
```

Set `CHROME_BIN` to a local Chrome/Chromium executable on Windows. The HTML/TSX harness is under `e2e/fixtures` and is not a production entry point. / En Windows, indicar la ruta local de Chrome/Chromium; el harness no forma parte de la entrada de producción.
