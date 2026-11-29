# KAN-106 · Evidencia de candidatura sin cuenta / Evidence for applying without an account

- **Decisión / Decision:** [ADR-0009](../adr/0009-application-without-account-and-secure-recovery.md)
- **Base:** `origin/dev` `7fcd99e` · 28/11/2026 · datos sintéticos / synthetic data only
- **Alcance / Scope:** documento y pruebas; sin cambios de producto, contrato ni migraciones / document and tests; no product, contract or migration change
- **Revisión cruzada (Anas) / Cross-review (Anas):** **pendiente / pending**

## Español

### Qué pedía el ticket

Decidir si la solicitud exige cuenta y cómo se recupera. La PO lo decidió el 17/11 y pidió comprobar el impacto en UI, contrato y privacidad. La implementación de la recuperación es de tareas posteriores.

### Comprobaciones automáticas

Archivo: `api/tests/test_applicant_access_boundaries.py` (10 casos).

| Qué se comprueba | Prueba |
|---|---|
| El recibo anónimo no trae credencial ni abre sesión | `test_anonymous_receipt_carries_no_credential_and_starts_no_session` |
| Código e identificador no sirven en `Authorization` (Bearer o Basic), cookie ni parámetros: 401 en lista propia, resultado, expediente y búsqueda | `test_receipt_values_do_not_work_as_a_credential_in_any_transport` |
| Las operaciones anónimas son una lista cerrada y revisada | `test_anonymous_operations_are_a_reviewed_closed_list` |
| Aspirante y coder ven la suya (control positivo) y no la anónima | `test_a_signed_in_person_sees_their_own_application_and_not_an_anonymous_one` |
| Un aspirante no distingue una candidatura ajena de un identificador inexistente | `test_an_applicant_cannot_tell_a_foreign_application_from_an_unknown_one` |
| Coincidir el correo no entrega la candidatura a la cuenta | `test_matching_email_alone_does_not_hand_an_anonymous_application_to_an_account` |
| Un correo ocupado bloquea un segundo envío, también con sesión y en alta manual (comportamiento actual, P1/P2) | `test_a_taken_email_blocks_a_second_intake_from_everyone_including_its_owner` |

Ya existían y se citan: la unión solo tras decisión humana (`test_an_anonymous_application_reaches_an_account_only_after_a_human_decision`), el alta pública sin cuenta ni rol (`test_public_inscription_creates_no_account_and_no_role`), el 401 en toda operación no pública (`test_every_non_public_operation_answers_401_without_usable_credentials`) y el código secuencial (`test_public_inscription_creates_person_application_event_and_audit`).

**Las pruebas detectan fallos.** Se introdujeron dos defectos en una copia desechable del código:

| Defecto introducido | Resultado |
|---|---|
| La lista propia deja de filtrar por titular | 2 casos en rojo (aspirante y coder) |
| El envío anónimo se une al registro con el mismo correo | 1 caso en rojo |

### Resultados

Ejecutadas en un contenedor desechable con Python 3.12 y PostgreSQL 16 + pgvector.

```sh
# desde / from api/
ruff check . --select E4,E7,E9,F
pytest tests/test_applicant_access_boundaries.py tests/test_applications.py \
  tests/test_public_routes_auth.py tests/test_contract.py tests/test_own_selection_outcome.py \
  tests/test_identity_review.py tests/test_registration_validation.py tests/test_rbac_matrix.py
```

| Base | Pruebas / Tests | Resultado / Result (28/11/2026) |
|---|---|---|
| `a8fd47c` | Los 8 archivos del comando / the 8 files above | `ruff` 0.17.5: PASS · **152 passed**, 0 failed (12 min 27 s) |
| `7fcd99e` (`dev` sincronizado después / synced afterwards; solo cambios de feedback docente, incluido OpenAPI / teacher-feedback changes only, OpenAPI included) | `test_applicant_access_boundaries.py`, `test_contract.py`, `test_public_routes_auth.py` | `ruff`: PASS · **33 passed**, 0 failed |

Las dos comprobaciones con defectos introducidos se hicieron sobre `5da69ea` y se repitieron sobre `a8fd47c` con el archivo de pruebas final: mismo resultado, y 10 de 10 en verde al restaurar el código. / The two planted-defect checks ran on `5da69ea` and again on `a8fd47c` with the final test file: same result, and 10 of 10 green once restored.

La suite completa de la API **no se ejecutó en local**; queda para la CI del PR. Web (`tsc`, Vitest) y E2E: **no ejecutados**, porque el cambio no toca código web.

### Comprobación en navegador

API y web locales sobre una base sintética propia, en modo API.

1. Envío sin sesión con el correo de la cuenta sintética `aspirante-01`: `201`, código `IA27A-0051`, sin cookie ni `sessionStorage` (`localStorage` solo guarda el tema, el idioma y la demo local). [Captura](KAN-106/anonymous-receipt.jpg).
2. Después, inicio de sesión con esa cuenta: «Mi candidatura» no la muestra. [Captura](KAN-106/account-same-email-empty-list.jpg).

Las peticiones a la API del recorrido respondieron 200 o 201 y la consola no mostró errores. Se hizo sobre `a8fd47c`, con el selector de idioma y tema en la pantalla de acceso; la interfaz se revisó en español.

### Impacto en UI (para la revisión de Anas)

La web no ofrece crear cuenta ni recuperar contraseña o candidatura, así que no promete nada que no exista. Dos textos pueden confundir. **No se cambian en este ticket:**

| # | Hallazgo | Propuesta |
|---|---|---|
| U1 | El recibo anónimo no dice que se guarde el código ni que todavía no se puede consultar en línea. «Queda registrada en el historial» no indica quién puede verlo. | Añadir esa frase cuando no haya sesión. |
| U2 | Quien envió sin sesión y entra después lee «Aún no has enviado ninguna candidatura», aunque haya enviado una. | «No hay candidaturas vinculadas a esta cuenta», sin insinuar que exista otra. |

### Impacto en contrato

Sin cambios. Dos huecos que ya existían en `contracts/openapi.json` para `POST /api/v1/applications`:

- Documenta 201, 404 y 422, pero **no 409** (correo repetido o convocatoria que no admite inscripciones).
- Declara `HTTPBearer` sin alternativa anónima, así que parece exigir sesión.

### Impacto en privacidad

Los riesgos P1 (el 409 revela inscripciones y probar un correo lo ocupa), P2 (bloqueo con correo ajeno, sin resolución en la aplicación), P3 (alta sin límite de peticiones en la aplicación; no se revisó el proveedor), P6 (unión sin verificación definida ni forma de deshacerla) y P7 (no hay verificación de correo) quedan como decisiones abiertas en el ADR, junto con P4 y P5.

Fuera de este ticket, observado **solo leyendo el código**: los `GET` de revisión de requisitos, ejecuciones de automatización, recordatorios simulados, decisiones de preselección y decisiones de selección cargan la candidatura antes de comprobar el permiso. Con sesión sin permiso, un UUID inexistente (404) se distingue de uno ajeno (403). No se vio que devuelvan datos. Conviene una tarea aparte.

### Revisiones automáticas previas

Se pasaron los revisores de QA, seguridad y arquitectura (solo lectura, sin ejecutar pruebas). **No sustituyen la revisión cruzada humana.**

| Hallazgo | Corrección |
|---|---|
| El ADR decía que no se puede unir una candidatura anónima a una cuenta; el personal sí puede | Corregido; añadida P6 |
| Aserciones que podían pasar con listas vacías o con un 404 de ruta | Control positivo, código de error exacto y estado esperado por ruta |
| Faltaban formas de enviar la credencial | Añadidas Basic, cookie y parámetros |
| La prueba de superficie pública prometía más de lo que comprobaba | Ahora fija la lista completa |
| La prueba de códigos consecutivos ataba una debilidad (y la PO prevé otro formato, D7) | Eliminada |
| La mitigación propuesta en P2 no existía | Reescrita |
| Huecos en los criterios de recuperación | Añadidos los criterios 9–14 |
| Faltaba este informe | Añadido |

## English

### What the ticket asked

Decide whether applying requires an account and how an application is recovered. The PO decided on 17 November and asked to check the UI, contract and privacy impact. Building recovery belongs to later tasks.

### Automated checks

The 10 cases in `api/tests/test_applicant_access_boundaries.py` show that: the anonymous receipt carries no credential and opens no session; receipt code and id fail as Bearer, Basic, cookie or query parameters (401); the public surface is a closed list; an applicant and a learner see their own application (positive control) but not the anonymous one; an applicant cannot tell a foreign application from an unknown id; a matching email alone does not hand the file to the account; and a taken email blocks a second intake (current behaviour, P1/P2). Existing tests cover linking only after a human decision, no account or role on public intake, 401 on every non-public operation and sequential codes (names in the Spanish section).

**The tests catch defects.** In a disposable copy of the code, removing the owner filter from the own list turned 2 cases red, and joining anonymous intake to the record with the same email turned 1 case red.

### Results

On 28 November, in a disposable container (Python 3.12, PostgreSQL 16 + pgvector): on `a8fd47c`, `ruff` 0.17.5 passed and the eight files in the command above gave **152 passed**, 0 failed; after syncing to `7fcd99e`, the new, contract and public-route files gave **33 passed**. The full API suite was **not run locally** and is left to PR CI. Web (`tsc`, Vitest) and E2E were **not run**: no web code changes.

### Browser check

Local API and web on a dedicated synthetic database, base `a8fd47c`, interface checked in Spanish. (1) Signed-out submission with the email of the synthetic `aspirante-01` account: `201`, code `IA27A-0051`, no cookie or `sessionStorage` (`localStorage` only holds theme, language and the local demo) ([screenshot](KAN-106/anonymous-receipt.jpg)). (2) Then sign-in with that account: "My application" does not show it ([screenshot](KAN-106/account-same-email-empty-list.jpg)). The API requests answered 200 or 201 and the console showed no errors.

### UI impact (for Anas's review)

The web offers no sign-up and no password or application recovery, so it promises nothing missing. Two texts can mislead and are **not changed here**: U1, the anonymous receipt does not say to keep the code or that online lookup is not available yet; U2, someone who applied signed-out and then signs in reads "you have not sent any application". Suggested wording: "no applications are linked to this account", without hinting that another one exists.

### Contract impact

No change. Two existing gaps for `POST /api/v1/applications`: **409 is undocumented** (duplicate email or closed call), and `HTTPBearer` is declared with no anonymous alternative.

### Privacy impact

P1, P2, P3, P6 and P7 (no email verification exists) stay open in the ADR, with P4 and P5. P3 was checked in the application only, not at provider level. Outside this ticket and **from reading code only**: the requirement-review, automation-execution, simulated-reminder, preselection-decision and selection-decision `GET`s load the application before checking permission, so a signed-in user without permission can tell an unknown UUID (404) from a foreign one (403). No data was seen returned. It deserves a separate task.

### Automated pre-review

QA, security and architecture reviewer agents ran read-only and ran no tests. **They do not replace the human cross-review.** Fixed from their findings: a false ADR claim about linking (P6 added); assertions that could pass vacuously; missing credential transports; an overstated public-surface test; a test that pinned consecutive codes; a non-existent P2 mitigation; gaps in the recovery criteria (9–14 added); and this missing report.
