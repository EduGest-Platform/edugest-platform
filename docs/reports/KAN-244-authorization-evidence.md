# KAN-244 — XSS, cross-authorization and audit / XSS, autorizaciones cruzadas y auditoría

Updates the validation limits of [KAN-244-discussion-api-boundaries.md](KAN-244-discussion-api-boundaries.md): its PostgreSQL cases had not been run locally, and browser rendering was not covered.

Actualiza los límites de [KAN-244-discussion-api-boundaries.md](KAN-244-discussion-api-boundaries.md): sus casos PostgreSQL no se habían ejecutado en local y el renderizado en navegador no estaba cubierto.

## Coverage / Cobertura

| Risk / Riesgo | Evidence / Evidencia |
|---|---|
| Stored markup in the API / Marcado guardado en la API | `test_discussion_security.py`: returned as JSON text with `nosniff`, absent from audit metadata / vuelve como texto JSON y no entra en la auditoría |
| Stored markup in the browser / Marcado en el navegador | `e2e/discussion-dossier.mjs` and `e2e/program-board-isolation.mjs`, added in PR 305 / añadidos en la PR 305. Not run for this report / no ejecutados para este informe |
| Program thread cross-access / Acceso cruzado en programa | `test_discussion_security.py` |
| Dossier thread, applicant who owns it and other scopes / Expediente: la persona dueña y otros ámbitos | New / Nuevo `test_discussion_dossier_security.py`: applicant, coder, other programme admissions, teacher and coordination get 403 on eight operations (create, list, read thread, read comments, reply, edit, delete, resolve), without content or a new `discussion.*` audit event / reciben 403 en las ocho operaciones, sin contenido ni eventos nuevos |
| Selection on a dossier of another call / Selección en un expediente de otra convocatoria | New / Nuevo: same programme and other programme, eight operations denied / mismo programa y otro programa, ocho operaciones denegadas |
| Authorized staff / Personal autorizado | New / Nuevo: admissions of the programme, selection of the call and administration read the comments; one audit event per view, with reader and thread / leen los comentarios y queda un evento por consulta, con lector e hilo |
| Revoked author, same session / Autoría revocada con la misma sesión | New / Nuevo: role revoked through `revoked_at`; all eight operations denied, including edit and delete of their own comment / las ocho operaciones denegadas, también sobre su propio comentario |

The seeded applicant account has no server application, so the new test links it to the owner of an existing one and checks through `/me/applications` that it sees that application.

La cuenta de aspirante del seed no tiene candidatura en el servidor; la prueba la enlaza con la persona dueña de una existente y comprueba en `/me/applications` que la ve.

## Evidence / Evidencia — 28/11/2026

Branch based on `dev@a8fd47c`. Disposable PostgreSQL 16 with pgvector, synthetic data only, Windows, Python 3.13. / Rama sobre `dev@a8fd47c`. PostgreSQL 16 desechable, solo datos sintéticos.

| Check, from `api/` / Comprobación | Result / Resultado |
|---|---|
| `pytest tests/test_discussion*.py` before this change / antes del cambio | 65 passed |
| `pytest tests/test_discussion*.py` with the new file / con el archivo nuevo | 76 passed |
| Injected fault: ignore `revoked_at` in `core/deps.py` / Fallo inyectado: ignorar `revoked_at` | The revocation test failed; reverted / La prueba de revocación falló; revertido |
| Injected fault: skip the permission check on the effective scope / Fallo inyectado: omitir la comprobación de ámbito | The other-programme admissions case failed (201 instead of 403); reverted. The other denied accounts hold no dossier permission at all, so an earlier check still blocks them / Falló el caso de captación de otro programa; revertido. Las otras cuentas no tienen ningún permiso de expedientes y las bloquea una comprobación anterior |
| `ruff check . --select E4,E7,E9,F` (0.17.6; CI pins 0.17.5) | passed |

No production code, contract or migration change. / Sin cambios de código de producción, contrato ni migraciones.

## Open points / Puntos abiertos

- Showing the author's name in threads is still a Product Owner decision (noted in PR 305). / Mostrar el nombre de la autoría sigue pendiente de la PO (anotado en la PR 305).
- Rate limiting of comments is not covered here. / La limitación de frecuencia de comentarios no se cubre aquí.
- Cross-review by Yohanna. / Revisión cruzada de Yohanna.
