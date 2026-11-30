# KAN-49 — Alta de coder de demo desde la ficha / Demo learner account from the dossier

## ES

**Por qué.** En la auditoría de staging del 28/11/2026 no se pudo seguir a la persona candidata como alumna. Enviar una candidatura no crea cuenta y la invitación al matricular (decisión D2) no está implementada. Quien usa la aplicación no debe necesitar una terminal.

**Qué hace.** En la ficha de una persona admitida, «Dar de alta y preparar el correo» crea la cuenta y muestra un borrador de bienvenida con usuario y contraseña provisional, para copiarlo. **No se envía ningún correo.** Lo pueden usar Administración y Selección en su convocatoria (decisión PO 30/11/2026): se exigen `applications.read` y `selection.decide`, sin dar permisos nuevos. `POST /api/v1/applications/{application_id}/learner-account`.

**Condiciones.** Solo con `GISTAR_DEMO_LEARNER_PASSWORD` definida y fuera de producción; persona admitida con matrícula activa ligada a la candidatura; correo en un dominio reservado (`.example`, `.test`, `.invalid`). La cuenta no tiene roles internos. Una cuenta existente no se modifica; volver a pulsar muestra los datos solo si sigue activa, sin roles y con la contraseña provisional. Queda auditado quién lo hizo, sin correo ni contraseña.

**Acceso en la web.** La pantalla de acceso solo ofrecía una lista fija. Se añade «Otra cuenta sintética…».

**Límites y riesgos.**

- No existe cambio ni recuperación de contraseña. El correo pide cambiarla y dice que aún no está disponible (decisión PO 30/11/2026: en la demo solo se avisa). No hay cambio obligatorio.
- La contraseña provisional es la misma para todos los coders de demo: quien la vea puede entrar como cualquiera de ellos. La API se niega a arrancar si coincide con la del personal.
- Quitar o cambiar la variable no desactiva las cuentas ya creadas, y no hay pantalla para desactivarlas.
- El nombre del correo viene del formulario público: se deja en una línea, pero el personal debe leerlo antes de usarlo.
- No es el alta de producto ni sustituye D2. Sin migración. No comprobado en staging.

## EN

**Why.** The 2026-11-28 staging audit could not follow the applicant as a learner. Applying creates no account and the invitation at enrollment (decision D2) is not implemented. People using the product must not need a terminal.

**What it does.** On an admitted dossier, one button creates the account and shows a welcome draft with the user name and provisional password, to copy. **No email is sent.** Administration and Selection can use it within their call (PO decision 2026-11-30): it requires both `applications.read` and `selection.decide`, granting nothing new.

**Conditions.** Only with `GISTAR_DEMO_LEARNER_PASSWORD` set and outside production; an admitted person with an active enrollment linked to the application; a reserved synthetic domain. The account has no staff role. Existing accounts are never changed; pressing again shows the details only while the account is active, role-free and still on the provisional password. The actor is audited without address or password.

**Web sign-in.** The screen only offered a fixed list; it now has "Another synthetic account…".

**Limits and risks.** There is no password change or recovery: the message asks for a change and says it is not available yet (PO decision: warn only for the demo). The provisional password is shared by every demo learner, so anyone who sees it can sign in as any of them. The API refuses to start if it equals the staff password. Unsetting or changing the setting does not deactivate accounts already created, and there is no screen to do it. The name in the message comes from the public form: it is kept on one line, but staff should read it. This is not the product sign-up and does not replace D2. No migration. Not verified on staging.
