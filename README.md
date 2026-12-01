<p align="center">
  <img src="public/favicon.svg" alt="Logo de EduGest" width="88" height="88">
</p>

# EduGest · Plataforma de Gestión Educativa

**ES** — EduGest centraliza el recorrido del alumnado, desde el catálogo de cursos y la inscripción hasta la preselección, la admisión, la matrícula y el seguimiento académico. El equipo docente puede consultar asistencia, entregas y competencias. Un asistente documental ofrece respuestas con citas, y el trabajo de aprendizaje automático explora señales de riesgo de abandono para orientar el acompañamiento.

EduGest es un **proyecto pedagógico** del Bootcamp de IA y Big Data de 1.250 horas de la Fundación Somos F5 (2026). Usa exclusivamente datos sintéticos. Las decisiones de admisión, exclusión y baja corresponden a personas autorizadas.

**EN** — EduGest is an education management platform covering the learner journey from the course catalogue and applications to preselection, admission, enrolment and academic follow-up. Teachers can consult attendance, submissions and competencies. A document assistant provides cited answers, and the machine learning work explores dropout risk indicators to inform learner support.

EduGest is an **educational project** from Fundación Somos F5’s 1,250-hour AI and Big Data Bootcamp (2026). It uses synthetic data only. Authorised people make admission, exclusion and withdrawal decisions.

| Área / Area | Tecnologías / Technologies |
| --- | --- |
| Web | ![React](https://img.shields.io/badge/React-19-087ea4?style=flat-square) ![Vite](https://img.shields.io/badge/Vite-8-646cff?style=flat-square) ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-007b89?style=flat-square) |
| API | ![Python](https://img.shields.io/badge/Python-3.12-3776ab?style=flat-square) ![FastAPI](https://img.shields.io/badge/FastAPI-00796b?style=flat-square) ![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2-a32128?style=flat-square) ![OpenAPI](https://img.shields.io/badge/OpenAPI-397500?style=flat-square) |
| Datos / Data | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1?style=flat-square) ![pgvector](https://img.shields.io/badge/pgvector-4169e1?style=flat-square) ![Alembic](https://img.shields.io/badge/Alembic-5f6368?style=flat-square) |
| Pruebas e infraestructura / Testing and infrastructure | ![Vitest](https://img.shields.io/badge/Vitest-557400?style=flat-square) ![pytest](https://img.shields.io/badge/pytest-146d91?style=flat-square) ![Chromium](https://img.shields.io/badge/Chromium-3169bf?style=flat-square) ![Docker Compose](https://img.shields.io/badge/Docker_Compose-1768ba?style=flat-square) ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2457a6?style=flat-square) |

## Cómo empezar / Getting started

### Demo local / Local demo

**ES** — Con Git, Node 22 y pnpm 10, clona el repositorio y levanta la web en modo demo. Sin `VITE_GISTAR_API_URL`, la demo usa datos sintéticos en el navegador y permite explorar los perfiles con «Ver como».

**EN** — With Git, Node 22 and pnpm 10, clone the repository and start the demo. Without `VITE_GISTAR_API_URL`, the demo uses synthetic data in the browser and lets you explore roles with “View as”.

```bash
git clone --branch dev https://github.com/EduGest-Platform/edugest-platform.git
cd edugest-platform
pnpm install --frozen-lockfile
pnpm dev --port 5173
```

Abre / Open [http://localhost:5173](http://localhost:5173).

### Web, API y PostgreSQL / Web, API and PostgreSQL

**ES** — Instala Docker con Compose. En un entorno nuevo, copia `infra/.env.example` a `infra/.env` y configura valores locales para `GISTAR_DB_PASSWORD` y `GISTAR_DEMO_PASSWORD`. El contenedor de la API aplica las migraciones y carga la semilla sintética al arrancar.

**EN** — Install Docker with Compose. For a new environment, copy `infra/.env.example` to `infra/.env` and set local values for `GISTAR_DB_PASSWORD` and `GISTAR_DEMO_PASSWORD`. The API container applies migrations and loads the synthetic seed at startup.

```bash
docker compose --env-file infra/.env -f infra/compose.yaml up -d --build --wait db api web
```

- Web / Web app · [http://localhost:8443](http://localhost:8443)
- API interactiva / Interactive API docs · [http://localhost:8000/docs](http://localhost:8000/docs)
- Instalación paso a paso en PowerShell y POSIX, cuentas sintéticas y pruebas / Step-by-step PowerShell and POSIX setup, synthetic accounts and testing · [Guía de instalación / Installation guide](docs/deploy/local-installation.md)

### Comandos habituales / Common commands

| Comando / Command | Uso / Purpose |
| --- | --- |
| `pnpm test` / `pnpm build` | Pruebas web y compilación / Web tests and build |
| `pnpm gen:api` | Regenerar los tipos TypeScript desde OpenAPI / Regenerate TypeScript types from OpenAPI |
| `pnpm e2e:local` / `pnpm e2e:api` | Recorridos Chromium en modo demo o servidor / Chromium journeys in demo or server mode |

Los E2E necesitan la web en ejecución. Consulta las URLs y los datos de prueba en la guía F1. / E2E tests need a running web app. See the F1 guide for URLs and test data. [Guía F1 / F1 guide](docs/incrementos/F1-cimientos.md)

## Arquitectura / Architecture

```mermaid
flowchart LR
    Web["Web · React + Vite"] -->|HTTP / JSON| API["API · FastAPI"]
    API -->|SQLAlchemy| DB[("PostgreSQL + pgvector")]
    Alembic["Alembic"] -->|migraciones / migrations| DB
    Contract["OpenAPI"] -->|tipos generados / generated types| Web
```

**ES** — La web consume FastAPI mediante un cliente tipado a partir de OpenAPI. En modo servidor, FastAPI comprueba los permisos por rol y ámbito. Las vistas que siguen en modo demo lo indican en pantalla.

**EN** — The web app calls FastAPI through an OpenAPI-typed client. In server mode, FastAPI checks role and scope permissions. Views that still use demo data are labelled in the interface.

[Arquitectura y contratos / Architecture and contracts](docs/02-arquitectura-y-contratos.md) · [Contrato OpenAPI / OpenAPI contract](contracts/openapi.json)

## Cómo funciona EduGest / How EduGest works

### Del catálogo a la matrícula / From catalogue to enrolment

```mermaid
flowchart TD
    Catalog["Catálogo público<br/>Public catalogue"] --> Apply["Inscripción sin cuenta<br/>Apply without an account"]
    Apply --> Preselection["Preselección y revisión de requisitos<br/>Preselection and requirements review"]
    Preselection -->|Invitación / Invitation| Selection["Evaluación y deliberación<br/>Assessment and deliberation"]
    Selection --> Decision{"Decisión humana<br/>Human decision"}
    Decision -->|Admitida / Admitted| Enrolment["Matrícula en una cohorte<br/>Cohort enrolment"]
    Decision -->|En espera / Waitlisted| Waitlist["Lista de espera<br/>Waiting list"]
    Decision -->|No admitida / Not admitted| Outcome["Resultado de selección<br/>Selection outcome"]
    Waitlist -->|Plaza disponible y nueva revisión / Seat available and reviewed again| Decision
```

### Seguimiento académico / Academic follow-up

```mermaid
flowchart TD
    Cohort["Matrícula en una cohorte<br/>Cohort enrolment"] --> Attendance["Registro de asistencia<br/>Attendance records"]
    Cohort --> Deliveries["Entregas y revisión docente<br/>Submissions and teacher review"]
    Cohort --> Competencies["Evaluación de competencias<br/>Competency assessment"]
    Attendance --> Progress["Consulta del progreso<br/>Progress overview"]
    Deliveries --> Progress
    Competencies --> Progress
    Progress --> Support["Acompañamiento por el equipo docente<br/>Support from teaching staff"]
```

### Consulta al asistente documental / Asking the document assistant

```mermaid
flowchart TD
    Question["Pregunta sobre el curso<br/>Course question"] --> Scope{"¿Sesión y ámbito autorizados?<br/>Valid session and scope?"}
    Scope -->|No| Denied["Acceso denegado<br/>Access denied"]
    Scope -->|Sí / Yes| Search["Consulta de fuentes autorizadas y vigentes<br/>Search authorised, current sources"]
    Search --> Found{"¿Hay evidencia suficiente?<br/>Enough evidence?"}
    Found -->|Sí / Yes| Write["Gemini redacta solo con esos fragmentos<br/>Gemini writes only from those passages"]
    Write --> Check{"¿Citas válidas y respaldo?<br/>Valid citations and support?"}
    Check -->|Sí / Yes| Cited["Respuesta redactada con citas<br/>Written answer with citations"]
    Check -->|No| Literal["Fragmento literal con su cita<br/>Literal passage with its citation"]
    Found -->|No| NoSource["Indica que no consta y a quién preguntar<br/>Reports no source and who to ask"]
```

[Cómo funciona el asistente / How the assistant works](docs/rag/assistant-ask-es.md) · [Tecnologías y orquestación / Technology and orchestration](docs/adr/0005-stack-ia-asistente-es.md) · [Documentos desde la web / Documents from the web](docs/rag/assistant-documents-web-es.md)

### Acceso a los datos en modo servidor / Data access in server mode

```mermaid
flowchart TD
    Request["Solicitud desde la web<br/>Request from the web app"] --> Session{"¿Sesión válida?<br/>Valid session?"}
    Session -->|No| SignIn["401 · Iniciar sesión<br/>Sign in"]
    Session -->|Sí / Yes| Permission{"¿Permiso y ámbito correctos?<br/>Allowed permission and scope?"}
    Permission -->|No| Forbidden["403 · Acceso denegado<br/>Access denied"]
    Permission -->|Sí / Yes| Process["FastAPI ejecuta la operación autorizada<br/>FastAPI runs the authorised operation"]
```

[Manuales por rol / Role manuals](docs/manuals/KAN-220-roles.md) · [Estados y permisos / States and permissions](docs/data/state-boundaries.md)

## Carpetas / Repository layout

| Ruta / Path | Contenido / Contents |
| --- | --- |
| `src/gistar/` | Pantallas, componentes y dominio web / Web views, components and domain |
| `src/shared/api/` y / and `contracts/` | Cliente, tipos generados y contrato OpenAPI / Client, generated types and OpenAPI contract |
| `api/app/`, `api/alembic/`, `api/tests/` | Módulos FastAPI, migraciones y pruebas / FastAPI modules, migrations and tests |
| `ml/` y / and `evals/` | Modelos de abandono, evaluaciones y corpus sintético / Dropout models, evaluations and synthetic corpus |
| `e2e/` y / and `.github/workflows/` | Recorridos de navegador y CI / Browser journeys and CI |
| `infra/`, `public/` y / and `docs/` | Entorno local, recursos web y documentación / Local environment, web assets and documentation |

## Base de datos / Database

**ES** — PostgreSQL 16 almacena personas, convocatorias, candidaturas, decisiones, matrículas y registros académicos. SQLAlchemy define los modelos, Alembic aplica las migraciones y pgvector permite almacenar vectores para la búsqueda documental. La semilla del entorno local parte de `src/gistar/seed.json`.

**EN** — PostgreSQL 16 stores people, calls for applications, applications, decisions, enrolments and academic records. SQLAlchemy defines the models, Alembic applies migrations, and pgvector can store vectors for document retrieval. The local environment is seeded from `src/gistar/seed.json`.

[Diagrama entidad-relación y diccionario / Entity relationship diagram and data dictionary](docs/data/schema-reference.md) · [Estados, transiciones y permisos / States, transitions and permissions](docs/data/state-boundaries.md) · [Guía de la API / API guide](api/README.md)

## Fuentes / Project references

| Fuente / Reference | Contenido / Contents |
| --- | --- |
| [Manual de usuario](public/user-manual.html) · [Recorrido de usuario / User journey](public/user-journey.html) | Guías visuales de la aplicación / Visual application guides |
| [Manuales operativos por rol / Role manuals](docs/manuals/KAN-220-roles.md) | Tareas y permisos por perfil / Tasks and permissions by role |
| [Instalación local / Local setup](docs/deploy/local-installation.md) · [Respaldo local / Local fallback](docs/deploy/KAN-212-local-fallback.md) · [Despliegue / Deployment](docs/deploy/README.md) | Preparación del entorno, recuperación local y plan de despliegue / Environment setup, local recovery and deployment plan |
| [Diagnóstico / Assessment](docs/00-diagnostico.md) · [Análisis GAP / Gap analysis](docs/01-gap-to-be.md) · [Pruebas y riesgos / Testing and risks](docs/03-plan-equipo-pruebas-riesgos.md) | Estado inicial, brechas y criterios de calidad / Baseline, gaps and quality criteria |
| [Ética y gobernanza de la IA](docs/04-etica-y-gobernanza-es.md) · [AI ethics and governance](docs/04-ethics-and-governance-en.md) | Dónde se usa IA y dónde no, riesgos y linaje del dato / Where AI is and is not used, risks and data lineage |
| [Documentación técnica / Technical documentation](docs/README.md) · [ADR](docs/adr/) | Diagnóstico, decisiones de arquitectura e incrementos / Assessment, architecture decisions and increments |
| [Plan del proyecto / Project plan](projectplan.md) | Alcance, requisitos y planificación / Scope, requirements and planning |
| [Constitución / Constitution](CONSTITUTION.md) · [ES](CONSTITUTION.es.md) | Principios del proyecto / Project principles |
| [Contribución / Contribution](contribution.md) · [Comandos / Commands](commands.md) | Flujo de colaboración y comandos del repositorio / Collaboration workflow and repository commands |
| [AGENTS.md](AGENTS.md) · [CLAUDE.md](CLAUDE.md) | Instrucciones para agentes / Agent instructions |
| [Datos semilla / Seed data](src/gistar/seed.json) · [Corpus RAG / RAG corpus](evals/rag/corpus/) | Fuentes sintéticas de la demo y del asistente / Synthetic sources for the demo and assistant |

## Integrantes / Team

| Integrante / Team member | Rol / Role |
| --- | --- |
| Elizabeth | Product Owner y desarrollo de backend / Product Owner and backend development |
| Yohanna | Scrum Master y automatización / Scrum Master and automation |
| Anas | Desarrollo frontend / Frontend development |
| David | Asistente y recuperación documental (RAG) / Assistant and document retrieval (RAG) |
| Abdur | Aprendizaje automático para prevención del abandono / Machine learning for dropout prevention |

## Licencia / License

**MIT**. Conserva el aviso de copyright y la atribución al equipo EduGest, al Bootcamp de IA y Big Data de la Fundación Somos F5 y al repositorio original. / Keep the copyright notice and attribution to the EduGest team, Fundación Somos F5’s AI and Big Data Bootcamp and the original repository. [LICENSE](LICENSE)
