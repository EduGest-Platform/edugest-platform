# ADR-0009 · Candidatura sin cuenta y recuperación segura / Applying without an account and secure recovery

- **Ticket:** KAN-106 (PF2-WEB-03-T01) · historia / story KAN-41
- **Estado / Status:** modalidad **aceptada** por la PO el 17/11/2026 · recuperación **propuesta, no implementada** · **pendiente** la revisión cruzada de Anas / modality **accepted** by the PO on 17/11/2026 · recovery **proposed, not implemented** · Anas's cross-review **pending**
- **Evidencia / Evidence:** [informe KAN-106](../reports/KAN-106-application-access-evidence.md)
- **Relacionado / Related:** [ADR 0003](0003-sesiones-opacas-y-rbac-por-ambito.md) · [decisión D1](../producto/decisiones-po-2026-11-19-acceso-tablero.md) (el aspirante se mantiene) · [contrato de inscripción](../producto/kan-111-public-intake-contract.md)

## Español

### Contexto

El formulario público admite envíos sin sesión y devuelve un recibo con código. Quien envía así no tiene forma de volver a consultar su candidatura. Había que decidir entre exigir cuenta desde el inicio o permitir el envío sin cuenta con recuperación posterior.

### Decisión (PO, 17/11/2026)

1. Se puede enviar una candidatura **sin crear cuenta**.
2. La recuperación se habilitará **después**, con un mecanismo seguro.
3. El código de recibo **identifica** el expediente. **No autoriza** a consultar datos personales.

**Alternativa no elegida:** cuenta obligatoria desde el inicio. *Valoración de este ADR; la PO no dejó escritos sus motivos:* evitaba una recuperación aparte, pero añadía un paso antes de inscribirse y exigía registro y recuperación de contraseña, que no existen.

### Estado actual

| Capacidad | Estado |
|---|---|
| Enviar sin sesión (`POST /applications`) | Implementada |
| Ver las propias candidaturas con sesión (`GET /me/applications` y su resultado) | Implementada |
| Crear cuenta desde la web o la API | **No existe**: en `api/app` solo el seed crea cuentas |
| Cambiar o recuperar contraseña | **No existe** |
| Recuperar una candidatura enviada sin cuenta | **No existe** |
| Unir una candidatura anónima a una cuenta | **No hay unión automática ni de autoservicio**, tampoco si el correo coincide. **Sí** la hace el personal: al decidir «misma persona» (KAN-274, auditado), la candidatura pasa a ese registro y, si tiene cuenta, la cuenta la ve |

### Reglas que se deben mantener

- Ni el código ni el identificador del recibo sirven como credencial. El código es **secuencial por convocatoria**, así que se puede adivinar.
- Una coincidencia de correo, por sí sola, no une una candidatura con una cuenta: el formulario no demuestra que quien escribe el correo sea su titular. La unión es una decisión humana auditada (KAN-274) que **concede acceso** a la cuenta de destino. La decisión tampoco demuestra quién envió el formulario (ver P6). No hay operación para deshacerla.

### Diseño propuesto para la recuperación (tarea posterior)

Enlace de un solo uso enviado por correo. La propuesta técnica anotada en Jira el 17/11 pide un **correo verificado**, y **hoy no hay verificación de correo**: solo existe el que se escribió en la candidatura. Abrir el enlace demuestra acceso a ese buzón **en ese momento**; no demuestra que su titular enviara el formulario. Si ese primer uso basta como verificación está por decidir (P7).

Criterios de aceptación; cada uno necesita una prueba:

1. La respuesta al pedir la recuperación es idéntica (estado y cuerpo) exista o no la candidatura, y su tiempo no permite distinguirlas.
2. El enlace es de un solo uso, aleatorio, con caducidad corta; se guarda solo su hash. Un enlace usado, caducado o sustituido falla igual que uno inventado.
3. Límite de peticiones por correo y por origen, y de intentos de canje.
4. El enlace da acceso de solo lectura a **una** candidatura, con los campos de `ApplicationSelfView`: sin CRM, notas, revisión de duplicados ni otras candidaturas.
5. No crea cuentas ni roles y no une registros `Person`, tampoco con correo repetido.
6. El secreto no aparece en logs, auditoría ni analítica, y el canje no lo envía en una URL que el servidor registre.
7. Petición, canje y rechazo quedan auditados solo con identificadores.
8. En la demo, el correo es una bandeja simulada con direcciones sintéticas. El envío real necesita aprobación aparte.
9. Abrir el enlace (`GET` o `HEAD`, también un escáner de correo o una vista previa) no consume el secreto ni da acceso. El canje es un `POST` explícito y atómico: de dos simultáneos solo triunfa uno.
10. Tras el canje, el servidor emite un permiso nuevo, corto, de solo lectura y ligado a un identificador de candidatura. No es una sesión de cuenta (`/auth/me` y `/me/applications` responden 401). El servidor genera el identificador del permiso y nunca acepta uno elegido por el cliente; ningún dato del cliente cambia la candidatura ligada. La tarea de implementación documentará cómo encaja con el [ADR-0003](0003-sesiones-opacas-y-rbac-por-ambito.md).
11. El secreto viaja en el fragmento de la URL y después en el cuerpo del `POST`; se borra del historial y la página no carga scripts de terceros.
12. Los límites responden igual para correos conocidos y desconocidos, y un tercero no puede dejar al titular sin acceso pidiendo enlaces.
13. Está definido qué candidatura se recupera cuando un correo tiene varias, y si se muestra el resultado de selección.
14. Un destinatario equivocado se puede denunciar y revocar. Corregir el correo o unir registros (KAN-274) revoca enlaces y permisos vigentes.

**Si no hay canal de correo viable**, se define antes una verificación humana equivalente: quién verifica, con qué prueba, quién lo aprueba y cómo se audita. El código de recibo no basta.

### Decisiones abiertas para la PO

| # | Decisión | Propuesta |
|---|---|---|
| P1 | El 409 «Ya existe una candidatura con este correo en esta convocatoria» permite a alguien sin sesión saber si un correo se inscribió. Además, probar un correo que no se había inscrito **crea una candidatura** y lo deja ocupado. Mientras exista, las respuestas idénticas de recuperación (criterio 1) no ocultan quién se inscribió. | Aceptarlo solo con datos sintéticos. Antes de datos reales, responder igual en ambos casos, **incluido el cuerpo del recibo**, y avisar por correo. |
| P2 | Quien envía primero con un correo ajeno bloquea a su titular en esa convocatoria, también con sesión o en alta manual. **Hoy no hay forma de resolverlo en la aplicación:** no se crea aviso de duplicado ni existe operación para borrar la candidatura o corregir el correo. | Aceptar el riesgo solo en la demo y crear una tarea para la resolución por el equipo. |
| P3 | El alta pública no tiene límite de peticiones. | Crear tarea de límite antes de cualquier entorno accesible. |
| P4 | Caducidad exacta del enlace y límites de intentos. | Fijarlos en la tarea de implementación. |
| P5 | ¿Entra la recuperación antes del cierre del 04/12? | Decisión de alcance de la PO; este ADR no la da por planificada. |
| P6 | Antes de decidir «misma persona» sobre un registro con cuenta, ¿qué debe comprobar el personal y cómo se corrige un error? | Exigir una comprobación además del correo y crear una tarea para deshacer la unión. |
| P7 | ¿Basta con abrir el enlace enviado al correo de la candidatura para considerarlo verificado, o hay que verificar el correo al inscribirse? | Decidirlo antes de abrir la tarea de recuperación. |

### Consecuencias

La inscripción tiene un solo paso y no cambia. Hasta que exista la recuperación, quien envía sin cuenta solo conserva su recibo: para saber el estado depende del equipo.

## English

### Context

The public form accepts submissions without a session and returns a receipt with a code. Someone who applies that way cannot look the application up again. The choice was between requiring an account up front and allowing account-free submission with later recovery.

### Decision (PO, 17/11/2026)

1. A person can submit an application **without creating an account**.
2. Recovery will be enabled **later**, through a secure mechanism.
3. The receipt code **identifies** the file. It does **not authorise** access to personal data.

**Option not chosen:** mandatory account from the start. *This ADR's assessment; the PO did not record reasons:* it avoided separate recovery but added a step before applying and required sign-up and password recovery, which do not exist.

### Current state

| Capability | State |
|---|---|
| Submit without a session (`POST /applications`) | Implemented |
| See own applications when signed in (`GET /me/applications` and its outcome) | Implemented |
| Create an account from the web or API | **Does not exist**: in `api/app` only the seed creates accounts |
| Change or recover a password | **Does not exist** |
| Recover an account-free application | **Does not exist** |
| Attach an anonymous application to an account | **No automatic or self-service linking**, even when the email matches. Staff **can** do it: an audited “same person” decision (KAN-274) moves the application to that record and, if it has an account, the account sees it |

### Rules to keep

- Neither the receipt code nor its id works as a credential. Codes are **sequential per call**, so they can be guessed.
- A matching email alone does not attach an application to an account: the form does not prove that the sender owns the email. Linking is an audited human decision (KAN-274) that **grants access** to the target account. The decision does not prove who sent the form either (see P6). There is no operation to undo it.

### Proposed recovery design (later task)

A single-use link sent by email. The technical proposal recorded in Jira on 17 November asks for a **verified email**, and **no email verification exists today**: there is only the one typed on the application. Opening the link proves access to that mailbox **at that moment**; it does not prove that its owner sent the form. Whether that first use counts as verification is still to be decided (P7).

Acceptance criteria; each needs a test:

1. The response to a recovery request is identical (status and body) whether or not the application exists, and its timing does not tell them apart.
2. The link is single-use, random and short-lived; only its hash is stored. A used, expired or replaced link fails like an invented one.
3. Rate limits per email and per origin on requests, and a limit on redemption attempts.
4. The link grants read-only access to **one** application, with the `ApplicationSelfView` fields: no CRM, notes, duplicate review or other applications.
5. It creates no account or role and merges no `Person` records, even with a repeated email.
6. The secret never reaches logs, audit or analytics, and redemption does not send it in a URL the server records.
7. Request, redemption and rejection are audited with identifiers only.
8. In the demo, email is a simulated inbox with synthetic addresses. Real delivery needs separate approval.
9. Opening the link (`GET` or `HEAD`, including a mail scanner or preview) neither consumes the secret nor grants access. Redemption is an explicit, atomic `POST`: of two concurrent ones only one succeeds.
10. After redemption the server issues a new short-lived, read-only grant tied to one application id. It is not an account session (`/auth/me` and `/me/applications` answer 401). The server generates the grant id and never accepts one chosen by the client; no client input changes the bound application. The implementation task documents how it relates to [ADR-0003](0003-sesiones-opacas-y-rbac-por-ambito.md).
11. The secret travels in the URL fragment and then the `POST` body; it is removed from history and the page loads no third-party scripts.
12. Limits answer alike for known and unknown emails, and a third party cannot lock the owner out by requesting links.
13. It is defined which application is recovered when an email has several, and whether the selection outcome is shown.
14. A wrong recipient can be reported and revoked. Correcting the email or merging records (KAN-274) revokes live links and grants.

**If no email channel is viable**, an equivalent human verification is defined first: who verifies, with what proof, who approves and how it is audited. The receipt code is not enough.

### Open decisions for the PO

| # | Decision | Proposal |
|---|---|---|
| P1 | The 409 "an application with this email already exists for this call" lets a signed-out visitor learn whether an email applied. Also, probing an email that had not applied **creates an application** and takes that email. While it remains, identical recovery responses (criterion 1) do not hide who applied. | Accept with synthetic data only. Before real data, answer both cases alike, **receipt body included**, and notify by email. |
| P2 | Whoever submits first with someone else's email blocks its owner for that call, even when signed in or registered by staff. **The application offers no way to resolve it today:** no duplicate review is created and nothing deletes the application or corrects the email. | Accept the risk in the demo only and create a task for staff resolution. |
| P3 | Public intake has no rate limit. | Create a rate-limit task before any reachable environment. |
| P4 | Exact link lifetime and attempt limits. | Set them in the implementation task. |
| P5 | Does recovery land before the 04/12 freeze? | PO scope decision; this ADR does not treat it as planned. |
| P6 | Before deciding "same person" on a record with an account, what must staff check and how is a mistake corrected? | Require a check beyond the email and create a task to undo a link. |
| P7 | Is opening the link sent to the application email enough to treat it as verified, or must the email be verified at intake? | Decide before opening the recovery task. |

### Consequences

Applying stays a single step and does not change. Until recovery exists, someone who applied without an account only keeps the receipt and relies on staff for status.

### Límite de la demo KAN-42 / KAN-42 demo boundary

**ES** - KAN-42 conserva la consulta de estado con sesión y, solo en `local` con datos sintéticos, un enlace reutilizable de 24 horas. Fuera de `local` la aplicación no emite ni acepta ese enlace e indica que el envío no está disponible. La entrega real requiere un canal aprobado y el intercambio atómico de un solo uso por el permiso de lectura de corta duración descrito en este ADR. El flujo de la demo no habilita esa entrega.

**EN** - KAN-42 keeps signed-in status reads and, only in `local` with synthetic data, a reusable 24-hour link. Outside `local`, the application neither issues nor accepts that link and reports that delivery is unavailable. Real delivery requires an approved channel and the atomic single-use exchange for a short-lived read-only grant described in this ADR. The demo flow does not enable that delivery.
