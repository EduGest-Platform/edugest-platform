# KAN-258 · Evidencia del token de invitación / Invitation token evidence

**ES** — Registro de qué criterios de KAN-258 (token de un uso, caducidad, revocación, pruebas anti-escalada) tienen pruebas automatizadas de contrato o PostgreSQL y los límites de la evidencia. Referencia: [KAN-258 en Jira](https://anasfady87-1789923749606.atlassian.net/browse/KAN-258). La validación usa datos sintéticos. El ticket queda pendiente de revisión cruzada.

**EN** — Record of which KAN-258 criteria (one-use token, expiry, revocation, anti-escalation tests) have automated contract or PostgreSQL tests and explains the limits of the evidence. See [KAN-258 in Jira](https://anasfady87-1789923749606.atlassian.net/browse/KAN-258). Validation uses synthetic data. The ticket is pending cross-review.

## Matriz / Matrix

| Criterio / Criterion | Prueba / Test | Origen / Origin |
| --- | --- | --- |
| Un solo uso: la repetición falla y no cambia nada / One use: replay fails | `test_acceptance_activates_own_profile_once_without_granting_roles` | existente / existing |
| Un solo uso con peticiones simultáneas: un éxito y un evento de auditoría / One use under simultaneous requests | `test_concurrent_acceptance_consumes_the_invitation_exactly_once` | nueva / new |
| Caducidad, revocación, rotación y ficha inactiva no activan la ficha / Expired, revoked, rotated, inactive never activate | `test_unavailable_invitation_never_activates_profile` | existente / existing |
| El límite de caducidad es exclusivo y una fecha sin zona falla cerrada / Expiry boundary is exclusive; naive timestamps fail closed | `test_expiration_boundary_is_exclusive`, `test_invalid_invitation_states_are_unavailable` | existente / existing |
| Caducada, revocada, rotada, desconocida o malformada devuelven el mismo error / Expired, revoked, rotated, unknown or malformed tokens return the same error | `test_every_unavailable_reason_looks_the_same_to_the_caller` | nueva / new |
| Una invitación consumida no se puede renovar ni revocar (409) / A consumed invitation cannot be renewed or revoked | `test_a_consumed_invitation_can_no_longer_be_renewed_or_revoked` | nueva / new |
| La revocación es idempotente y se audita una sola vez / Revocation is idempotent and audited once | `test_revocation_is_idempotent_and_audited_once` | nueva / new |
| Ventana de validez limitada a 1–168 h por la API / Validity window bounded to 1–168 h by the API | `test_validity_window_is_bounded_by_the_api` | nueva / new (antes solo el contrato / before: schema only) |
| El token y su resumen quedan fuera de las respuestas de revocación y aceptación y de la auditoría / Revocation, acceptance and audit metadata omit the token and digest | `test_token_and_digest_are_absent_from_responses_and_audit` | nueva / new |
| Aceptar no concede roles ni toca otras fichas / Accepting grants no roles and touches no other profile | `test_concurrent_acceptance_consumes_the_invitation_exactly_once` | nueva / new |
| Una cuenta ajena no consume el token / A foreign account cannot consume the token | `test_foreign_account_cannot_consume_a_valid_invitation` | existente / existing |
| Un emisor delegado no gestiona invitaciones ajenas ni concede roles / Delegated issuer cannot manage foreign invitations or grant roles | `test_staff_delegated_invitation.py` | existente / existing |
| Revisión de elevaciones: no se autoaprueba, alcance exacto, sin reaplicar / Elevation review: no self-review, exact scope, no re-apply | `test_staff_access_review.py` | existente / existing |

## Alcance / Scope

**ES** — Estas pruebas complementan la cobertura existente de aceptación, caducidad, rotación y revocación. En concurrencia se comprueba un único éxito, un evento de auditoría y que solo cambia la ficha vinculada, sin altas de roles. El resultado ejercita el contrato observable; el orden interno de los bloqueos queda fuera de esta prueba.

**EN** — These tests extend the existing acceptance, expiry, rotation and revocation coverage. Concurrent acceptance checks a single success, one audit event, activation of only the linked profile and no new roles. The test checks the observable contract. Internal lock ordering is outside its scope.
