# KAN-102 / KAN-73 — G-ENV preflight / Preflight del gate G-ENV

01/12/2026 · Owner Yohanna · Reviewer Elizabeth (security/permissions), Anas (web headers) · **PROPOSED** — no deployment, no secrets read, no Jira change.

## ES — Qué es y qué no es

`scripts/ci/genv_preflight.py` automatiza la parte **mecánica y de solo lectura** del gate G-ENV (KAN-73) que KAN-102 exige antes de desplegar el staging sintético. Tiene dos modos:

| Modo | Qué comprueba | Cuándo |
|---|---|---|
| `static` | `render.yaml` y `render.staging.yaml`: entorno `production`/`staging` (nunca `local`), ningún secreto con valor literal, contraseñas de demo con `generateValue`, CORS fijado solo en el panel, `GISTAR_TRUSTED_PROXY_HOPS=1`, base de datos sin acceso desde internet y PostgreSQL 16, tres cabeceras web, CSP **no** activada sin decisión de Producto, producción sin flags de demo y con auto-deploy apagado, staging solo desde `dev` tras CI, y aislamiento entre ambos (sin servicios ni base compartidos) | En cada PR (job `automation` del CI) |
| `probe` | `GET /`, `GET /health` y `GET /api/v1/calls` sobre los orígenes HTTPS **autorizados**: estado, cabeceras de la tabla del gate y `Strict-Transport-Security`. TLS verificado, sin seguir redirecciones, sin leer cuerpos | Solo a mano, por un operador autorizado, tras desplegar |

```sh
python scripts/ci/genv_preflight.py static                      # necesita PyYAML
python scripts/ci/genv_preflight.py probe \
  --web-origin https://<web-origin> --api-origin https://<api-origin> --out genv-probe.json
```

El informe solo contiene identificadores de control, `PASS`/`FAIL` y un motivo corto: nunca valores de variables, secretos, cuerpos ni cookies. Salida: `0` sin fallos, `1` con algún `FAIL`, `2` si la entrada no se puede leer.

La comprobación de secretos revisa las variables declaradas en cada servicio. La API debe enlazar `DATABASE_URL` con la cadena de conexión de la base declarada en su propio blueprint. El blueprint debe omitir `GISTAR_DATABASE_URL`, que tiene prioridad en el arranque. El sondeo exige un único `max-age` numérico y positivo en la cabecera HSTS.

**Límites explícitos.** Un resultado `PASS` automatizado **no abre G-ENV**: el informe siempre declara `overall_status: G_ENV_NOT_OPENED` y lista como `MANUAL_PENDING` los controles que solo puede acreditar una persona (secretos distintos y rotados, CORS exacto, datos sintéticos, smoke RBAC 401/403/404 y aceptación de retención por Producto). La comprobación estática lee el repositorio, no la configuración efectiva del panel de Render. El sondeo no sustituye la revisión de la CSP efectiva del proveedor ni las pruebas con cuentas sintéticas. No se ha ejecutado ningún sondeo contra staging ni producción al crear este incremento.

### Relación con los tickets

| Ticket | Aportación | Sigue pendiente |
|---|---|---|
| KAN-73 | Convierte las tablas de cabeceras y los controles de blueprint del gate en una comprobación repetible | Evidencia de entorno, smoke RBAC con cuentas sintéticas, decisión CSP y retención (Elizabeth/Producto) |
| KAN-102 | Condición previa verificable «solo tras superar G-ENV» para el despliegue de staging | Autorización explícita de despliegue, revisión del informe `probe` y decisión humana; el despliegue sigue sin hacerse |

## EN — What it is and what it is not

`scripts/ci/genv_preflight.py` automates the **mechanical, read-only** part of the G-ENV gate (KAN-73) that KAN-102 requires before the synthetic staging deployment. Two modes:

| Mode | What it checks | When |
|---|---|---|
| `static` | `render.yaml` and `render.staging.yaml`: `production`/`staging` environment (never `local`), no literal secret values, demo passwords generated, CORS set only in the dashboard, `GISTAR_TRUSTED_PROXY_HOPS=1`, database closed to the internet and PostgreSQL 16, the three web headers, CSP **not** activated without a Product decision, production without demo flags and with auto-deploy off, staging only from `dev` after CI, and isolation between both (no shared services or database) | Every PR (`automation` CI job) |
| `probe` | `GET /`, `GET /health`, `GET /api/v1/calls` on the **authorised** HTTPS origins: status, the gate's header table and `Strict-Transport-Security`. Verified TLS, redirects not followed, bodies never read | Manually, by an authorised operator, after deploying |

The report holds only control ids, `PASS`/`FAIL` and a short reason: never variable values, secrets, bodies or cookies. Exit codes: `0` no failures, `1` at least one `FAIL`, `2` unreadable input.

The secret check covers variables declared in every service. The API must bind `DATABASE_URL` to the connection string of its own blueprint database. The blueprint must omit `GISTAR_DATABASE_URL`, which takes precedence at startup. The probe requires exactly one positive numeric `max-age` in the HSTS header.

**Explicit limits.** An automated `PASS` **does not open G-ENV**: the report always states `overall_status: G_ENV_NOT_OPENED` and lists as `MANUAL_PENDING` the controls only a person can attest (distinct rotated secrets, exact CORS, synthetic data, 401/403/404 RBAC smoke, Product's retention acceptance). The static mode reads the repository, not the effective Render dashboard configuration. The probe does not replace inspecting the provider's effective CSP or synthetic-account tests. No probe was run against staging or production when this increment was created.

## Validation / Validación

See the PR body for the commands and results actually run. / Los comandos y resultados realmente ejecutados constan en el cuerpo del PR.
