# KAN-73 — Render web headers / Cabeceras web de Render

28/11/2026 · Configuration PROPOSED; environment acceptance BLOCKED. / Configuración PROPOSED; aceptación del entorno BLOCKED.

## EN — Cause and configuration

The frontend has two hosting paths. Docker Compose uses the root `Dockerfile` and nginx; Render uses `runtime: static`, builds `dist`, and serves it directly. It never reads `infra/nginx.conf`. The API is a separate FastAPI service. A local web/API/database stack does not require cloud access unless explicitly configured to use remote services. This change does not change API URLs or database connections.

Live checks on 28 November found HTTP 200, valid HTTPS and `nosniff` on the staging web origin, but no `X-Frame-Options`, `Referrer-Policy` or CSP. GitHub associated the checked deployments with `a8fd47c0d19e37c290dba108fa96a60b425d7983`. This is evidence about that staging deployment, not about this proposed configuration.

Both `render.yaml` and `render.staging.yaml` now declare the headers under the static web service. The Docker/nginx configuration retains the same web policy. No new hosting service or paid plan is introduced. Render supports [custom static-site headers](https://render.com/docs/static-site-headers) and the Blueprint [`headers` field](https://render.com/docs/blueprint-spec).

| Path | Header | Value |
|---|---|---|
| `/*` | `X-Content-Type-Options` | `nosniff` |
| `/*` | `X-Frame-Options` | `DENY` |
| `/*` | `Referrer-Policy` | `strict-origin-when-cross-origin` |

**CSP is not activated by these files.** The candidate `base-uri 'self'; object-src 'none'; frame-ancestors 'none'` is documentation only. It restricts base URLs, embedded objects and framing, but not script/style sources or API connections, and is not a complete XSS policy. A separate activation change must link Product's decision and record compatibility checks before integration. A strict source policy requires separate application compatibility tests, including inline styles. Do not add `unsafe-inline` or broad source wildcards to claim a strict policy.

## ES — Motivo y configuración

La web tiene dos modalidades. Docker Compose usa el `Dockerfile` raíz y nginx; Render usa `runtime: static`, compila `dist` y lo sirve directamente. No lee `infra/nginx.conf`. La API es otro servicio FastAPI. Una instalación local de web/API/BD no necesita conectarse a la nube salvo configuración expresa. Este cambio no modifica URLs de API ni conexiones a BD.

Las comprobaciones del 28 de noviembre observaron HTTP 200, HTTPS válido y `nosniff` en la web de staging, pero faltaban `X-Frame-Options`, `Referrer-Policy` y CSP. GitHub vinculaba esos despliegues al SHA `a8fd47c0d19e37c290dba108fa96a60b425d7983`. No constituye evidencia de esta configuración propuesta.

Los dos blueprints declaran las tres cabeceras de la tabla para el servicio web estático. Docker/nginx conserva la misma política. No se añade otro servicio ni un plan de pago. **Estos archivos no activan CSP.** La candidata `base-uri 'self'; object-src 'none'; frame-ancestors 'none'` queda solo como documentación: limita URL base, objetos embebidos e incrustación en marcos; no limita scripts, estilos ni conexiones ni es una política completa frente a XSS. Su activación requiere otro cambio con decisión de Producto enlazada y comprobaciones de compatibilidad antes de integrar. Una política de fuentes estricta requiere pruebas específicas, incluidos estilos inline.

## Operator steps / Pasos del operador

1. **EN:** After review and authorized integration through `dev`, verify that the staging Blueprint tracks `dev` and `render.staging.yaml`; inspect the Blueprint change preview before applying/syncing. Production remains a separate, explicitly authorized operation through `main` and `render.yaml`. Do not deploy this working branch directly.
   **ES:** Tras revisión e integración autorizada por `dev`, comprobar que el Blueprint de staging sigue `dev` y `render.staging.yaml`; revisar la vista previa antes de aplicar/sincronizar. Producción mantiene autorización específica, `main` y `render.yaml`. No desplegar directamente esta rama de trabajo.
2. **EN:** If the existing service is not Blueprint-managed, open the static web service's header settings in Render and add the three rows above with path `/*`. Record this manual configuration and reconcile it with the Blueprint. Do not create duplicate header rules or add the CSP candidate as part of this operation. Existing hosting-level CSP rules are not removed by this change; inspect and record the effective policy separately.
   **ES:** Si el servicio no está gestionado por Blueprint, abrir sus ajustes de cabeceras en Render y añadir las tres filas con ruta `/*`. Registrar la configuración manual y conciliarla con el Blueprint. No duplicar reglas ni añadir la CSP candidata en esta operación. Este cambio no elimina reglas CSP existentes en el proveedor; comprobar y registrar por separado la política efectiva.
3. **EN:** Record the applied configuration time and deployed SHA. Repeat the GET probes in the [acceptance gate](../reports/KAN-73-demo-security-gate.md) for the web origin, `/health` and `/api/v1/calls`; also inspect a SPA path and an actual asset URL. Record HTTP-to-HTTPS redirects separately. A failed initial health probe must remain visible even if a retry succeeds.
   **ES:** Registrar fecha de aplicación y SHA desplegado. Repetir los GET del [gate](../reports/KAN-73-demo-security-gate.md), una ruta SPA y un recurso real. Registrar por separado redirecciones HTTP a HTTPS y cualquier fallo inicial aunque un reintento pase.
4. **EN:** With authorized synthetic accounts, verify login/logout, an allowed operation, denied role access and another scope's denial. Use the approved secure credential mechanism; never paste credentials or tokens into PR comments. Confirm effective secret rotation, exact CORS, proxy hops, private DB and synthetic-only data in the hosting dashboard without recording secret values. Do not load-test shared staging.
   **ES:** Con cuentas sintéticas autorizadas, verificar login/logout, acceso permitido, rol denegado y ámbito ajeno denegado. Usar el mecanismo seguro autorizado; nunca pegar contraseñas o tokens en comentarios. Confirmar en el panel rotación, CORS exacto, proxy hops, BD privada y datos sintéticos sin registrar valores secretos. No saturar staging compartido.
5. **EN:** Record actual log/artifact/database/backup retention, owner and removal date. The observed repository Actions retention setting was 90 days; selected workflow artifacts explicitly use 7 days. The proposed target is 14 days, so Product must accept the effective periods or approve changes/exceptions. A shorter retention setting can remove existing evidence; do not change it as part of a header fix.
   **ES:** Registrar retención efectiva de logs, artefactos, BD y copias, responsable y fecha de retirada. Actions mostraba 90 días a nivel repositorio y ciertos artefactos fijan 7 días. El objetivo propuesto es 14 días; Producto debe aceptar plazos efectivos o aprobar cambios/excepciones. Reducir retención puede eliminar evidencias existentes; no hacerlo como parte de este arreglo.
6. **EN:** Record Product's CSP/retention decisions and the independent reviewer's acceptance. Yohanna must update her outstanding review herself, or an authorized human must handle it through the agreed process. Fill the environment/SHA evidence table before accepting KAN-73. CI success does not fill missing environment checks.
   **ES:** Registrar decisiones PO sobre CSP/retención y aceptación de revisión independiente. Yohanna debe actualizar su revisión pendiente o una persona autorizada gestionarla por el proceso acordado. Completar la tabla por entorno/SHA antes de aceptar KAN-73. El CI no sustituye comprobaciones de entorno.

## Rollback / Reversión

**EN:** Revert the header configuration through the same authorized process, or restore the previous manually recorded values. Recheck the effective responses. Do not change database, secrets, DNS, deployment mode or API URLs to roll back headers. Keep the security gate blocked if mandatory headers are absent.

**ES:** Revertir cabeceras por el mismo procedimiento autorizado o restaurar valores manuales registrados; comprobar respuestas. No cambiar BD, secretos, DNS, modalidad de despliegue ni URLs de API. Mantener bloqueado el gate si faltan cabeceras obligatorias.
