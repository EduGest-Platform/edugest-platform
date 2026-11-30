# KAN-175 · Mensaje externo de no admisión / External non-admission message

Fecha / Date: 2026-11-28 · Base: `dev@c1bfce0` · Datos sintéticos / Synthetic data only.

## Decisión de PO / PO decision (2026-11-28)

**ES**

1. La comunicación externa de cada resultado (admitida, lista de espera, no admitida) es un **texto fijo** de un único catálogo: `api/app/modules/selection/external_message.py`. La función recibe solo el resultado, nunca la decisión ni su motivo, así que el motivo interno no puede llegar al mensaje.
2. La no admisión añade una **recomendación genérica de apoyo** (escribir al equipo de admisión). No promete reingreso: la regla de ingreso fuera de plazo sigue pendiente de Melissa.
3. El canal es la propia API de la persona solicitante: `GET /api/v1/me/applications/{id}/selection-outcome` devuelve `communication` (`code`, `message`, `support_recommendation`). Mientras haya solo votos pendientes, `communication` es `null`.
4. **Correo (KAN-50 / PR #278):** no se envía nada aquí. Cuando exista, debe reutilizar este catálogo; no puede componer texto propio ni incluir el motivo.
5. La interfaz muestra el texto del servidor en lugar de textos propios, para que web, API y correo digan lo mismo.

**EN**

1. The external wording of each outcome (admitted, waiting list, not admitted) is **fixed text** from a single catalogue: `api/app/modules/selection/external_message.py`. The function takes only the outcome, never the decision or its reason, so the internal reason cannot reach the message.
2. A non-admission adds a **generic support recommendation** (write to the admissions team). It promises no re-application: the late-intake rule is still pending with the client.
3. The channel is the applicant's own API: `GET /api/v1/me/applications/{id}/selection-outcome` returns `communication` (`code`, `message`, `support_recommendation`). While only pending votes exist, `communication` is `null`.
4. **E-mail (KAN-50 / PR #278):** nothing is sent here. When it exists it must reuse this catalogue; it may not compose its own text or include the reason.
5. The web view renders the server text instead of its own wording, so web, API and e-mail say the same thing.

## Cambios / Changes

- `OwnSelectionOutcome.communication` (contrato OpenAPI y `schema.gen.ts` regenerados / contract and generated client regenerated).
- `ApplicantSelectionOutcome.tsx` usa `communication`.
- Tras una renuncia o baja, la API conserva la decisión registrada cuando corresponde y devuelve `communication: null`. La vista informa de que la admisión terminó. / After resignation or withdrawal, the API keeps the recorded decision where applicable and returns `communication: null`. The view says that the admission ended.
- El recorrido HTTP de lista de espera verifica los mensajes públicos antes y después de la promoción, la ausencia del motivo interno y el aislamiento entre cuentas. / The HTTP waitlist journey verifies public messages before and after promotion, excludes the internal reason and checks account isolation.
- Pruebas / Tests: `api/tests/test_selection_external_message.py` (nuevo), `test_own_selection_outcome.py` y `test_selection_reason_privacy.py` (contrato completo del resultado propio, que ahora incluye `communication`); `applicantSelectionOutcome.test.tsx`.

## Evidencia / Evidence (2026-11-28)

PostgreSQL 16 con pgvector, desechable y local; Python 3.13 (CI usa 3.12). / Disposable local PostgreSQL 16 with pgvector.

Los resultados exactos están en el cuerpo del PR / Exact results are in the PR body.

## Límites / Limits

**ES** — No hay envío de correo ni canal externo distinto de la API propia. Las rutas listadas como «no cubiertas» en `KAN-175-reason-privacy.md` (resumen de selección, bandeja, agregados, asistente, auditoría) siguen sin prueba de fuga. La configuración de roles autorizados por convocatoria sigue pendiente (hoy solo el quórum es configurable). Revisión cruzada (Yohanna) y aceptación de PO pendientes.

**EN** — No e-mail or external channel other than the applicant's own API. The routes listed as "not covered" in `KAN-175-reason-privacy.md` (selection overview, inbox, aggregates, assistant, audit) still have no leak test. Per-call configurable authorised roles remain pending (only the quorum is configurable today). Cross-review (Yohanna) and PO acceptance are pending.
