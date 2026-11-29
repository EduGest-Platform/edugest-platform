# KAN-154 — Exceptional condition and ethical record / Condición excepcional y registro ético

PF2-ADM-03-T04 · story / historia KAN-46 · owner / responsable: Elizabeth · cross-review / revisión cruzada: Yohanna (pending / pendiente).

Tests and documentation only: no product code, contract or migration change. Synthetic data. / Solo pruebas y documentación: sin cambios de producto, contrato ni migración. Datos sintéticos.

## ES

### Qué se comprueba

Los criterios son los de la historia KAN-46. «Previa» es cobertura que ya estaba en `dev`.

| Criterio | Cobertura previa | Añadido en KAN-154 (`test_requirement_exception_ethics.py`) |
|---|---|---|
| Se conservan persona revisora y motivo | `test_requirement_reviews.py`; recorrido de PR [#236](https://github.com/EduGest-Platform/edugest-platform/pull/236) (abrir y aprobar) | Rechazar una excepción y revocar una aprobada conservan cada entrada, con su persona, motivo y fecha; una aprobación no se reabre sin revocarla |
| Un requisito que falta activa revisión humana, sin rechazo automático | `test_requirement_prefilter.py`; PR [#237](https://github.com/EduGest-Platform/edugest-platform/pull/237) | Tras rechazar la excepción no cambian etapa, decisiones ni matrículas, y el prefiltro vuelve a pedir revisión humana |
| Permisos y ámbito en servidor | 401/403 y aislamiento entre convocatorias en la primera escritura | Nadie fuera de ámbito ni sin sesión puede aprobar o rechazar una excepción abierta; coordinación y docente pueden deshacerla, pero no revisar el requisito |
| Registro íntegro con dos personas a la vez | Versión desfasada, en secuencia | Dos resoluciones simultáneas en PostgreSQL: una 200, otra 409 por versión desfasada, una sola entrada nueva en historial y auditoría |
| Registro ético: el motivo no se filtra | Auditoría y expediente con resultados `met` / `not_met` | El motivo de apertura y el de aprobación, ambos guardados, no aparecen en logs, errores 403/409/422, auditoría ni registro de convocatoria a selección |
| Requisitos configurados por convocatoria | `test_call_requirements.py` (KAN-135) | Sin cambios |

### Decisión de la PO (27/11/2026)

Deshacer una excepción incluye dejarla en «no cumple», así que coordinación y docente pueden hacerlo dentro de su ámbito. Fuera de una excepción no registran «cumple» ni «no cumple». Aclara la decisión del 18/11; el comportamiento del producto no cambia.

### Evidencia (local, Windows 10, Python 3.13.15, PostgreSQL 16 + pgvector en un contenedor desechable)

| Comprobación | Resultado |
|---|---|
| 5 archivos de requisitos (nuevo, recorrido, revisiones, prefiltro, catálogo) sobre `dev` `7fcd99e` | PASS: 98 pruebas |
| Archivo nuevo en su versión final (tras un ajuste de legibilidad posterior) | PASS: 9 pruebas |
| `ruff check . --select E4,E7,E9,F` en `api/` | PASS |
| Suite API completa, web, E2E | NOT_RUN en local; se ejecutan en el CI de la PR |

**¿Detectan fallos?** Se rompió el backend a propósito, de una forma cada vez, y se restauró después (ejecutado sobre `dev` `ba146de`):

| Rotura introducida | ¿La prueba falla? |
|---|---|
| Quitar el bloqueo de fila (`FOR UPDATE`) | Sí |
| Quitar la comprobación de versión | Sí |
| Exigir `requirements.review` para deshacer una excepción | Sí (4 casos) |
| Copiar el motivo en la auditoría | Sí |
| Que un «no cumple» cambie la etapa | Sí |
| Que un 422 devuelva lo enviado | Sí |

### Revisión previa asistida por IA (no sustituye la revisión cruzada)

Agentes de QA, seguridad y arquitectura más `/code-review high`: sin bloqueos. Corregido antes de publicar: faltaba el caso docente; el 409 podía venir de otra regla; el motivo de aprobación nunca llegaba a guardarse; los 422 no llevaban el motivo en el campo que fallaba; mejoras menores de diagnóstico y legibilidad.

### Pendiente fuera de KAN-154 (hallazgos, no corregidos aquí)

1. `requirement_review_revision` es inmutable solo porque la API no la modifica: no hay trigger que impida `UPDATE` o `DELETE` (el catálogo y la auditoría sí lo tienen). Antes hay que decidir retención, borrado y cascadas.
2. Un 403 o 409 no genera evento de auditoría.
3. Para decisión de la PO: la misma persona puede abrir y aprobar una excepción; quien solo tiene permiso de excepción puede abrirla y deshacerla, dejando «no cumple»; se puede cambiar después de un resultado final; un docente de cualquier cohorte de la convocatoria lee los motivos de todas sus candidaturas.
4. El motivo codificado con nota libre restringida (PO 19/11) sigue sin implementar; el aviso del campo es hoy la única barrera contra datos sensibles.
5. «El taller opcional solo suma según regla validada» (KAN-46) no tiene regla validada ni prueba.

## EN

### What is checked

Criteria come from story KAN-46. "Earlier" is coverage already in `dev`.

| Criterion | Earlier coverage | Added by KAN-154 (`test_requirement_exception_ethics.py`) |
|---|---|---|
| Reviewer and reason are kept | `test_requirement_reviews.py`; journey from PR [#236](https://github.com/EduGest-Platform/edugest-platform/pull/236) (open and approve) | Rejecting an exception and revoking an approved one keep every entry with person, reason and date; an approval cannot be reopened without revoking it |
| A missing requirement triggers human review, never automatic rejection | `test_requirement_prefilter.py`; PR [#237](https://github.com/EduGest-Platform/edugest-platform/pull/237) | After rejecting the exception, stage, decisions and enrolments are unchanged, and the prefilter asks for human review again |
| Server-side permission and scope | 401/403 and cross-call isolation on the first write | No out-of-scope or anonymous caller can approve or reject an open exception; coordination and teachers can undo it but cannot review the requirement |
| One consistent record when two people act at once | Stale version, sequential | Two simultaneous resolutions on PostgreSQL: one 200, one stale-version 409, a single new history and audit entry |
| Ethical record: the reason does not leak | Audit and dossier with `met` / `not_met` | The saved opening and approval reasons stay out of logs, 403/409/422 errors, audit and the invitation-to-selection record |
| Requirements configured per call | `test_call_requirements.py` (KAN-135) | Unchanged |

### PO decision (27/11/2026)

Undoing an exception includes leaving it as not met, so coordination and teachers may do it within their scope. Outside an exception they cannot record met or not met. This clarifies the 18/11 decision; product behaviour is unchanged.

### Evidence (local, Windows 10, Python 3.13.15, PostgreSQL 16 + pgvector in a disposable container)

| Check | Result |
|---|---|
| 5 requirement test files (new, journey, reviews, prefilter, catalogue) on `dev` `7fcd99e` | PASS: 98 tests |
| New file in its final version (after a later readability change) | PASS: 9 tests |
| `ruff check . --select E4,E7,E9,F` in `api/` | PASS |
| Full API suite, web, E2E | NOT_RUN locally; they run in the PR's CI |

**Do they detect failures?** The backend was broken on purpose, one change at a time, then restored (run on `dev` `ba146de`):

| Injected breakage | Does a test fail? |
|---|---|
| Remove the row lock (`FOR UPDATE`) | Yes |
| Remove the version check | Yes |
| Require `requirements.review` to undo an exception | Yes (4 cases) |
| Copy the reason into the audit event | Yes |
| Make "not met" change the stage | Yes |
| Make a 422 echo the input | Yes |

### AI-assisted pre-review (does not replace the cross-review)

QA, security and architecture agents plus `/code-review high`: nothing blocking. Fixed before publishing: the teacher case was missing; the 409 could come from another rule; the approval reason was never actually saved; the 422 requests did not carry the reason in the failing input; minor diagnostics and readability.

### Open outside KAN-154 (findings, not fixed here)

1. `requirement_review_revision` is immutable only because the API never changes it: no trigger blocks `UPDATE` or `DELETE` (the catalogue and the audit log have one). Retention, erasure and cascades need a decision first.
2. A 403 or 409 records no audit event.
3. For the PO: one person can open and approve an exception; someone with only the exception permission can open and undo one, leaving "not met"; changes are allowed after a final outcome; a teacher of any cohort fed by the call can read the reasons of all its applications.
4. The coded reason with a restricted free note (PO, 19/11) is still not implemented; the field notice is today the only barrier against sensitive data.
5. "The optional workshop only adds under a validated rule" (KAN-46) has neither a validated rule nor a test.
