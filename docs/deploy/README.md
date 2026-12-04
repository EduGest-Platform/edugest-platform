# Guía de despliegue / Deployment guide

> Estado / Status (04/12/2026): staging está desplegado desde `dev`; la web, `/health` y `/docs` responden. El despliegue de producción no se ha verificado y requiere autorización del equipo. / Staging is deployed from `dev`; the web app, `/health` and `/docs` respond. The production deployment has not been verified and requires team authorisation.
> Solo datos sintéticos / Synthetic data only.

Estudio de límites, viabilidad y condiciones pendientes / Limits, feasibility and pending gates: [KAN-142 (17/11/2026)](KAN-142-render-feasibility.md). No autoriza despliegue / Does not authorize deployment.

Preflight automatizado del gate G-ENV (solo lectura; no lo abre) / Automated, read-only G-ENV preflight (does not open the gate): [KAN-102](KAN-102-genv-preflight.md).

## ES · Local con Docker Compose

Necesitas Docker Desktop en marcha. Este recorrido arranca todos los servicios, incluido MLflow.

1. `cp infra/.env.example infra/.env` y pon un valor aleatorio largo en `GISTAR_DB_PASSWORD` y otro en `GISTAR_DEMO_PASSWORD` (la contraseña de las cuentas sintéticas; no tiene valor por defecto).
2. `docker compose -f infra/compose.yaml config --quiet` (valida sin imprimir secretos).
3. `docker compose -f infra/compose.yaml up -d --build --wait`
4. `bash infra/smoke-test.sh` y guarda la salida como evidencia (YO1).

| Servicio | URL |
|---|---|
| Web (HTTP, sin TLS; solo local) | http://localhost:8443 |
| API (docs) | http://localhost:8000/docs |
| MLflow | http://localhost:5000 |

Para parar: `docker compose -f infra/compose.yaml down`. Añadir `-v` **borra para siempre** la base de datos local y los datos de MLflow.

## ES · Render (solo con autorización)

1. En Render: **New → Blueprint**, selecciona el repositorio y confirma `render.yaml`.
2. Render crea `edugest-db`, `edugest-api` y `edugest-web`. Rellena los valores marcados como manuales:
   - `edugest-web` → `VITE_GISTAR_API_URL`: URL pública de la API (sin barra final).
   - `edugest-api` → `GISTAR_CORS_ORIGINS`: lista JSON con la URL pública de la web, por ejemplo `["https://edugest-web.onrender.com"]`.
3. Como la web se compila con la URL de la API, vuelve a desplegar `edugest-web` tras fijar `VITE_GISTAR_API_URL`.
4. Comprueba `https://<api>/health` y entra con una cuenta sintética (la contraseña está en `GISTAR_DEMO_PASSWORD`, en el panel de Render).

Límites del plan gratuito: los servicios se duermen sin tráfico (primera petición lenta) y la base caduca a los 30 días.

### Despliegues, migraciones y semilla

- El despliegue automático está desactivado: un `push` no despliega nada. Para desplegar, con autorización del equipo, abre el servicio en Render y usa **Manual Deploy → Deploy latest commit**.
- Las migraciones (`alembic upgrade head`) y la semilla (`python -m app.seed`) corren cada vez que arranca la API, en `api/docker-entrypoint.sh`. No usamos `preDeployCommand`.
- Se pueden repetir sin riesgo: Alembic aplica solo lo pendiente y la semilla no hace nada si ya hay datos (imprime «datos ya presentes»). Para comprobarlo en local: `docker compose -f infra/compose.yaml restart api` y luego `docker compose -f infra/compose.yaml logs --no-color api`.
- MLflow no se despliega en Render; solo existe en el compose local.
- El frontend está en la raíz del repo, por eso `render.yaml` no usa `rootDir`.

## ES · Staging (entorno de pruebas del equipo)

Estado: creado en Render (primer despliegue registrado el 19/11/2026). Es un segundo despliegue, con su propia base de datos y sus propios secretos, que se construye desde la rama `dev`. **Cada push a `dev` se despliega automáticamente cuando el CI de GitHub pasa** (`autoDeployTrigger: checksPass`), por decisión de la PO del 19/11/2026 registrada como excepción en ADR-0008. Producción sigue siendo manual. Sirve para que el equipo vea y pruebe los cambios ya integrados antes de pasarlos a `main`.

| Entorno | Rama | Blueprint | `GISTAR_ENVIRONMENT` | Despliegue |
|---|---|---|---|---|
| local | rama de trabajo | `infra/compose.yaml` | `local` | manual, en tu PC |
| staging | `dev` | `render.staging.yaml` | `staging` | automático en cada push a `dev` si el CI de GitHub pasa (`checksPass`) |
| producción | `main` | `render.yaml` | `production` | manual y autorizado |

Flujo: PR de la rama de trabajo a `dev`, CI y revisión, fusión, staging se despliega solo cuando el CI del commit de `dev` pasa, el equipo lo prueba, PR de `dev` a `main` y despliegue manual de producción.

Antes de crearlo: KAN-101 debe estar integrada en `dev` (lo está desde el 19/11/2026). Es lo que hace que staging **rechace** la contraseña y la base de datos de demo; sin ella, `GISTAR_ENVIRONMENT=staging` no protege nada y no hay que desplegar.

Crearlo (solo con autorización del PO):

1. En Render: **New → Blueprint**, selecciona el repositorio, rama `dev` y **Blueprint Path** `render.staging.yaml`.
2. Render crea `edugest-db-staging`, `edugest-api-staging` y `edugest-web-staging`. Rellena los valores manuales: `VITE_GISTAR_API_URL` (URL pública de `edugest-api-staging`) y `GISTAR_CORS_ORIGINS` (por ejemplo `["https://edugest-web-staging.onrender.com"]`).
3. Tras fijar `VITE_GISTAR_API_URL`, lanza una vez a mano el despliegue de `edugest-web-staging` para que la web se compile con esa URL. Desde ahí, los siguientes pushes a `dev` se despliegan solos.
4. Comprueba `/health` y entra con una cuenta sintética. La contraseña es `GISTAR_DEMO_PASSWORD` de staging, en su panel de Render, y es distinta de la de producción.

Comprobaciones tras crear el entorno (sin resultado registrado en esta guía, salvo `/health`; el CI solo valida el YAML):

- [ ] La API arranca: `/health` devuelve `database: ok`, es decir, conecta con `edugest-db-staging`.
- [ ] Alembic llegó a la última revisión (`alembic current` en el shell de Render) y los datos sintéticos están cargados.
- [ ] El login funciona con la contraseña generada de staging, y la de producción **no** entra.
- [ ] La web de staging llama a la API desde su origen sin error CORS (incluidas las operaciones `PUT`).
- [ ] Staging y producción no comparten base de datos ni secretos: URLs de base distintas y valores de `GISTAR_DEMO_PASSWORD` distintos (comparar sin copiar los valores en ningún texto).

Límites y decisiones pendientes:

- La base gratuita de Render es una por workspace (KAN-142). Decisión del PO (18/11/2026): staging va en el workspace de Elizabeth (PO) y producción en el de Yohanna (SM). Cada workspace tiene su base gratuita y sus 750 horas mensuales, y cada persona conecta su cuenta de Render con el repositorio de GitHub.
- La base gratuita caduca a los 30 días: apuntar la fecha de creación de cada una.
- Excepción a ADR-0008 (aprobada por la PO el 19/11/2026 y anotada en el ADR): staging despliega solo con `checksPass`; producción mantiene `autoDeployTrigger: "off"`. El CI comprueba ambas cosas.
- Con `checksPass`, Render espera a que terminen los checks de GitHub del commit y considera aceptables los estados `success`, **`neutral` y `skipped`** según la [documentación de Render](https://render.com/docs/deploys#integrating-with-ci) citada en la revisión (no verificada desde este entorno). Un job omitido por filtros de rutas (por ejemplo, el E2E) o marcado como neutral **no** bloquea el despliegue; si eso no basta, hay que hacer obligatorios los jobs necesarios o mantener el despliegue manual.

## EN · Local with Docker Compose

Docker Desktop must be running. These steps start every service, including MLflow.

1. `cp infra/.env.example infra/.env` and set a long random value for both `GISTAR_DB_PASSWORD` and `GISTAR_DEMO_PASSWORD` (the password of the synthetic accounts; it has no default).
2. `docker compose -f infra/compose.yaml config --quiet` (validates without printing secrets).
3. `docker compose -f infra/compose.yaml up -d --build --wait`
4. `bash infra/smoke-test.sh` and keep the output as evidence (YO1).

Web is plain HTTP on http://localhost:8443 (no TLS, local only). Stop with `docker compose -f infra/compose.yaml down`. Adding `-v` **permanently erases** the local database and MLflow data.

## EN · Render (only with authorisation)

1. In Render: **New → Blueprint**, pick the repository and confirm `render.yaml`.
2. Render creates `edugest-db`, `edugest-api` and `edugest-web`. Fill the manual values:
   - `edugest-web` → `VITE_GISTAR_API_URL`: the API's public URL (no trailing slash).
   - `edugest-api` → `GISTAR_CORS_ORIGINS`: JSON list with the web's public URL, e.g. `["https://edugest-web.onrender.com"]`.
3. The web is built with the API URL, so redeploy `edugest-web` after setting `VITE_GISTAR_API_URL`.
4. Check `https://<api>/health` and sign in with a synthetic account (password is `GISTAR_DEMO_PASSWORD` in the Render dashboard).

Free-plan limits: services sleep without traffic (slow first request) and the database expires after 30 days.

### Deploys, migrations and seed

- Auto-deploy is off: a push deploys nothing. To deploy, with team authorisation, open the service in Render and use **Manual Deploy → Deploy latest commit**.
- Migrations (`alembic upgrade head`) and the seed (`python -m app.seed`) run every time the API starts, in `api/docker-entrypoint.sh`. We do not use `preDeployCommand`.
- They are safe to repeat: Alembic applies only what is pending and the seed does nothing when data already exists (it prints "datos ya presentes"). To check it locally: `docker compose -f infra/compose.yaml restart api`, then `docker compose -f infra/compose.yaml logs --no-color api`.
- MLflow is not deployed to Render; it only exists in the local compose.
- The frontend is at the repo root, which is why `render.yaml` has no `rootDir`.

## EN · Staging (the team's test environment)

Status: created on Render (first recorded deployment 19/11/2026). It is a second deployment, with its own database and secrets, built from the `dev` branch. **Every push to `dev` deploys automatically once GitHub CI passes** (`autoDeployTrigger: checksPass`), by PO decision of 19/11/2026, recorded as an exception in ADR-0008. Production stays manual. It lets the team see and test integrated changes before they move to `main`.

| Environment | Branch | Blueprint | `GISTAR_ENVIRONMENT` | Deploy |
|---|---|---|---|---|
| local | working branch | `infra/compose.yaml` | `local` | manual, on your PC |
| staging | `dev` | `render.staging.yaml` | `staging` | automatic on every push to `dev` when GitHub CI passes (`checksPass`) |
| production | `main` | `render.yaml` | `production` | manual and authorised |

Flow: PR from the working branch to `dev`, CI and review, merge, staging deploys by itself once the `dev` commit's CI passes, the team tests it, PR from `dev` to `main`, then a manual production deploy.

Before creating it: KAN-101 must be merged into `dev` (it is, since 19/11/2026). It is what makes staging **reject** the demo password and database; without it `GISTAR_ENVIRONMENT=staging` protects nothing and it must not be deployed.

Create it (only with PO authorisation):

1. In Render: **New → Blueprint**, pick the repository, branch `dev` and **Blueprint Path** `render.staging.yaml`.
2. Render creates `edugest-db-staging`, `edugest-api-staging` and `edugest-web-staging`. Fill the manual values: `VITE_GISTAR_API_URL` (public URL of `edugest-api-staging`) and `GISTAR_CORS_ORIGINS` (for example `["https://edugest-web-staging.onrender.com"]`).
3. After setting `VITE_GISTAR_API_URL`, trigger one manual deploy of `edugest-web-staging` so the web is built with that URL. From then on, pushes to `dev` deploy by themselves.
4. Check `/health` and sign in with a synthetic account. The password is staging's `GISTAR_DEMO_PASSWORD` in its Render dashboard, and differs from production's.

Checks after creating the environment (no result recorded in this guide, except `/health`; CI only validates the YAML):

- [ ] The API starts: `/health` returns `database: ok`, i.e. it reaches `edugest-db-staging`.
- [ ] Alembic reached the latest revision (`alembic current` in the Render shell) and the synthetic data is loaded.
- [ ] Login works with staging's generated password, and production's password does **not** work.
- [ ] The staging web calls the API from its origin with no CORS error (including `PUT` operations).
- [ ] Staging and production share no database or secrets: different database URLs and different `GISTAR_DEMO_PASSWORD` values (compare without copying the values into any text).

Limits and pending decisions:

- Render's free database is one per workspace (KAN-142). PO decision (18/11/2026): staging lives in Elizabeth's workspace (PO) and production in Yohanna's (SM). Each workspace has its own free database and its own 750 monthly hours, and each person connects their Render account to the GitHub repository.
- The free database expires after 30 days: note the creation date of each one.
- ADR-0008 exception (approved by the PO on 19/11/2026 and noted in the ADR): staging auto-deploys with `checksPass`; production keeps `autoDeployTrigger: "off"`. CI checks both.
- With `checksPass`, Render waits for the commit's GitHub checks and accepts `success`, **`neutral` and `skipped`** as passing according to the [Render docs](https://render.com/docs/deploys#integrating-with-ci) cited in the review (not verified from this environment). A job skipped by path filters (for example the E2E) or reported as neutral does **not** block the deploy; if that is not enough, make the required jobs mandatory or keep deploys manual.

## Local fallback / Respaldo local

[Operator runbook: preparation, one-command startup and failure handling (KAN-212)](KAN-212-local-fallback.md) / Runbook operativo de preparación, arranque y diagnóstico; distingue instrucciones de ejecución comprobada.
