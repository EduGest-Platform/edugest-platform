# Integración de correo electrónico

KAN-277: implementación inicial de notificaciones académicas individuales por matrícula activa, con permisos por cohorte, plantillas, outbox persistente, idempotencia, auditoría y worker SMTP. Los reintentos se limitan a fallos transitorios anteriores al envío; los resultados inciertos no se reenvían automáticamente.

## Configuración local

La cola está desactivada por defecto. Para probar la cola con datos sintéticos, habilita solo `GISTAR_EMAIL_ENABLED` y deja el worker desactivado. Las variables SMTP pertenecen al worker.

Para una prueba autorizada del transporte, ejecuta `python -m app.modules.email.scheduler` desde `api` en el mismo entorno de red que el capturador SMTP local. Configura `GISTAR_EMAIL_DELIVERY_ENABLED` y las variables SMTP únicamente en el proceso de pruebas.

No habilitar envíos reales hasta aprobar proveedor, credenciales, destinatarios y políticas de privacidad. No guardar secretos en Git.

## Recuperación de una petición con respuesta incierta / Recovering an uncertain request

La pestaña conserva en `sessionStorage` la petición original por cuenta y cohorte (matrícula, asunto, programación y referencia). Tras un error de comunicación, la interfaz muestra esa petición y permite volver a intentarla con la misma referencia. Cambiar de cohorte, desmontar la pantalla o recargar la misma pestaña conserva la petición. Otra pestaña independiente, otro navegador o el borrado del almacenamiento pueden dejarla inaccesible.

Si pierdes esa copia y conservas la referencia original, abre la misma cohorte con la cuenta remitente y usa **Consultar referencia**. El servidor comprueba el remitente y su ámbito actual, y devuelve solo el estado y los metadatos de la solicitud. La consulta no encola ni reenvía avisos. Si la referencia no aparece o no se conservó, revisa el historial y escala antes de crear otro aviso.

The tab keeps the exact request and idempotency key in `sessionStorage` for the account and cohort. If that copy is lost, open the same cohort with the original sender account and use **Consultar referencia** with the saved request reference. The server checks the sender and current scope, and returns status metadata only. The lookup never queues or resends email. If the reference is missing or no longer available, review cohort history and escalate before creating another notice.

El recorrido `e2e/email-recovery.mjs` comprueba en CI la consulta desde un navegador aislado tras perder la respuesta, con una sola fila en la cola y sin intentos SMTP. / The CI browser journey verifies lookup in an isolated browser after a lost response, with one outbox row and zero SMTP attempts.

## Pendientes / Pending

Invitaciones Zoom (KAN-276), recordatorios automáticos, comunicaciones masivas, borradores IA revisables, preferencias y bajas, política de retención y validación operativa con proveedor institucional.

### Release boundary / Límite de entrega

ES — Habilitar la cola no habilita el envío. El worker exige una segunda opción desactivada por defecto y la configuración solo admite un servidor SMTP local de pruebas. Las credenciales del worker no se pasan a la API. Antes de activar el envío institucional quedan por aprobar contenido, cuotas, retención y la política de entrega.

EN — Enabling the queue does not enable delivery. The worker requires a separate, default-off setting, and configuration accepts only a local SMTP test sink. Worker credentials are kept out of the API. Institutional delivery still requires approval for content, quotas, retention and the delivery policy.

### Migration coordination / Coordinación de migraciones

ES — Orden propuesto: integrar #278 antes de #276. Al preparar #276 contra el nuevo `dev`, unir ambas cabezas de Alembic, regenerar OpenAPI y el cliente y verificar upgrade, drift y downgrade en PostgreSQL desechable.

EN — Proposed order: integrate #278 before #276. When preparing #276 against the updated `dev`, join both Alembic heads, regenerate OpenAPI and the client, and verify upgrade, drift and downgrade on disposable PostgreSQL.


### Delivery eligibility and idempotency / Elegibilidad e idempotencia

ES — El worker comprueba antes de enviar que la matrícula original sigue activa en la cohorte, la dirección coincide y quien solicitó el aviso conserva el permiso. Si cambia alguno de esos datos o una fila antigua carece de matrícula verificable, el aviso se cancela con auditoría sin registrar dirección ni contenido. La comprobación se realiza antes de SMTP. La clave es única por remitente, y el reintento del worker conserva la hora solicitada originalmente.

EN — Before sending, the worker verifies the original active enrollment and cohort, the address, and the requesting sender's current permission. It cancels and audits ineligible notifications and legacy rows without a verifiable enrollment, without logging addresses or message content. It checks before SMTP. The key is unique per sender, and worker retries preserve the original requested schedule.


### Configurable notification policy / Política configurable de avisos

ES — `GISTAR_EMAIL_NOTIFICATION_POLICY` acepta un objeto JSON con `topics` (código y etiqueta), `sender_daily_limit`, `enrollment_daily_limit`, `max_advance_minutes` y `past_tolerance_seconds`. La cola aplica el catálogo y los límites cuando se configura el conjunto completo. Las cuotas cuentan solicitudes nuevas por día UTC, también las canceladas. Un reintento idéntico conserva la referencia sin consumir otra cuota. La auditoría recoge el código de tema, no el texto ni la dirección.

EN — `GISTAR_EMAIL_NOTIFICATION_POLICY` accepts a JSON object with `topics` (code to label), `sender_daily_limit`, `enrollment_daily_limit`, `max_advance_minutes` and `past_tolerance_seconds`. The queue enforces the catalogue and limits when the full policy is configured. Quotas count new requests per UTC day, including cancelled requests. An identical retry reuses the reference without consuming quota again. The audit records the topic code.

ES — Producto debe aprobar los temas, valores y retención antes de activarlos para uso institucional. La configuración por defecto conserva el flujo sintético y el envío institucional sigue deshabilitado.

EN — Product must approve topics, values and retention before institutional use. Default configuration preserves the synthetic workflow, and institutional delivery remains disabled.
