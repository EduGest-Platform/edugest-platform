# EduGest API

FastAPI + SQLAlchemy 2 + Alembic on **PostgreSQL** (never SQLite: tests use the same database engine as production).
**Synthetic data only.** Authorisation is checked on the server by **role and scope**.

## Run it locally

A local installation has its own database and password. It is not connected to the hosted demo.

- **Just want to try the application?** Use the three Docker steps in the [main README](../README.md#run-it-locally).
- **Want to work on the code, or use your own Gemini key?** Follow the steps below.
- **Prefer an AI assistant to do it?** Use the [ready-made prompt](#let-an-ai-assistant-set-it-up).

You need Git, Docker Desktop (running), Python 3.12, Node 22 and pnpm 10. Ports 5432, 8000 and 5173 must be free.

### 1. Settings files

From the repository root, copy the templates **only if the files do not exist yet**:

```powershell
Copy-Item infra/.env.example infra/.env
Copy-Item api/.env.example api/.env
```

On macOS or Linux, use `cp` instead of `Copy-Item`.

| File | What to set |
| --- | --- |
| `infra/.env` | `GISTAR_DB_PASSWORD` (long, random, letters and digits) and `GISTAR_DEMO_PASSWORD` (your sign-in password) |
| `api/.env` | The same database password in both database URLs, and the same `GISTAR_DEMO_PASSWORD` |

Keep `127.0.0.1` in the database URLs. With `localhost`, each connection can take minutes on some Windows machines.

### 2. Database

From the repository root:

```bash
docker compose --env-file infra/.env -f infra/compose.yaml up -d --wait db
```

### 3. API

PowerShell:

```powershell
cd api
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\python.exe -m app.modules.knowledge.ingest
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --reload --no-access-log
```

macOS or Linux:

```bash
cd api
python3.12 -m venv .venv
.venv/bin/python -m pip install -e ".[dev]"
.venv/bin/python -m alembic upgrade head
.venv/bin/python -m app.seed
.venv/bin/python -m app.modules.knowledge.ingest
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --reload --no-access-log
```

Check [http://localhost:8000/health](http://localhost:8000/health); it answers `{"status":"ok","database":"ok"}`. The interactive documentation is at [http://localhost:8000/docs](http://localhost:8000/docs).

- `app.seed` can be run again safely. It does not change existing accounts.
- Without `app.modules.knowledge.ingest`, the assistant has no documents to quote.

### 4. Web app

In a second terminal, from the repository root.

PowerShell:

```powershell
pnpm install --frozen-lockfile
$env:VITE_GISTAR_API_URL = 'http://localhost:8000'
pnpm dev --host localhost --port 5173 --strictPort
```

macOS or Linux:

```bash
pnpm install --frozen-lockfile
VITE_GISTAR_API_URL=http://localhost:8000 pnpm dev --host localhost --port 5173 --strictPort
```

Open [http://localhost:5173](http://localhost:5173) and sign in with an account from the table below. For other addresses or ports, see the [installation guide](../docs/deploy/local-installation.md).

### Optional: AI-written answers

Without a key, the assistant searches by keywords and quotes the document text. For semantic search and written answers, add your own key to `api/.env` (never to Git), run the ingest step again and restart the API:

```dotenv
GISTAR_RAG_EMBED=true
GISTAR_LLM_ENABLED=true
GEMINI_API_KEY=your-own-key
```

The Docker setup does not pass these three settings to the API.

## Let an AI assistant set it up

Open the cloned repository with a coding assistant that can run commands, and paste this prompt:

```text
Set up EduGest on this computer, for local use only.

1. Read README.md and api/README.md and follow the "Run it locally" steps for my operating system.
2. First check that Git, Docker (running), Python 3.12, Node 22 and pnpm 10 are available, and that ports
   5432, 8000 and 5173 are free. If something is missing, tell me and stop. Do not install system software
   or stop other programs without asking me.
3. Create infra/.env and api/.env from their templates only if they do not exist. Do not ask me for
   passwords in the chat: leave GISTAR_DEMO_PASSWORD empty, ask me to type a new one into both files
   myself, and wait. Generate the database password with a command that writes it into the files without
   printing it. Keep 127.0.0.1 in the database URLs. Never print, commit or upload these files.
4. Do not delete existing Docker containers or volumes, and do not touch any remote environment.
5. Start the database, the API and the web app. Then verify that http://localhost:8000/health answers
   "ok" and that I can sign in at http://localhost:5173 as admin@gistar.example.
6. Finish by telling me what is running, how to stop it and anything that failed.
```

## Demo accounts

All accounts are synthetic and share the password in `GISTAR_DEMO_PASSWORD`.

| Account | Role and scope |
| --- | --- |
| `admin@gistar.example` | admin · global |
| `captacion.ia@gistar.example` | captacion · programme P-IA |
| `captacion.data@gistar.example` | captacion · programme P-DATA |
| `seleccion.ia@gistar.example` | seleccion · intake CONV-IA-2027A |
| `seleccion.ofertas@gistar.example` | seleccion · the open intakes of the new courses |
| `docente@gistar.example` | docente · cohorts COH-IA and COH-DATA; limited admissions actions (preselection, requirement exceptions, withdrawals) for the intakes that feed them, never the admission decision |
| `coordinacion@gistar.example` | coordinacion · global; aggregated academic figures, preselection, admission decisions and places |
| `aspirante-01@example.test` | person A-001, no internal role |
| `coder-01@example.test` | person E-001 enrolled in COH-IA, no internal role |

Set `GISTAR_DEMO_PASSWORD` **before** the first seed. An empty value creates accounts that cannot sign in, and changing it later does not update them.

## Tests

`pytest` migrates its database from `base` to `head` and **empties it**. Use only a database that nobody else uses; the template points to `gistar_test`.

The tests expect the built-in test password, not the one in your `api/.env`. Set it for that terminal only, as shown below, and close the terminal before starting the API again.

PowerShell, inside `api/`:

```powershell
$env:GISTAR_TEST_DATABASE_URL = (Select-String -Path .env -Pattern '^GISTAR_TEST_DATABASE_URL=(.+)$').Matches[0].Groups[1].Value
$env:GISTAR_DEMO_PASSWORD = 'gistar-demo-2026'
.\.venv\Scripts\python.exe -m pytest
```

macOS or Linux, inside `api/`:

```bash
export GISTAR_TEST_DATABASE_URL="$(grep '^GISTAR_TEST_DATABASE_URL=' .env | cut -d= -f2-)"
export GISTAR_DEMO_PASSWORD=gistar-demo-2026
.venv/bin/python -m pytest
```

The complete suite takes more than 10 minutes.

## Contract

Inside `api/`, run `.\.venv\Scripts\python.exe scripts/export_openapi.py` (macOS or Linux: `.venv/bin/python scripts/export_openapi.py`) to write `contracts/openapi.json`; then run `pnpm gen:api` at the root to regenerate `src/shared/api/schema.gen.ts`. `tests/test_contract.py` fails if the versioned contract does not match the API.

## Deployment configuration

Without `GISTAR_ENVIRONMENT`, the API assumes `production` and fails when secrets are missing. `GISTAR_ENVIRONMENT=local` is for localhost development only. Before exposing the API, set `staging` or `production`, a unique `GISTAR_DEMO_PASSWORD` of at least 20 characters, and the environment's `GISTAR_DATABASE_URL`. The API refuses to start with the default demo password or database URL. Keep real values in the provider's secret store, never in Git.

## Migrations

File numbers do not always follow execution order: there is no `0002`, and `0005` was re-parented onto `0007` when branches were merged. Nothing is renumbered, because changing `revision` on an already migrated database would break `alembic upgrade`.

A new migration always hangs from the current head (`alembic heads`), whatever the highest number is. Before a pull request that adds one, run `python -m scripts.check_alembic_heads` inside `api/` with the virtual environment's Python; it fails if there is more than one head, and CI runs it too.

## Login attempt limit

After `GISTAR_LOGIN_MAX_FAILURES` (5) failures for the same account within `GISTAR_LOGIN_WINDOW_MINUTES` (15) minutes, `/auth/login` answers `429` with `Retry-After`, even when the password is correct. The per-client limit is 4 times higher. A successful login clears the account counter.

Counters are kept in memory under SHA-256 keys, with no e-mail or IP in clear text, so this only covers a single instance. With several instances they must move to the database or a shared cache.

Behind a proxy (Render), `GISTAR_TRUSTED_PROXY_HOPS=1` (in `render*.yaml`) makes the per-client IP the **right-most** `X-Forwarded-For` entry, the one the proxy appends. Entries to its left are client-written and never used. With `0` (local), the header is ignored. **To verify on staging**, and again whenever the proxy chain changes: send `X-Forwarded-For: 1.2.3.4` and confirm the right-most entry is your public IP. If Render adds more hops, raise the value.

## Structure

```
app/core/      configuration, database, security (scrypt + opaque token), authorisation, audit, dependencies
app/modules/   one folder per domain: identity, catalog, admissions, preselection, selection, learning,
               attendance, competencies, submissions, assistant, knowledge, risk, audit and others
alembic/       reviewed migrations (0001 includes the insert-only trigger on audit_event)
tests/         pytest against PostgreSQL: authentication, applications, permissions, CRM, audit, contract
```
