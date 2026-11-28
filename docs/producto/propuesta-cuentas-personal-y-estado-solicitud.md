# Propuesta: cuentas del personal y consulta de estado sin panel / Proposal: staff accounts and view-only application status

**Estado / Status:** propuesta para revisión de Elizabeth (PO y responsable del backend). No está implementada. / Proposal for Elizabeth (PO and backend owner) to review. Not implemented.
**Autor / Author:** Anas (frontend) · 28/11/2026
**Relacionado / Related:** rutas bajo `/api/v1` / paths under `/api/v1` · `staff` module (#270, KAN-230), `GET /me/applications`, wireframes «Cuentas y roles», «Permisos por vista», «Consultar mi solicitud» y «Estado de la solicitud».

---

## 1. Qué hay hoy / What exists today

**ES**
- Los roles internos (`admin`, `captacion`, `seleccion`, `docente`, `coordinacion`) **no se pueden autoasignar**: la inscripción pública (`POST /applications`) es anónima y no crea roles. Los roles llegan por el módulo `staff`: ficha de personal → invitación → solicitud de acceso → revisión por **otra** persona de administración → aplicación del rol con su ámbito (`global`, `program`, `call`, `cohort`).
- Falta el paso anterior: **crear la cuenta de acceso** (`User`). Hoy solo existen las cuentas del seed; aceptar una invitación exige tener ya una sesión iniciada.
- La persona aspirante recibe un código (`ApplicationReceipt.codigo`) pero, sin cuenta, **no puede consultar su estado**. `GET /me/applications` exige iniciar sesión.
- El menú de cada perfil está en `src/gistar/config.ts` y ahora se muestra a administración en «Permisos por vista». La API sigue siendo la única que decide.

**EN**
- Internal roles **cannot be self-assigned**: public application is anonymous and creates no role. Roles come from the `staff` flow: staff profile → invitation → access request → review by a **different** admin → role applied with its scope.
- What is missing is the step before: **creating the login account** (`User`). Only seeded accounts exist; accepting an invitation already requires a session.
- Applicants get a code but, without an account, **cannot check their status**. `GET /me/applications` requires login.
- Each role's menu lives in `src/gistar/config.ts` and is now shown to admins in "Permisos por vista". The API remains the only authority.

---

## 2. Cuentas del personal creadas por administración / Admin-created staff accounts

### Reglas / Rules

1. Solo `admin` con ámbito `global` crea cuentas internas. Nadie puede cambiar su propio rol. / Only global `admin` creates internal accounts. Nobody changes their own role.
2. El **nombre de usuario** se propone según la responsabilidad: prefijo del rol + inicial + apellido (`adm.`, `coo.`, `cap.`, `sel.`, `doc.` → `doc.lmartin`). Debe ser único; si existe, se añade un número (`doc.lmartin2`). El correo sigue siendo válido para entrar. / The **username** is proposed from the responsibility: role prefix + initial + surname. Must be unique; a number is added on collision. Email still works for login.
3. La **contraseña temporal** la genera el servidor (≥ 16 caracteres aleatorios), se devuelve **una sola vez**, caduca a las **72 h** y obliga a crear una contraseña propia en el primer acceso. Nunca se guarda en claro ni se escribe en la auditoría. / The **temporary password** is server-generated (≥ 16 random characters), returned **once**, expires after **72 h** and forces a new password at first login. Never stored in clear or written to the audit log.
4. Crear la cuenta **no da permisos**: el rol se aplica con el flujo actual de solicitud y revisión, para mantener la regla de dos personas. / Creating the account **grants nothing**: the role is applied through the existing request-and-review flow, keeping the two-person rule.
5. Cada alta, restablecimiento y desactivación queda en la auditoría con identificadores, sin datos personales. / Every creation, reset and deactivation is audited with identifiers only.

### Endpoints propuestos / Proposed endpoints

| Método / Method | Ruta / Path | Quién / Who | Qué hace / What it does |
|---|---|---|---|
| `POST` | `/staff/accounts` | admin global | Crea `User` + `StaffProfile` (`pending`). Cuerpo: `display_name`, `email`, `role_hint`. Respuesta: `username`, `temporary_password` (una vez), `expires_at`. |
| `POST` | `/staff/accounts/{user_id}/reset-password` | admin global | Nueva contraseña temporal; invalida la anterior y cierra sesiones abiertas. |
| `POST` | `/staff/accounts/{user_id}/deactivate` | admin global | `is_active = false`, revoca sesiones y roles activos. Nunca sobre la propia cuenta. |
| `POST` | `/auth/login` (cambio) | público | Acepta correo **o** usuario. Si `must_change_password`, responde `password_change_required: true` y una sesión limitada que solo permite el cambio. |
| `POST` | `/auth/me/password` | sesión propia | Cambia la contraseña (temporal → propia). Mínimo 12 caracteres, distinta de la temporal. |

**Cambios de modelo / Model changes:** `User.username` (único, nullable para cuentas antiguas), `User.must_change_password`, `User.temporary_password_expires_at`. Una migración Alembic. / One Alembic migration.

**Alternativa más segura / Safer alternative:** en lugar de mostrar una contraseña temporal a administración, enviar un **enlace de un solo uso** para que la persona elija su contraseña (reutilizando `Invitation.token_hash`). Administración nunca ve ninguna contraseña. Recomendado si el envío de correo está disponible. / Instead of showing a temporary password to the admin, send a **single-use link** so the person sets their own password (reusing `Invitation.token_hash`). Recommended if email sending is available.

### Pantallas / Screens (frontend, Anas)

- «Cuentas y roles» (administración): crear cuenta, ver usuario y contraseña temporal una vez con botón Copiar, restablecer, desactivar.
- «Primer acceso»: cambio obligatorio de contraseña antes de entrar al panel.
- El inicio de sesión pasa a «Correo o usuario».

---

## 3. Consulta de estado sin panel / View-only application status

### Reglas / Rules

1. La persona escribe **código + correo** de su solicitud. El servidor responde siempre igual («si los datos coinciden, te hemos enviado un enlace»), **exista o no** la solicitud, para no revelar quién se ha inscrito. / The person enters **code + email**. The server always gives the same answer, whether or not the application exists.
2. El enlace es un **token aleatorio de un solo uso**, caduca a las **24 h** y solo abre **esa** solicitud en modo lectura. El código y el correo **nunca** van en la URL. / The link is a **random single-use token**, expires in **24 h** and opens **only that** application, read-only. Code and email **never** go in the URL.
3. Límite de intentos por IP y por correo (como el login, con `Retry-After`). / Rate limit per IP and per email.
4. La respuesta reutiliza `ApplicationSelfView` y el resultado ya publicado (KAN-260): etapa, fechas y respuesta revisada. **Nunca** notas internas, puntuaciones, CRM ni datos de otras personas. / The response reuses `ApplicationSelfView` and the published outcome (KAN-260). **Never** internal notes, scores, CRM or other people's data.
5. Mientras no haya envío de correo real, en entorno `local` el enlace puede devolverse en la respuesta **solo para la demo**, marcado como tal. / Until real email sending exists, in `local` the link may be returned in the response **for the demo only**, clearly labelled.

### Endpoints propuestos / Proposed endpoints

| Método / Method | Ruta / Path | Quién / Who | Qué hace / What it does |
|---|---|---|---|
| `POST` | `/public/application-status/requests` | público | Cuerpo: `code`, `email`. Siempre `202` con el mismo mensaje. Si coincide, crea el token y envía el correo. |
| `GET` | `/public/application-status/{token}` | público con token | Devuelve la vista propia de **esa** solicitud. `410` si el token caducó o ya se usó. |

**Modelo / Model:** tabla `application_status_token` (`token_hash`, `application_id`, `expires_at`, `used_at`). / One table, one Alembic migration.

### Pantallas / Screens (frontend, Anas)

- «Consultar mi solicitud» (pública): código + correo y mensaje único.
- «Estado de la solicitud» (pública, sin menú ni panel): línea de tiempo de 5 pasos, qué hacer y mensajes publicados. Botón «Salir».

---

## 4. Punto a revisar / Open question

`docente` tiene «Candidaturas» en su menú (`config.ts`), pero el seed dice que el docente no tiene acceso a admisión y la API responde 403. Decidir: quitar la entrada del menú, o dar al docente acceso de lectura con ámbito de convocatoria para valorar entrevistas y firmar decisiones (KAN-162). / `docente` has "Candidaturas" in its menu, but the API answers 403. Decide: remove the menu entry, or give teachers scoped read access to rate interviews and sign decisions.

## 5. Orden propuesto / Proposed order

1. Elizabeth acepta o ajusta este contrato y lo añade a `contracts/openapi.json`. / Elizabeth accepts or adjusts this contract and adds it to the OpenAPI file.
2. Backend (Elizabeth): migraciones, endpoints y pruebas positivas y negativas de permisos. / Migrations, endpoints, positive and negative permission tests.
3. Frontend (Anas): `pnpm gen:api` y las cuatro pantallas, sin datos simulados presentados como reales. / Generated types and the four screens, no mock data shown as real.
4. Prueba E2E en Chromium del recorrido completo antes de la congelación del 04/12. / Chromium E2E of the full journey before the 4 Dec freeze.
