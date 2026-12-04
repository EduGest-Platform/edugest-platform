# Zoom integration — draft design

Status: partial backend implementation, disabled by default. Target: staging first, synthetic data only.

## Scope
- Create and link Zoom meetings to existing academic sessions and cohorts; expose join links in the calendar only to authorized users.
- Use server-to-server OAuth for an institution-owned Zoom account, subject to PO confirmation of account ownership and scopes. Keep credentials server-side; never commit secrets or expose host start URLs to learners.
- Synchronize attendance from participant reports after meetings. Match only verified enrollment identities; ambiguous or unmatched participants require manual review. Preserve manual attendance and audit changes; deduplicate by meeting occurrence and participant identity.
- Validate webhook signatures and timestamp freshness, reject replay, and process events idempotently. Use bounded retries and reconciliation; never infer attendance from an unverified display name.

## Implemented and pending work

The attendance screen can create and look up a meeting for an academic session when provisioning is enabled. The server persists a provisioning intent before contacting Zoom and requires a verified provider meeting to reconcile an uncertain result. OAuth, meeting persistence, authentication modes, webhook signature verification helpers and internal notes review are implemented. The automated tests use a mocked provider.

Calendar join links, incoming webhook processing, attendance reconciliation, and validation with the institution's provider account are pending. Both Zoom settings remain disabled by default. Institutional activation and real data processing require a separate decision.

## Recovery when a meeting cannot be found

An authorised staff administrator records the operation reference, academic session, configured host and expected start time, then asks the institutional Zoom account administrator to check the host's meetings and account records. If they find a candidate meeting, enter its provider ID in EduGest. EduGest verifies its operation reference, host, schedule, expected participant authentication (including the institutional profile where selected) and waiting-room setting before linking it.

**ES** — Si el proveedor devuelve una configuración distinta o faltan los valores necesarios, la conciliación no confirma la reunión y conserva la intención existente. / **EN** — A mismatch or missing required setting leaves the existing intent unconfirmed.

If the provider lookup fails or cannot verify a candidate, keep the existing provisioning intent and escalate with the operation reference. An empty listing or an unavailable account is inconclusive. EduGest keeps creation blocked and allows another status check or a verified reconciliation. Support should use the institution's existing approved contingency to run the session if needed. Releasing a blocked intent for a new provider call requires an auditable workflow and authoritative provider evidence that the original operation did not create a meeting. That workflow is pending.

## Per-session participant authentication (KAN-276)
- Authorized session teachers and administrators can select open access (no Zoom account required), authenticated Zoom account access, or institutional access restricted to approved domains where supported by the Zoom account and authentication profile.
- Persist the selection per session and apply it when creating or updating the meeting. Display the access requirement before joining. Never silently downgrade to open access on provider rejection; surface unsupported settings and preserve the last confirmed configuration.
- Open Zoom access does not bypass EduGest authorization or permit attendance attribution to unverified identities. This setting is independent of server-to-server OAuth.
- Test all modes, updates, unsupported profiles, provider errors and cross-session authorization. Default mode requires PO confirmation.

Jira: https://anasfady87-1789923749606.atlassian.net/browse/KAN-276

## Local configuration

Both GISTAR_ZOOM_ENABLED and GISTAR_ZOOM_PROVISIONING_ENABLED default to false. Supply GISTAR_ZOOM_ACCOUNT_ID, GISTAR_ZOOM_CLIENT_ID, GISTAR_ZOOM_CLIENT_SECRET and GISTAR_ZOOM_WEBHOOK_SECRET through the Compose environment (untracked .env or exported variables). Provisioning requires GISTAR_ZOOM_HOST_ID (the canonical Zoom user ID returned as host_id, not an email alias); institutional authentication requires GISTAR_ZOOM_INSTITUTIONAL_PROFILE_ID. Leave optional variables unset rather than empty. Never commit credentials or enable provisioning before institutional approval.

## Provisioning outcomes / Resultados del aprovisionamiento

ES — EduGest envía la hora de inicio en UTC con precisión de segundos. Los fallos de autenticación previos a la creación y los rechazos definitivos del proveedor liberan la intención y dejan constancia del rechazo. Si el resultado es ambiguo, la intención sigue bloqueada hasta verificar una reunión existente. La consulta de conciliación no mantiene bloqueada la sesión mientras espera al proveedor.

EN — EduGest sends the start time in UTC to second precision. Authentication failures before creation and definitive provider rejections release the intent and record the rejection. An ambiguous result remains blocked until a matching meeting is verified. Reconciliation does not hold the session lock while waiting for the provider.

ES — Ante un rechazo definitivo la API devuelve `zoom_creation_rejected` (424) y la pantalla permite reintentar después de revisar la configuración. Ante una respuesta incierta, la pantalla vuelve a consultar la reunión y la intención registradas. La creación sigue bloqueada y la navegación se restablece cuando ya aparece una reunión confirmada.

EN — A definitive rejection returns `zoom_creation_rejected` (424), and the screen allows a retry after the configuration is reviewed. Following an uncertain response, the screen checks the stored meeting and intent. Creation stays blocked and navigation becomes available when a confirmed meeting is found.

### Migration coordination / Coordinación de migraciones

ES — Orden propuesto: integrar #278 antes de #276. Al preparar #276 contra el nuevo `dev`, unir ambas cabezas de Alembic, regenerar OpenAPI y el cliente y verificar upgrade, drift y downgrade en PostgreSQL desechable.

EN — Proposed order: integrate #278 before #276. When preparing #276 against the updated `dev`, join both Alembic heads, regenerate OpenAPI and the client, and verify upgrade, drift and downgrade on disposable PostgreSQL.

### Provider connectivity / Conectividad con el proveedor

ES — Los tokens OAuth se reutilizan por proceso, por credenciales y hasta un minuto antes de expirar. Un rechazo de autenticación invalida la caché para la siguiente petición. La solicitud fallida se devuelve al llamador sin repetirla. La generación externa de notas queda fuera de esta integración.

EN — OAuth tokens are cached per process and credential set until one minute before expiration. An authentication rejection invalidates the cached token for the next request. The failed request is returned to the caller without replay. External notes generation remains outside this integration.
