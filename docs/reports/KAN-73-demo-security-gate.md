# KAN-73 — Demo security acceptance gate / Gate de seguridad de demo

27/11/2026 · Owner Elizabeth · Reviewer Yohanna · PROPOSED / BLOCKED on environment evidence and retention acceptance. No deployment, secrets read, credentials printed, production writes or real data.

## ES — Matriz de verificación

| Control | Evidencia de código y CI | Comprobación de entorno pendiente |
|---|---|---|
| Credenciales no predeterminadas | KAN-99/100/101, #37, Gitleaks, config.py exige contraseña no demo fuera de local | Operador confirma secretos distintos por entorno, rotación y no exposición; no copiar valores |
| TLS y proxy | render.yaml, docs/deploy/README.md, #135, HSTS solo HTTPS no local | URL HTTPS válida, redirección segura y proxy hops efectivos |
| Límites y cabeceras | #135, KAN-208; límites de sesión/intentos, no-store, nosniff | Verificar cabeceras API y configuración efectiva; rate limiting por proceso, no distribuido |
| RBAC | #38, #17, #140, #148 y KAN-214; controles de ámbito, actor, expiración | Smoke sintético por rol, acceso anónimo denegado, ámbitos ajenos y privilegio mínimo; sin probar con terceros |
| Datos sintéticos | Semilla sintética y CI entorno desechable | Confirmar dataset y cuentas de demo; no datos reales, no exportación pública |
| Retención | KAN-209 / #25 inventario, no política aplicada | Aprobar plan, registrar configuración efectiva de plataforma/Actions/BD y responsable de borrado |

### Propuesta de retención para DEMO sintética (no política legal ni aprobada)
- Logs operativos y artefactos CI: objetivo 14 días desde generación, acceso restringido a equipo autorizado. Si proveedor impone otro límite, documentar valor efectivo y excepción.
- Sesiones: TTL configurado y revocación; eliminar/resetear solo mediante procedimiento aprobado al desmantelar la demo.
- BD, auditoría, CRM y evidencias sintéticas: mantener hasta defensa y revisión final, propuesta de retirada dentro de 30 días desde cierre del proyecto. Conservar únicamente informes agregados y artefactos sin identificadores si se autoriza. No ejecutar purga ni desactivar append-only; destrucción del entorno completo requiere aprobación y verificación.
- Exportaciones/backups: deshabilitar exportaciones externas innecesarias; inventariar copias y permisos, aplicar fecha de retirada equivalente o excepción documentada. La eliminación de una copia no demuestra eliminación de todas.
- Si se detectan datos reales, bloquear demo y escalar a PO/SM; no usar este plan para datos personales reales.

### Preflight automatizado / Automated preflight (KAN-102)

**ES** — `python scripts/ci/genv_preflight.py static` comprueba en cada PR los controles de blueprint de esta matriz y `probe` repite la tabla de cabeceras de abajo con TLS verificado. No abre el gate: los controles de operador siguen `MANUAL_PENDING`. Ver [KAN-102-genv-preflight.md](../deploy/KAN-102-genv-preflight.md).

**EN** — `python scripts/ci/genv_preflight.py static` checks this matrix's blueprint controls on every PR and `probe` repeats the header table below with verified TLS. It does not open the gate: operator controls stay `MANUAL_PENDING`. See [KAN-102-genv-preflight.md](../deploy/KAN-102-genv-preflight.md).

### Checklist operativa reproducible (entorno autorizado)
1. Registrar fecha, entorno, SHA desplegado, propietario y revisora; verificar que el SHA corresponde al CI aprobado y sin checks obligatorios omitidos. No desplegar por este documento.
2. Confirmar configuración en panel por operador: entorno staging/production, secretos no default y distintos, CORS exacto, proxy hops, BD privada, cuentas sintéticas y mínimo privilegio. Registrar solo PASS/FAIL, no valores.
3. Desde terminal autorizada, comprobar TLS y las cabeceras con las peticiones GET de la tabla siguiente. Registrar solo estado y cabeceras enumeradas. Los controles de autenticación se ejecutan por separado en el paso 4.
4. Ejecutar smoke positivo y negativo con cuentas sintéticas: login/logout, recurso propio, otro ámbito 403/404, anónimo 401, rol no autorizado. Comprobar límites solo en entorno desechable o con aprobación explícita; no saturar staging compartido. No capturar secretos ni cuerpos con PII.
5. PO aprueba plazos, propietario y mecanismo de retirada; operador registra retención efectiva de proveedor, Actions y BD/copia con fecha, evidencia redactada y desviaciones. Validar retirada primero en entorno desechable.
6. Yohanna revisa evidencia; cualquier FAIL/NOT_RUN en control obligatorio impide cierre. Registrar aceptación explícita y enlace al artefacto sin secretos.

**ES** — Para ensayar el ciclo de sesión en local, el [smoke de respaldo](../deploy/KAN-212-local-fallback.md) registra el rechazo anónimo, el uso de una sesión recién creada, su cierre y el rechazo tras revocarla. Los controles por rol y ámbito del entorno autorizado se registran en el paso 4.

**EN** — To rehearse the session lifecycle locally, the [fallback smoke check](../deploy/KAN-212-local-fallback.md) records anonymous rejection, use of a fresh session, logout and rejection after revocation. Record the authorised environment’s role and scope checks in step 4.

### Evidencia TLS y redirección / TLS and redirect evidence

**ES** — Registrar por separado la validez del certificado HTTPS y la política de HTTP en el entorno autorizado. Si el origen HTTP está habilitado para redirigir, registrar el código y el destino que anuncia, sin seguir la redirección. El destino debe usar HTTPS en el origen autorizado y los valores sensibles deben quedar fuera del acta. Si HTTP está deshabilitado o se usa un entorno controlado aprobado, registrar la política efectiva y su aprobación cuando corresponda.

**EN** — Record HTTPS certificate validation and the HTTP policy separately for the authorized environment. If the HTTP origin is enabled for redirects, record the response status and the advertised destination without following the redirect. The destination must use HTTPS on the authorized origin. Leave sensitive values out of the record. When HTTP is disabled or an approved controlled environment is used, record the effective policy and its approval where applicable.

### Comprobación HTTP por ruta / HTTP check by route

**ES** — El comando recoge el estado y las cabeceras HTTPS de cada ruta. Comparar manualmente la salida con los valores esperados antes de registrar PASS.

**EN** — The command collects HTTPS status and headers for each route. Compare its output with the expected values before recording PASS.

| Petición / Request | Código y cabeceras esperados / Expected status and headers |
|---|---|
| `GET /` (origen web / web origin) | `200`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y/and `Referrer-Policy: strict-origin-when-cross-origin`. Registrar el estado de CSP por separado. / Record CSP status separately. |
| `GET /health` | `200` si responden servicio y BD; `503` es fallo de disponibilidad. Exigir `X-Content-Type-Options: nosniff`. La política de la aplicación no exige `Cache-Control: no-store` en esta ruta. / `200` when service and database are healthy; `503` fails availability. Require `X-Content-Type-Options: nosniff`. Application policy does not require `Cache-Control: no-store` on this route. |
| `GET /api/v1/calls` | `200`, `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`. El catálogo es público y no requiere token. / `200`, `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`. The catalogue is public and requires no token. |

**ES** — Usar el origen HTTPS de la API autorizado. En HTTPS fuera de local, comprobar también `Strict-Transport-Security` en ambas rutas. La aplicación emite `max-age=31536000` cuando ASGI reconoce HTTPS. Si la cabecera la aplica el proxy, contrastar el valor con la política efectiva del entorno. En local no se exige HSTS. `HEAD /health` devuelve `405`; la comprobación obligatoria usa `GET`.

**EN** — Use the authorized HTTPS API origin. Outside local development, also check both routes for `Strict-Transport-Security`. The application emits `max-age=31536000` when ASGI recognizes HTTPS. If the proxy sets HSTS, compare the value with the environment policy. Local development does not require HSTS. `HEAD /health` returns `405`; the mandatory check uses `GET`.

```sh
(
  : "${DEMO_WEB_ORIGIN:?Set the authorized HTTPS web origin}"
  : "${DEMO_API_ORIGIN:?Set the authorized HTTPS API origin}"
  check_route() {
    printf '%s\n' "$1"
    if result=$(curl --silent --show-error --proto '=https' --max-time 10 \
      --output /dev/null --dump-header - \
      --write-out '\nhttp_status=%{http_code}\ntls_verify_result=%{ssl_verify_result}\n' "$2"); then
      status=0
    else
      status=$?
    fi
    printf 'curl_exit=%s\n' "$status"
    printf '%s\n' "$result" |
      awk 'tolower($0) ~ /^(http\/|http_status=|tls_verify_result=|cache-control:|x-content-type-options:|strict-transport-security:|x-frame-options:|referrer-policy:|content-security-policy:)/'
  }
  check_route 'web GET /' "${DEMO_WEB_ORIGIN%/}/"
  check_route 'API GET /health' "${DEMO_API_ORIGIN%/}/health"
  check_route 'API GET /api/v1/calls' "${DEMO_API_ORIGIN%/}/api/v1/calls"
)
```

**ES** — Si `curl_exit` no es cero, registrar el fallo de transporte o certificado y marcar el estado HTTP como no observado si es `000`. Los demás controles continúan. Los blueprints estáticos de Render y nginx configuran únicamente las tres cabeceras web de la tabla, sin activar CSP. La candidata `base-uri 'self'; object-src 'none'; frame-ancestors 'none'` queda como propuesta documental; no restringe scripts, estilos ni conexiones, ni acredita protección completa frente a XSS. Cualquier activación requiere un cambio separado con decisión de Producto enlazada y evidencia de compatibilidad antes de integrar. El sitio estático de Render no ejecuta nginx. Comprobar las cabeceras efectivas y cualquier CSP ya existente en el proveedor después de aplicar la configuración al entorno autorizado. Producto debe registrar una decisión explícita sobre CSP antes de aceptar la demo. Ver [procedimiento de Render y respaldo local](../deploy/KAN-73-render-static-headers.md).

**EN** — A nonzero `curl_exit` indicates a transport or certificate failure. Record the HTTP status as unobserved if it is `000`. The remaining checks continue. The Render static blueprints and nginx configure only the three web headers in the table, without activating CSP. The candidate `base-uri 'self'; object-src 'none'; frame-ancestors 'none'` is documentation only; it does not restrict scripts, styles or connections, or establish complete XSS protection. Any activation requires a separate change with a linked Product decision and compatibility evidence before integration. Render static hosting does not run nginx. Check effective headers and any existing hosting-level CSP after applying configuration to the authorized environment. Product records an explicit CSP decision before accepting the demo. See the [Render and local fallback procedure](../deploy/KAN-73-render-static-headers.md).

CI observado: [#271 CI](https://github.com/EduGest-Platform/edugest-platform/actions/runs/46032355814) PASS (API/web/secrets/compose); [F1 E2E](https://github.com/EduGest-Platform/edugest-platform/actions/runs/46032355812) PASS en entorno desechable. No son evidencia del entorno real. #135 limita throttling por proceso; #25 declara retención pendiente; todos los hijos Jira finalizados no equivalen al DoD de la historia.

## EN
The table reconciles code-level controls with the missing environment checks. The proposed synthetic-demo retention targets (14 days for operational logs/CI artifacts and removal of the synthetic environment within 30 days after project closure) are recommendations, not approved policy or legal advice. Confirm provider limits, owners, backups and deletion mechanism; never purge or disable append-only without authorization. The checklist requires deployed SHA, TLS, headers, private DB, nondefault rotated secrets, scoped synthetic accounts and negative access checks, plus documented actual retention. Local checks on disposable PostgreSQL confirmed GET and HEAD status codes and the header differences in the table. HSTS and actual deployment acceptance still require evidence from the authorized environment. The story stays open until mandatory evidence and Yohanna/PO acceptance are recorded.


## Evidence record / Registro de evidencias (template — NOT_RUN)

Complete one record per authorized environment and deployed SHA. / Completar un registro por entorno autorizado y SHA desplegado. No secrets, tokens, raw logs or personal data. / Sin secretos, tokens, logs brutos ni datos personales.

| Control / Control | Expected result / Resultado esperado | Status | Redacted evidence / Evidencia redactada | Owner / Responsable |
|---|---|---|---|---|
| Deployment identity / Identidad | Deployed SHA matches reviewed CI; synthetic environment identified | NOT_RUN | — | Operator |
| Secrets / Secretos | No defaults, rotation confirmed, no values exposed | NOT_RUN | — | Operator |
| Certificado TLS / TLS certificate | Certificado válido para el origen autorizado o excepción aprobada / Valid certificate for the authorized origin or approved exception | NOT_RUN | — | Operator |
| Política HTTP / HTTP policy | Redirección al origen HTTPS autorizado, HTTP deshabilitado o excepción aprobada / Redirect to the authorized HTTPS origin, HTTP disabled, or approved exception | NOT_RUN | — | Operator |
| Cabeceras web / Web headers | `GET /`: 200, nosniff, DENY, strict-origin-when-cross-origin | NOT_RUN | — | Operator |
| CSP del origen web / Web-origin CSP | Registrar política efectiva o decisión explícita para la demo. / Record effective policy or explicit decision for the demo. | NOT_RUN | — | PO + Operator |
| Health headers / Cabeceras de salud | `GET /health`: 200, nosniff, HSTS where applicable | NOT_RUN | — | Operator |
| API headers / Cabeceras de API | `GET /api/v1/calls`: 200, no-store, nosniff, HSTS where applicable | NOT_RUN | — | Operator |
| Rate limits / Límites | Effective limits confirmed; no shared-environment load test | NOT_RUN | — | Operator + QA |
| Access / Acceso | Authorized request succeeds; anonymous 401, forbidden/out-of-scope 403 or 404; no disclosure | NOT_RUN | — | QA |
| Synthetic data / Datos sintéticos | Synthetic fixtures only, least-privilege demo roles | NOT_RUN | — | Operator + QA |
| Retention / Retención | Effective provider, CI, database and backup periods recorded; owner and removal date approved | NOT_RUN | — | PO + Operator |

Record date/time, SHA, environment, reviewer, result and evidence URL. Mark exceptions separately with owner, mitigation and explicit approval; an exception does not turn NOT_RUN into PASS. / Registrar fecha/hora, SHA, entorno, revisión, resultado y enlace. Las excepciones requieren responsable, mitigación y aprobación expresa; no convierten NOT_RUN en PASS.

**Gate decision / Decisión de gate:** BLOCKED until all mandatory controls have evidence and the PO and cross-reviewer record acceptance. / BLOCKED hasta acreditar todos los controles obligatorios y registrar la aceptación PO y revisión cruzada. This template is not a certification. / Esta plantilla no es una certificación.
