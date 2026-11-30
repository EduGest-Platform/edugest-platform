# KAN-222 — Autoridad de invitación / Invitation authority

## Decisión de PO 28/11/2026 / PO decision 2026-11-28

**ES** — Resuelve la propuesta de 27/11 (abajo, histórica). Implementada en `api/app/modules/staff/policy.py`; pruebas en `api/tests/test_staff_delegated_invitation.py`.

1. **Emisión delegada: sí**, con permiso propio `staff.invite`, concedido al rol `captacion` (Fundación). Administración lo tiene por el comodín. No reutiliza `staff.manage`.
2. **Antes de activar permiso: no.** Fundación solo puede invitar con una ficha interna **activa** propia (haber aceptado su propia invitación). Con ficha pendiente, inactiva o sin ficha: 403 `delegated_issuer_not_active`.
3. **Ámbito:** la ficha de personal es de organización, no de convocatoria; basta una asignación activa con el permiso, sea cual sea su ámbito. Es seguro porque invitar no concede ningún rol.
4. **Límites del emisor delegado:** emite, renueva y revoca **solo sus propias** invitaciones (una ajena responde 404 igual que una inexistente); no sustituye una invitación vigente emitida por otra persona (409 `invitation_pending_by_other`). Si una invitación ajena ha caducado, puede emitir otra sin cambiar el estado de la anterior. No revisa, aplica ni revoca accesos; los destinatarios siguen siendo cuentas internas existentes sin persona asociada. Administración puede gestionar cualquier invitación.
5. **Auditoría:** `staff.invitation_issued`, `_revoked` y `staff.invitation_directory_viewed` llevan `delegated: true|false`, sin código ni hash.
6. **Sin cambios:** no se crean cuentas ni se envía correo (fuera del MVP hasta aprobar canal y privacidad); aceptar sigue sin conceder roles; elevar privilegios sigue siendo solicitud → revisión de otra persona administradora → aplicación explícita.

**EN** — Resolves the 27/11 proposal (below, historical).

1. **Delegated issuance: yes**, through its own `staff.invite` permission granted to the `captacion` (Foundation) role; administration has it through the wildcard. It does not reuse `staff.manage`.
2. **Before the permission is active: no.** Foundation can invite only with an **active** own staff profile (its own invitation accepted). Pending, inactive or missing profile: 403 `delegated_issuer_not_active`.
3. **Scope:** a staff profile is organisation-level, not call-level, so any active assignment holding the permission is enough, whatever its scope. This is safe because inviting grants no role.
4. **Delegated issuer limits:** issues, renews and revokes **only its own** invitations (a foreign one answers 404, like a missing one) and cannot replace a still-usable invitation issued by someone else (409 `invitation_pending_by_other`). Once that invitation expires, the issuer may issue a new one while preserving the previous invitation's state. The issuer cannot review, apply or revoke access; recipients stay existing internal accounts without a person. Administration manages any invitation.
5. **Audit:** `staff.invitation_issued`, `_revoked` and `staff.invitation_directory_viewed` carry `delegated: true|false`, never a token or hash.
6. **Unchanged:** no account creation or e-mail (out of the MVP until channel and privacy are approved); acceptance still grants no role; privilege elevation remains request → review by another administrator → explicit application.

**Estado / Status:** implementado, pendiente de revisión cruzada (Yohanna) y de aceptación de PO. / Implemented, pending cross-review (Yohanna) and PO acceptance.

---

## Histórico: propuesta del 27/11 / Historical: 27/11 proposal

27/11/2026 · Elizabeth · Reviewer Yohanna · Status PROPOSED / BLOCKED on PO clarification.

## ES
Fuente: comentario PO en KAN-222 (27/11): Fundación puede enviar invitaciones para incorporar una persona; Administración gestiona registro/alta; enviar no concede roles. Sigue abierta la pregunta de qué autorización debe existir antes de enviar.

Estado observado tras #270: api/app/modules/staff/service.py: create_invitation exige require_admin; renew/revoke usan locked_invitation con require_admin. invitation_directory.py exige require_admin. policy.py limita autoridad a administración global. authz.py no concede emisión a captacion. El endpoint emite código para una cuenta interna existente, no crea cuenta ni envía correo. Por tanto no equivale a la política futura de invitación delegada.

### Propuesta para decisión PO (no aprobada)
1. Fundación autenticada y con permiso específico de alcance podrá iniciar una solicitud de incorporación o entregar una invitación ya autorizada por Administración mediante canal aprobado; nunca antes de disponer de autorización para esa acción.
2. Por defecto, emisión/renovación/revocación del código y alta administrativa siguen en Administración. Si PO desea emisión directa por Fundación, definir permiso independiente y ámbito explícito, destinatario elegible, caducidad, auditoría y mecanismo de aprobación; no reutilizar admin ni conceder acceso global.
3. Aceptación vinculada a identidad destinataria; no concede RoleAssignment. Elevación solicitada, revisión por tercero autorizado y aplicación explícita; revocación trazable. Aspirantes/coders/alumni no pueden invitar.
4. Sin correo real ni alta nueva hasta aprobar canal, privacidad y flujo; no ampliar el MVP sin acuerdo de capacidad.

### Criterios de aceptación de la decisión
- PO elige entrega de invitación administrativa vs emisión delegada; concreta si se requiere permiso activo específico antes de enviar, ámbito y quién autoriza destinatario.
- Casos futuros si cambia implementación: captación autorizada en ámbito permite acción; sin permiso, ámbito ajeno, roles externos y anónimo se rechazan 401/403; token caducado, revocado, reutilizado o ajeno se rechaza; invitar/aceptar no cambia roles; auditoría sin código/hash ni PII adicional.
- Revisión Yohanna de seguridad y trazabilidad, pruebas sintéticas pertinentes si se implementa. KAN-38/KAN-225 dependen de la aclaración. No declarar Done por este documento.

## EN
PO's recorded clarification allows Foundation staff to send an invitation while Administration controls registration; sending grants no privilege. Current server issuance, renewal, revocation and directory require global administration; the code targets existing internal accounts and does not send mail. Proposed conservative default: authorized Foundation staff can request onboarding or deliver an already-authorized invitation, not issue a token without explicit permission. If delegated issuance is selected, introduce a narrowly scoped permission and test positive/negative authorization, token lifecycle, separation of roles and audit. PO must decide delivery versus issuance, active permission, scope and recipient authorization; cross-review is required. No implementation or real delivery in this document. #270 CI/E2E passed historically; this is a static policy reconciliation, NOT_RUN locally.
