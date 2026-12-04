<p align="center">
  <img src="public/favicon.svg" alt="EduGest logo" width="88" height="88">
</p>

<h1 align="center">EduGest · Education Management Platform</h1>

<p align="center">From the course catalogue to admission, enrolment and academic follow-up, in one place.</p>

<p align="center">
  <a href="#try-it">Demo</a> ·
  <a href="#demo-in-pictures">Screenshots</a> ·
  <a href="#experimental-dropout-support">Dropout support</a> ·
  <a href="#run-it-locally">Run it locally</a> ·
  <a href="#team">Team</a>
</p>

EduGest is an **educational project** from Fundación Somos F5's 1,250-hour AI and Big Data Bootcamp (2026). It uses **synthetic data only**. Admission, exclusion and withdrawal decisions are always made by authorised people.

## Try it

[**Watch the recorded EduGest demo**](https://drive.google.com/file/d/1aV5PKU-qa_KO1rRQPulBbXnI9pawFTrp/view?usp=drive_link) (Google Drive).

| | Hosted demo | On your computer |
| --- | --- | --- |
| Where | [edugest-web-staging.onrender.com](https://edugest-web-staging.onrender.com/) | [Run it locally](#run-it-locally) |
| Sign-in | **On request only:** [ask the team for a demo on LinkedIn](#team) | You choose your own password |
| What you can see | The public pages without signing in; the rest during your demo | Every role and journey, with your own synthetic data |

> [!IMPORTANT]
> The hosted demo database is on Render's free plan, which **ends on 19 December 2026**. After that date the hosted demo will stop working. Local installations are not affected.

The hosted demo runs on a free plan, so the first page load can take a while. Your local installation is completely separate from it: it has its own database and password.

## Highlights

- **Apply without an account:** anyone can browse the open courses and send an application.
- **Access by role and scope:** the server checks who you are and which programme, intake or cohort you may see.
- **People decide:** admission, exclusion and withdrawal are never automatic.
- **An assistant that cites its sources:** it answers from the course documents and says when there is no source.
- **Teacher-led support:** staff can review experimental dropout signals in their cohort and record a support note or close an alert. Signals do not make decisions about learners.
- **Audit log:** it records who did what and when; entries cannot be edited from the application.

## Demo in pictures

Screenshots of a local installation with synthetic data. Click an image to enlarge it, or a title to fold its block.

<details open>
<summary><h3>Applying for a course</h3></summary>

<table>
  <tr>
    <td width="33%" valign="top"><a href="docs/images/02-catalogue.webp"><img src="docs/images/02-catalogue.webp" alt="Public course catalogue" width="100%"></a><br><sub>Public course catalogue</sub></td>
    <td width="33%" valign="top"><a href="docs/images/04-application-form.webp"><img src="docs/images/04-application-form.webp" alt="Application without creating an account" width="100%"></a><br><sub>Application without creating an account</sub></td>
    <td width="33%" valign="top"><a href="docs/images/05-sign-in.webp"><img src="docs/images/05-sign-in.webp" alt="Sign-in for staff and learners" width="100%"></a><br><sub>Sign-in for staff and learners</sub></td>
  </tr>
</table>

</details>

<details open>
<summary><h3>Admissions and selection</h3></summary>

<table>
  <tr>
    <td width="33%" valign="top"><a href="docs/images/06-selection-home.webp"><img src="docs/images/06-selection-home.webp" alt="Selection dashboard" width="100%"></a><br><sub>Selection dashboard</sub></td>
    <td width="33%" valign="top"><a href="docs/images/07-applications.webp"><img src="docs/images/07-applications.webp" alt="Application list" width="100%"></a><br><sub>Application list</sub></td>
    <td width="33%" valign="top"><a href="docs/images/08-board-mode.webp"><img src="docs/images/08-board-mode.webp" alt="Board mode, by stage" width="100%"></a><br><sub>Board mode, by stage</sub></td>
  </tr>
</table>

</details>

<details open>
<summary><h3>Application record and teamwork</h3></summary>

<table>
  <tr>
    <td width="33%" valign="top"><a href="docs/images/09-application-record.webp"><img src="docs/images/09-application-record.webp" alt="Application record, step by step" width="100%"></a><br><sub>Application record, step by step</sub></td>
    <td width="33%" valign="top"><a href="docs/images/10-program-board.webp"><img src="docs/images/10-program-board.webp" alt="Programme discussion board" width="100%"></a><br><sub>Programme discussion board</sub></td>
    <td width="33%" valign="top"><a href="docs/images/11-calendar.webp"><img src="docs/images/11-calendar.webp" alt="Cohort calendar" width="100%"></a><br><sub>Cohort calendar</sub></td>
  </tr>
</table>

</details>

<details open>
<summary><h3>Teaching</h3></summary>

<table>
  <tr>
    <td width="33%" valign="top"><a href="docs/images/12-teacher-home.webp"><img src="docs/images/12-teacher-home.webp" alt="Teacher dashboard" width="100%"></a><br><sub>Teacher dashboard</sub></td>
    <td width="33%" valign="top"><a href="docs/images/17-attendance.webp"><img src="docs/images/17-attendance.webp" alt="Attendance" width="100%"></a><br><sub>Attendance</sub></td>
    <td width="33%" valign="top"><a href="docs/images/14-analytics.webp"><img src="docs/images/14-analytics.webp" alt="Group analytics" width="100%"></a><br><sub>Group analytics</sub></td>
  </tr>
</table>

</details>

<details open>
<summary><h3>Learning follow-up</h3></summary>

<table>
  <tr>
    <td width="33%" valign="top"><a href="docs/images/15-competencies.webp"><img src="docs/images/15-competencies.webp" alt="Competencies" width="100%"></a><br><sub>Competencies</sub></td>
    <td width="33%" valign="top"><a href="docs/images/16-submissions.webp"><img src="docs/images/16-submissions.webp" alt="Submissions and feedback" width="100%"></a><br><sub>Submissions and feedback</sub></td>
    <td width="33%" valign="top"><a href="docs/images/22-learner-progress.webp"><img src="docs/images/22-learner-progress.webp" alt="Learner progress" width="100%"></a><br><sub>Learner progress</sub></td>
  </tr>
</table>

</details>

<details open>
<summary><h3>Document assistant</h3></summary>

<table>
  <tr>
    <td width="33%" valign="top"><a href="docs/images/19-assistant.webp"><img src="docs/images/19-assistant.webp" alt="Cited answers from course documents" width="100%"></a><br><sub>Cited answers from course documents</sub></td>
    <td width="33%" valign="top"><a href="docs/images/20-assistant-documents.webp"><img src="docs/images/20-assistant-documents.webp" alt="Documents the assistant can use" width="100%"></a><br><sub>Documents the assistant can use</sub></td>
    <td width="33%" valign="top"><a href="docs/images/21-learner-home.webp"><img src="docs/images/21-learner-home.webp" alt="Learner dashboard" width="100%"></a><br><sub>Learner dashboard</sub></td>
  </tr>
</table>

</details>

<details open>
<summary><h3>Administration</h3></summary>

<table>
  <tr>
    <td width="33%" valign="top"><a href="docs/images/23-admin-home.webp"><img src="docs/images/23-admin-home.webp" alt="Administration dashboard" width="100%"></a><br><sub>Administration dashboard</sub></td>
    <td width="33%" valign="top"><a href="docs/images/24-people-and-access.webp"><img src="docs/images/24-people-and-access.webp" alt="People and access" width="100%"></a><br><sub>People and access</sub></td>
    <td width="33%" valign="top"><a href="docs/images/25-audit.webp"><img src="docs/images/25-audit.webp" alt="Audit log" width="100%"></a><br><sub>Audit log</sub></td>
  </tr>
</table>

</details>

## Experimental dropout support

EduGest uses a logistic regression baseline trained and evaluated only on synthetic data. It explores how attendance, delayed submissions and competency indicators could inform a teacher's review. An alert is a prompt for support, not a diagnosis or an automatic decision. A teacher reviews it and records what they did; closing an alert does not change enrolment.

- **Scheduled workflow at the documentation cut:** the [synthetic scoring workflow on `dev` at this cut](https://github.com/EduGest-Platform/edugest-platform/blob/1f8a882b7318268bae551f2fd750fd4a7bd5cab4/.github/workflows/synthetic-dropout-scoring.yml) is configured for Mondays at 05:23 UTC and can also be started manually. It trains, evaluates and scores a synthetic holdout, then reports aggregate counts. Import is a separate step on the version at that cut.
- **End-to-end PR evidence:** [the #464 demonstration run](https://github.com/EduGest-Platform/edugest-platform/actions/runs/47336172927/job/145051994782) registered an unpromoted model in runner-local MLflow. Of 120 synthetic observations, 116 were scored and 27 produced experimental signals. The test explicitly mapped **one** signal to a demo enrolment, imported it twice without duplication in disposable PostgreSQL, and verified in Chromium that a teacher recorded support and closed the alert. The enrolment stayed active. This run did not deploy or write to staging.

| Before teacher review | After teacher review |
| --- | --- |
| [![Synthetic pending support alert, showing attendance and competency indicators](docs/images/26-dropout-alert-pending.webp)](docs/images/26-dropout-alert-pending.webp) | [![Synthetic closed support alert with separate support and closure entries](docs/images/27-dropout-alert-closed.webp)](docs/images/27-dropout-alert-closed.webp) |

Click either screenshot to open it at its original 1280 × 900 resolution. The model and threshold are experimental and have not been validated on real learners. See the [machine learning guide](ml/README.md) and [model card](docs/reports/KAN-210-dropout-model-card.md).

## Run it locally

You need Git and Docker Desktop (**running**), with ports 5432, 8000 and 8443 free (and 5000 if you start every service, including MLflow).

**1. Get the code**

```bash
git clone https://github.com/EduGest-Platform/edugest-platform.git
cd edugest-platform
```

**2. Create your settings file**

PowerShell:

```powershell
Copy-Item infra/.env.example infra/.env
```

macOS / Linux:

```bash
cp infra/.env.example infra/.env
```

Open `infra/.env` and set:

```dotenv
GISTAR_DB_PASSWORD=<a-long-random-value-letters-and-digits>
GISTAR_DEMO_PASSWORD=<a-new-password-you-use-nowhere-else>
GISTAR_DEMO_CHAIN=true
```

Replace the values between `<` and `>`; `infra/.env.example` shows a command to generate a random one. `GISTAR_DEMO_CHAIN=true` adds the teacher activity data used for the end-to-end demo. Never commit `infra/.env`. In a fresh local database, the API applies migrations and loads the synthetic seed during start-up.

**3. Start it**

```bash
docker compose -f infra/compose.yaml up -d --build --wait db api web
```

**4. Sign in** at [http://localhost:8443](http://localhost:8443) with `admin@gistar.example` and your `GISTAR_DEMO_PASSWORD`. The other [demo accounts](#demo-accounts) use the same password.

The interactive API documentation is at [http://localhost:8000/docs](http://localhost:8000/docs).

To stop it: `docker compose -f infra/compose.yaml down`. Adding `-v` also **erases the local database**.

Without Docker, or if you want an AI assistant to set it up for you, see the [API guide](api/README.md#run-it-locally).

<details>
<summary><h3>Troubleshooting</h3></summary>

| Symptom | What to do |
| --- | --- |
| `failed to connect to the docker API` | Start Docker Desktop and wait until it is ready. |
| `Set GISTAR_DEMO_PASSWORD in infra/.env` | Fill in both passwords in `infra/.env`. |
| A port is already in use | Stop whatever is using 5432, 8000 or 8443. |
| The API does not start after changing `GISTAR_DB_PASSWORD` | The existing database keeps the first password. Restore it, or erase the local data with `down -v`. |
| A new `GISTAR_DEMO_PASSWORD` is rejected | Accounts are created once. Erase the local data with `down -v` and start again. |
| `infra/smoke-test.sh` fails on MLflow | The command above does not start MLflow. Run `docker compose -f infra/compose.yaml up -d --build --wait` (all services). |

</details>

<details>
<summary><h3>Demo accounts</h3></summary>

All accounts are synthetic and share the password you set in `GISTAR_DEMO_PASSWORD`. With `GISTAR_DEMO_CHAIN=true` there are also `seleccion.data@gistar.example` and `laura@gistar.example` (two roles), and the teacher gets two more cohorts.

| Account | Role and scope |
| --- | --- |
| `admin@gistar.example` | Administration, everything |
| `captacion.ia@gistar.example` | Recruitment, AI programme |
| `captacion.data@gistar.example` | Recruitment, Data programme |
| `seleccion.ia@gistar.example` | Selection, AI intake 2027A |
| `seleccion.ofertas@gistar.example` | Selection, the new open courses |
| `docente@gistar.example` | Teacher of the demo cohorts; some preselection and withdrawal actions, never the admission decision |
| `coordinacion@gistar.example` | Coordination: aggregated figures, preselection and admission decisions |
| `coder-01@example.test` | Learner |
| `aspirante-01@example.test` | Applicant |

</details>

## Known limitations

- The interface offers English and Spanish, but some screens and the sample content are still in Spanish only.
- AI-written answers need your own Gemini API key and a [local installation without Docker](api/README.md#run-it-locally).
- The connectors panel and the profile change requests are demonstrations: nothing is connected or sent.
- Email and Zoom are switched off unless you configure them.
- This is an educational project with synthetic data; it is not meant to hold real personal data.

## About the project

<details>
<summary><h3>Technology</h3></summary>

| Area | Tools |
| --- | --- |
| Web | ![React](https://img.shields.io/badge/React-19-087ea4?style=flat-square) ![Vite](https://img.shields.io/badge/Vite-8-646cff?style=flat-square) ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-007b89?style=flat-square) |
| API | ![Python](https://img.shields.io/badge/Python-3.12-3776ab?style=flat-square) ![FastAPI](https://img.shields.io/badge/FastAPI-00796b?style=flat-square) ![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2-a32128?style=flat-square) ![OpenAPI](https://img.shields.io/badge/OpenAPI-397500?style=flat-square) |
| Data | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1?style=flat-square) ![pgvector](https://img.shields.io/badge/pgvector-4169e1?style=flat-square) ![Alembic](https://img.shields.io/badge/Alembic-5f6368?style=flat-square) |
| Machine learning | ![scikit-learn](https://img.shields.io/badge/scikit--learn-F7931E?style=flat-square) ![MLflow](https://img.shields.io/badge/MLflow-0194E2?style=flat-square) · Local tracking and model registry |
| Testing and infrastructure | ![Vitest](https://img.shields.io/badge/Vitest-557400?style=flat-square) ![pytest](https://img.shields.io/badge/pytest-146d91?style=flat-square) ![Chromium](https://img.shields.io/badge/Chromium-3169bf?style=flat-square) ![Docker Compose](https://img.shields.io/badge/Docker_Compose-1768ba?style=flat-square) ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2457a6?style=flat-square) |

</details>

<details>
<summary><h3>Architecture</h3></summary>

```mermaid
flowchart LR
    Web["Web · React + Vite"] -->|HTTP / JSON| API["API · FastAPI"]
    API -->|SQLAlchemy| DB[("PostgreSQL + pgvector")]
    Alembic["Alembic"] -->|migrations| DB
    Contract["OpenAPI"] -->|generated types| Web
```

The web app calls FastAPI through a client typed from the OpenAPI contract. In server mode, FastAPI checks role and scope permissions on every protected request; the catalogue and the application form are public. Views that still use demo data say so on screen.

```mermaid
flowchart TD
    Request["Protected request"] --> Session{"Valid session?"}
    Session -->|No| SignIn["401 · Sign in"]
    Session -->|Yes| Permission{"Allowed permission and scope?"}
    Permission -->|No| Forbidden["403 · Access denied"]
    Permission -->|Yes| Process["FastAPI runs the operation"]
```

</details>

<details>
<summary><h3>How it works</h3></summary>

**From catalogue to enrolment**

```mermaid
flowchart TD
    Catalog["Public catalogue"] --> Apply["Apply without an account"]
    Apply --> Preselection["Preselection and requirements review"]
    Preselection -->|Invitation| Selection["Assessment and deliberation"]
    Selection --> Decision{"Human decision"}
    Decision -->|Admitted| Reserved["Place reserved, awaiting acceptance"]
    Reserved -->|Selection or administration records the acceptance| Enrolment["Cohort enrolment created"]
    Reserved -->|Deadline passed and recorded| Released["Offer expired, place released"]
    Enrolment -->|Documentation accredited| Formalised["Enrolment formalised"]
    Decision -->|Waitlisted| Waitlist["Waiting list"]
    Decision -->|Not admitted| Outcome["Selection outcome"]
    Waitlist -->|Seat available and reviewed again| Decision
```

**Academic follow-up**

```mermaid
flowchart TD
    Cohort["Cohort enrolment"] --> Attendance["Attendance records"]
    Cohort --> Deliveries["Submissions and teacher review"]
    Cohort --> Competencies["Competency assessment"]
    Attendance --> Progress["Progress overview"]
    Deliveries --> Progress
    Competencies --> Progress
    Progress --> Support["Support from teaching staff"]
```

**Document assistant**

```mermaid
flowchart TD
    Question["Course question"] --> Scope{"Valid session and scope?"}
    Scope -->|No| Denied["Access denied"]
    Scope -->|Yes| Search["Search authorised, current sources"]
    Search --> Found{"Enough evidence?"}
    Found -->|Yes| Write["Gemini writes only from those passages"]
    Write --> Check{"Valid citations and support?"}
    Check -->|Yes| Cited["Written answer with citations"]
    Check -->|No| Literal["Literal passage with its citation"]
    Found -->|No| NoSource["Says there is no source and who to ask"]
```

The AI-written answers need your own Gemini API key and a [local installation without Docker](api/README.md#run-it-locally), because the Docker setup does not pass the key to the API. Without it, the assistant quotes the document text and cites it.

</details>

<details>
<summary><h3>Development</h3></summary>

To explore the web UI without Docker, use Node 22 and pnpm 10. Run these commands from the cloned repository. Without `VITE_GISTAR_API_URL` the app runs in demo mode, with synthetic data in the browser and a role switcher. This mode does not exercise server permissions or persist server data.

```bash
pnpm install --frozen-lockfile
pnpm dev --port 5173
```

Open [http://localhost:5173](http://localhost:5173). For server-backed journeys, use the [Docker quick start](#run-it-locally) instead.

| Command | Purpose |
| --- | --- |
| `pnpm test` / `pnpm build` | Web tests and build |
| `pnpm gen:api` | Regenerate TypeScript types from OpenAPI |
| `pnpm e2e:local` / `pnpm e2e:api` | Chromium journeys in demo or server mode. The web app must be running; set `WEB_URL` to its address, `CHROME_BIN` to your Chrome or Chromium, and for server mode `GISTAR_DEMO_PASSWORD` |

| Path | Contents |
| --- | --- |
| `src/gistar/` | Web views, components and domain logic |
| `src/shared/api/`, `contracts/` | Client, generated types and OpenAPI contract |
| `api/app/`, `api/alembic/`, `api/tests/` | FastAPI modules, migrations and tests |
| `ml/`, `evals/` | Dropout models, evaluations and synthetic corpus |
| `e2e/`, `.github/workflows/` | Browser journeys and CI |
| `infra/`, `public/`, `docs/` | Local environment, web assets and documentation |

</details>

<details>
<summary><h3>Documentation</h3></summary>

Some documents are available in Spanish only.

| Document | Contents |
| --- | --- |
| [API guide](api/README.md) | Local setup, accounts, tests and configuration |
| [User manual](public/user-manual.html) · [Role manuals](docs/manuals/KAN-220-roles.md) | How to use the application |
| [Local setup](docs/deploy/local-installation.md) · [Local fallback](docs/deploy/KAN-212-local-fallback.md) · [Deployment](docs/deploy/README.md) | Environments and operations |
| [Architecture and contracts](docs/02-arquitectura-y-contratos.md) · [OpenAPI](contracts/openapi.json) · [ADRs](docs/adr/) | Technical design and decisions |
| [Data model](docs/data/schema-reference.md) · [States and permissions](docs/data/state-boundaries.md) | PostgreSQL 16 stores applications, decisions, enrolments and academic records. Alembic applies migrations; pgvector supports document retrieval. |
| [AI ethics and governance](docs/04-ethics-and-governance-en.md) · [Spanish guide](docs/04-etica-y-gobernanza-es.md) | Where AI is and is not used, risks and data lineage |
| [Assistant](docs/rag/assistant-ask-en.md) · [AI stack](docs/adr/0005-stack-ia-asistente-en.md) · [Documents from the web](docs/rag/assistant-documents-web-en.md) | The document assistant |
| [Assessment](docs/00-diagnostico.md) · [Gap analysis](docs/01-gap-to-be.md) · [Testing and risks](docs/03-plan-equipo-pruebas-riesgos.md) | Baseline and quality criteria |
| [Technical documentation index](docs/README.md) | Entry points for architecture, product documentation and implementation evidence |
| [Project plan](projectplan.md) · [Constitution](CONSTITUTION.md) · [Spanish constitution](CONSTITUTION.es.md) | Scope and principles |
| [Contribution](contribution.md) · [Commands](commands.md) · [AGENTS.md](AGENTS.md) · [CLAUDE.md](CLAUDE.md) | Working on the repository |
| [Seed data](src/gistar/seed.json) · [RAG corpus](evals/rag/corpus/) | Synthetic sources |

</details>

<details open>
<summary><h3>Team</h3></summary>

**Want to see the hosted demo?** Send any of us a message on LinkedIn and ask for an EduGest demo.

| Member | Role | LinkedIn | GitHub |
| --- | --- | --- | --- |
| Elizabeth | Product Owner · Data and API | [LinkedIn](https://www.linkedin.com/in/elizabeth-sena) | [@adryeli](https://github.com/adryeli) |
| Yohanna | Scrum Master and automation | [LinkedIn](https://www.linkedin.com/in/yohperez) | [@yohperez](https://github.com/yohperez) |
| Anas | Frontend development | [LinkedIn](https://www.linkedin.com/in/anas-fady-658414135/) | [@Anasfady](https://github.com/Anasfady) |
| David | Assistant and document retrieval (RAG) | [LinkedIn](https://www.linkedin.com/in/david-rojas-cruz-27761b176) | [@drojas-7u7](https://github.com/drojas-7u7) |
| Abdur | Machine learning for dropout prevention | [LinkedIn](https://www.linkedin.com/in/nahian007) | [@5nhn007](https://github.com/5nhn007) |

</details>

## License

**MIT.** Keep the copyright notice and the attribution to the EduGest team, Fundación Somos F5's AI and Big Data Bootcamp and the original repository. See [LICENSE](LICENSE).
