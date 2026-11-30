# KAN-225 · Recorrido de alta de personal / Staff onboarding journey

Fecha / Date: 2026-11-28 · Base `dev@c1bfce0` · Datos sintéticos / Synthetic data only.

## ES

El stack #156–#160 y el de aplicación explícita (KAN-225-access-application.md) ya cubren emisión, rotación, revocación, aceptación, solicitud, revisión, aplicación y revocación de acceso, cada pieza con sus pruebas. Faltaba **validar el recorrido completo en una sola prueba** y cerrar la decisión de KAN-222 (quién puede invitar). Este cambio hace ambas cosas.

`test_onboarding_journey_from_foundation_invitation_to_a_revoked_role` ejecuta, con PostgreSQL: administración invita a Fundación → Fundación acepta → Fundación invita a un selector → el selector acepta (reutilizar el código falla con 400) → solicita un rol de docente → administración aprueba (sin crear asignaciones) → aplica (una asignación) → revoca. Comprueba además la auditoría de cada paso.

**Decisión de PO sobre el alcance (28/11):** el alta de personal del MVP es *invitar a una cuenta interna existente*. Crear cuentas nuevas, enviar correo y el onboarding de identidades nuevas quedan **fuera del MVP** (sin canal ni política de privacidad aprobados); se documentan como límite, no como defecto. Detalle de la autoridad delegada: [KAN-222-invitation-authority.md](KAN-222-invitation-authority.md).

## EN

The #156–#160 stack and the explicit-application stack already cover issuance, rotation, revocation, acceptance, request, review, application and access revocation, each with its own tests. What was missing was **validating the whole journey in one test** and closing the KAN-222 decision (who may invite). This change does both.

The journey test runs on PostgreSQL: administration invites Foundation → Foundation accepts → Foundation invites a selector → the selector accepts (replaying the code fails with 400) → requests a teacher role → administration approves (no assignment created) → applies (one assignment) → revokes. It also checks the audit trail of every step.

**PO scope decision (28/11):** MVP staff onboarding means *inviting an existing internal account*. Creating new accounts, sending e-mail and onboarding new identities are **out of the MVP** (no approved channel or privacy policy); they are documented as a limit, not a defect.

## Pendiente / Pending

- Interfaz: la consola de invitaciones se muestra también a captación con ficha activa; el servidor decide cada petición. No hay prueba de navegador. / UI: the invitation console is also shown to Foundation staff with an active profile; the server decides every request. No browser test.
- Revisión cruzada (David) y aceptación de PO. / Cross-review (David) and PO acceptance.
