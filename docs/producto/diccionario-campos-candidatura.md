# Diccionario de campos de candidatura / Application field dictionary

**Jira:** KAN-92 (inventario y fuentes) · KAN-93 (formulario real, alcance y obligatorios) · Historia KAN-43 (PF2-WEB-05)
**Autor:** Anas · **Revisión:** Elizabeth (PO) · **Estado:** borrador revisado tras la revisión y las decisiones de la PO del 17–18/11/2026

> **Importante: esto es una foto de formularios concretos, no "el formulario de Somos F5".** Cada formación tiene su propio formulario y las opciones cambian entre convocatorias. Cada tabla dice de qué formulario sale, con su URL y su fecha.
>
> **EN summary:** Snapshot of specific Somos F5 application forms (each training has its own form, and options change between calls), compared with what EduGest collects today, with a proposed scope per field. Forms A and B were captured from the live pages; Form C is described by the team and still needs verification. Scope is a proposal: the PO decides. EduGest only uses synthetic data.

## 1. Fuentes

| Fuente | Qué aporta | Fecha |
|---|---|---|
| **Formulario A** (en vivo): `https://landings.somosf5.org/proyecto-ai4inclusion-bootcamp` · formulario HubSpot, portal `143924699`, ID `4ed218bc-9bde-4fe0-8dba-855fd733ef27` | Tabla de la sección 3 (campos, tipos, obligatorios y textos exactos de las opciones) | Capturado el 17/11/2026, solo lectura, sin enviar nada. El 18/11/2026 la página ya dice "Las inscripciones están cerradas" y el formulario no aparece: no se puede volver a comprobar |
| **Formulario B** (en vivo): `https://landings.somosf5.org/proyecto-ai4inclusion-curso15h` · HubSpot, portal `143924699`, ID `21138ecd-50bd-42df-ade7-8807cd6fff57` | Sección 4 (curso de IA de 15 h). Enlace que indicó Elizabeth en KAN-93 | Capturado el 18/11/2026, solo lectura, sin enviar nada |
| **Formulario C** (descrito por el equipo) | Sección 5 | Descrito en la revisión del 18/11/2026. **URL pendiente; no verificado en vivo** |
| Decisiones de la PO (Elizabeth) en [KAN-93](https://anasfady87-1789923749606.atlassian.net/browse/KAN-93) | Sección 8 | 17/11/2026 |
| Correo de Melissa "Aclaraciones AS IS" ([Drive](https://drive.google.com/file/d/1NEjbsqzwke5JGAhySVmFzadMq-KXrGUx/view)) | Confirma que el formulario de la landing es la primera etapa de inscripción | 06/11/2026 |
| AS-IS preselección v1.0 ([Drive](https://drive.google.com/file/d/1JoY3DKfuNPJf4-JC7eJugVejIusrET5K/view)) | Las respuestas acaban en Google Sheets / HubSpot y se revisan caso a caso, sin exclusión automática | 08/11/2026 |
| `contracts/openapi.json` → `ApplicationCreate` | Lo que nuestra API acepta hoy | rama `dev`, 17/11/2026 |

## 2. Cómo era el Formulario A

- Formulario **HubSpot** incrustado en la landing (`forms-eu1.hsforms.com`), con reCAPTCHA invisible.
- **Una sola etapa** (una página), sin pasos.
- Aviso visible: *esta edición está abierta a personas que residen en la provincia de Madrid*.
- Requisitos publicados en la landing (18/11/2026): ser mayor de edad, residir en la Comunidad de Madrid, tener permiso de trabajo en España, estar en situación de desempleo y tener conocimientos previos en programación.
- Botón de envío: **Enviar**.

## 3. Campos del Formulario A (capturado el 17/11/2026)

Leyenda de alcance (propuesta): **MVP** = lo construimos ahora · **PO** = decide Elizabeth antes de construir · **Fuera** = no entra en la demo.

| # | Campo visible (texto real) | Tipo | ¿Obligatorio? | Opciones | ¿Lo tenemos hoy en EduGest? | Alcance propuesto | Nota |
|---|---|---|---|---|---|---|---|
| 1 | Nombre | Texto | Sí | — | Sí, como `nombre` (nombre completo) | MVP | Separar en nombre y apellidos en el contrato de API antes de ampliar el formulario (decisión PO, 17/11) |
| 2 | Apellidos | Texto | Sí | — | No (va dentro de `nombre`) | MVP | |
| 3 | Correo | Email | Sí | — | Sí, `email` | MVP | En la demo, solo dominios reservados (`@example.test`) |
| 4 | Número de teléfono | Teléfono con prefijo de país | Sí | Selector de país | No | MVP | Para recordatorios y llamadas de captación (AS-IS). Solo números ficticios |
| 5 | Año de nacimiento | Desplegable con búsqueda | Sí | Lista de años | No | MVP | Solo el año, no la fecha completa (minimización) |
| 6 | ¿En qué país naciste? | Desplegable con búsqueda | Sí | Lista de países | No | MVP (decisión PO) | Dato con riesgo de discriminación. Se recoge porque lo necesita la entidad (decisión PO, 17/11). Nunca se usa para excluir |
| 7 | Nacionalidad | Desplegable con búsqueda | Sí | Lista de países | No | MVP (decisión PO) | Dato con riesgo de discriminación. Mismo caso que el 6 |
| 8 | ¿Con qué género te identificas? | Desplegable con búsqueda | Sí | No capturadas en el A (el formulario ya está cerrado). En el Formulario B: Mujer · Hombre · Otro (No binario) · Prefiero no identificarme | No | MVP (decisión PO) | Se recoge (decisión PO, 17/11). Usar solo para estadísticas agregadas de sesgo (Matriz de Evaluación Ética), nunca para decidir |
| 9 | ¿En qué provincia de España o distrito de Portugal resides? | Desplegable con búsqueda (un solo campo) | Sí | Provincias y distritos | No | MVP | Requisito de residencia. Se revisa, nunca excluye solo |
| 10 | Detalla brevemente tu experiencia previa o conocimientos en programación | Texto largo | Sí | — | Parcial: tenemos `motivacion`, que es otra pregunta | MVP | Campo propio |
| 11 | ¿En qué situación te encuentras actualmente? Marca todas las casillas correspondientes | Casillas (varias) | Sí | Cabeza de familia monoparental · Desempleada/o (inferior a 3 meses) · Desempleada/o de larga duración · Discapacidad · En riesgo de exclusión social · Inmigrante · Joven sin titulación y sin empleo · Mujer en situación de vulnerabilidad · No me identifico con ninguna de las opciones anteriores · Refugiada/o · Joven de menos de 30 años · Persona con acceso limitado a recursos, servicios o oportunidades vitales | No | MVP (con cuidado) | Incluye datos de categoría especial (discapacidad). Revisión humana, nunca exclusión automática. Las opciones cambian entre formularios (ver B y C) |
| 12 | ¿Cómo nos has conocido? | Casillas (varias) | Sí | Amig@s o conocid@s · Entidad, fundación o programa social · Redes sociales (Instagram, LinkedIn, YouTube, TikTok) · Fundación Tomillo · Fundación Federico Ozanam · Stellantis · Otros | No | MVP | Métricas de captación por canal. Las opciones cambian entre formularios (ver B y C) |
| 13 | Acepto recibir otras comunicaciones de Somos F5. | Casilla | No | — | No | Fuera | La demo no envía comunicaciones reales |
| 14 | Acepto que Somos F5 almacene y trate mis datos personales. | Casilla | Sí | — | **No** | MVP | `acepta_datos_sinteticos` es un aviso de demo, no un consentimiento de tratamiento de datos. Hace falta un consentimiento propio |

## 4. Formulario B: curso de IA de 15 h (capturado el 18/11/2026)

Una sola etapa, botón **Enviar**.

**Requisitos publicados en la landing (18/11/2026):** tener **más de 16 años**, residir en España (provincias de Madrid, Zaragoza o Pontevedra) o en Portugal (distritos de Lisboa o Viseo), estar en desempleo, tener motivación para aprender y competencias digitales básicas. No se requieren conocimientos previos en IA.

Mismos campos que el Formulario A salvo estas diferencias:

| Campo | Formulario B | Alcance propuesto | Nota |
|---|---|---|---|
| **Elige tu Curso de IA para la empleabilidad de 15h** (nuevo, obligatorio) | Desplegable: Curso IA (15h) 23–27 nov 2026, Zaragoza (reservado Fund. Ozanam) · Curso IA (15h) 11–15 ene 2027, Zaragoza (reservado Fund. Ozanam) · Quiero organizar un curso para beneficiarios/as de mi entidad · Avísame de próximas fechas | MVP | En EduGest es nuestra **Convocatoria** (`call_id`) |
| Año de nacimiento (#5) | Desplegable de 1953 a 2020 | MVP | El requisito de este curso es **más de 16 años** (no mayoría de edad). La lista llega a 2020, así que permite años que no cumplen el requisito. Solo con el año no se puede saber la edad exacta: la comprobación debe ser revisión humana, no exclusión automática |
| País de nacimiento / Nacionalidad (#6/#7) | Lista de países + "No encuentro mi país…" | MVP | |
| Género (#8) | Mujer · Hombre · Otro (No binario) · Prefiero no identificarme | MVP | |
| Residencia (#9) | España - provincia de Madrid · España - provincia de Zaragoza · España - provincia de Pontevedra · Portugal - distrito de Lisboa · Portugal - distrito de Viseu · Ninguno de los anteriores (otro) | MVP | Lista corta según el proyecto, no todas las provincias |
| **¿Tienes acceso a un ordenador e internet?** (nuevo, obligatorio) | Sí tengo un ordenador propio · No tengo ordenador propio, pero puedo conectarme desde un ordenador prestado · No tengo acceso a ningún ordenador | MVP | Ayuda: "Es imprescindible para seguir el curso. En caso de no tener acceso a ningún ordenador, nos pondremos en contacto contigo". No excluye |
| Experiencia en programación (#10) | No existe en este formulario | — | Depende del formulario: confirma la necesidad de campos configurables |
| Situación actual (#11) | Mismas 12 opciones que el A | MVP (con cuidado) | |
| Cómo nos has conocido (#12) | Añade Factoría F5 · Peñascal S Coop · Arrabal-AID; mantiene Stellantis | MVP | |

## 5. Formulario C (descrito por el equipo, sin verificar)

Solo se listan los campos que cambian respecto al Formulario A. **Pendiente:** URL y fecha del Formulario C para poder comprobarlo. Ni el A ni el B coinciden con esta descripción.

| Campo | Formulario C (según el equipo) | Alcance propuesto | Nota |
|---|---|---|---|
| Género (#8) | Desplegable obligatorio: Mujer · Hombre · Otro (con un texto entre paréntesis, por confirmar) · No binario · Prefiero no identificarme | PO | |
| Residencia (#9) | Dos campos: **Municipio** (texto libre) y **Comunidad autónoma** (desplegable). Sin opción de distrito de Portugal (por confirmar) | MVP | |
| Experiencia en programación (#10) | No aparece en la versión descrita (por confirmar) | — | |
| Situación actual (#11) | 8 opciones: Migrante o refugiada · Familia monoparental · Víctima de violencia de género y/o trata · En situación de desempleo · Mujer con discapacidad · Acceso limitado a recursos, servicios y oportunidades esenciales · Afronto otros desafíos sociales · No me encuentro en ninguna de las situaciones anteriores | MVP (con cuidado) | Sin "Joven de menos de 30 años". Incluye categorías especiales (salud, violencia de género) |
| Cómo nos has conocido (#12) | Obligatorio. Añade Factoría F5, Peñascal, SSCUB y Arrabal EAID; no aparece Stellantis | MVP | |
| **Certificado de discapacidad** (nuevo) | Una sola respuesta: certificado ≥33 % · certificado <33 % · certificado de incapacidad · discapacidad/incapacidad en trámite. ¿Obligatorio? Por confirmar | PO | **Dato de salud: categoría especial (RGPD art. 9)** |
| **Entidad que te deriva** (nuevo) | Texto libre obligatorio con el nombre de la entidad social | MVP | |

## 6. Campos que tenemos en EduGest y los formularios no

| Campo EduGest | Motivo para mantenerlo |
|---|---|
| Convocatoria (`call_id`) | Una persona puede aplicar a varias convocatorias; sus fichas solo se unen tras una revisión del equipo (KAN-274) |
| Disponibilidad (Mañana / Tarde / Flexible) | Se mantiene, pero **opcional** en la inscripción inicial (decisión PO, 17/11) |

### 6.1 Configuración por convocatoria y registro de contacto (KAN-153) / Per-call configuration and contact log

No son campos del formulario de inscripción: los configura administración o los registra el equipo durante la preselección. / Not inscription form fields: set by administration or recorded by staff during pre-selection.

| Columna EduGest / EduGest column | Tabla / Table | Valor / Value | Motivo / Purpose |
|---|---|---|---|
| `silence_days` | `call` | Entero 1–365, por defecto 30 / integer 1–365, default 30 | Días sin respuesta tras el último intento para la alerta de acción / days without answer after the last attempt before proposing a human silence review |
| `silence_max_contacts` | `call` | Entero 1–20, por defecto 4 / integer 1–20, default 4 | Intentos sin respuesta para la alerta de acción / unanswered attempts for the action alert |
| `silence_warning_contacts` | `call` | Entero entre 1 y `silence_max_contacts`, por defecto 2 / integer 1..`silence_max_contacts`, default 2 | Intentos sin respuesta para la alerta leve, sin esperar días (decisión PO 19/11/2026) / unanswered attempts for the light alert, no waiting days |
| `selection_quorum` | `call` | Entero entre 1 y 5, por defecto 2 / integer 1..5, default 2 | Personas distintas que deben coincidir en la decisión de selección (Melissa ronda 3 Q11, decisión PO 23/11/2026) / different people who must agree on the selection decision |
| `publication_state` | `call` | `draft` / `published`, por defecto `draft` / default `draft` | Visibilidad editorial de la oferta, independiente de `estado`; migración `0018` conserva como publicadas las ofertas que ya exponía `/calls` / editorial offer visibility independent of admission state; migration `0018` preserves previously public offers |
| `publication_version` | `call` | Entero >= 1, por defecto 1 / integer >= 1, default 1 | Control de cambios editoriales concurrentes; no es versión del formulario ni dato del aspirante / concurrent editorial update control, not a form version or applicant field |
| `seat_reuse_months` | `call` | Entero entre 0 y 24, por defecto 3 / integer 0..24, default 3 | Meses desde el inicio de la cohorte de destino para ocupar una plaza liberada (KAN-164, decisión PO 26/11/2026, sin confirmar por la fundación) / months from the destination cohort start to fill a released place; not yet confirmed by the foundation |
| `acceptance_days` | `call` | Entero entre 1 y 90, por defecto 7 / integer 1..90, default 7 | Días para aceptar una plaza admitida; cada oferta guarda su fecha límite (KAN-49, decisión PO 01/12/2026, valor inicial pendiente de cerrar) / days to accept an admitted place; each offer keeps its own deadline (initial value, policy still open) |
| `released_places_open` | `call` | Entero >= 0, por defecto 0 / integer >= 0, default 0 | Plazas liberadas por renuncia o baja y todavía vacantes (KAN-164); sin datos personales / places freed by a departure and still vacant; no personal data |
| `plazas_before`, `plazas_after`, `reason`, `actor_user_id`, `occurred_at` | `call_places_change` | Enteros, texto de 1–500 caracteres, cuenta de personal y fecha / integers, 1–500 characters, staff account and timestamp | Historial de cambios del número de plazas (KAN-164, decisión PO 27/11/2026). El motivo no se copia a la auditoría. Sin datos personales / history of changes of places; the reason is not copied to the audit log. No personal data |
| `resultado` | `application_event` | `respondida` · `sin_respuesta` · vacío; solo en eventos `contacto` / only on `contacto` events | Un intento sin resultado registrado nunca cuenta como silencio / an attempt without a recorded result never counts as silence |
| `next_action` | `application_event` | Texto de 1–200 caracteres o vacío; solo en eventos `contacto` / 1–200 characters or empty; only on `contacto` events | Próxima acción operativa (KAN-272, decisión PO 26/11/2026); opcional, y exige responsable y plazo. Sin datos sensibles / operational next action; optional, requires owner and due date. No sensitive data |
| `next_action_owner_id` | `application_event` | Cuenta de personal / staff account | Responsable con permiso CRM en la convocatoria al registrarla / owner holding CRM permission on the call when recorded |
| `next_action_due_on` | `application_event` | Fecha, no anterior a hoy al registrarla (Europe/Madrid) / date, not before today when recorded | Plazo; no dispara ningún envío / deadline; nothing is sent |
| `origin_channel` | `application` | `formulario` · `correo` · `telefono` · `derivacion` · `registro_manual` · `redes` | Canal de origen (KAN-275, lista de KAN-45). `formulario` es solo la inscripción pública; las candidaturas anteriores quedan como `formulario` / origin channel; `formulario` is only the public form, and earlier applications are marked `formulario` |
| `created_by` | `application` | Cuenta o vacío / account or empty | Quién envió o registró la candidatura; obligatorio si el canal no es `formulario`. En el alta manual, es quien confirma que los datos son sintéticos; no es consentimiento de la persona / who sent or registered it; required unless the channel is `formulario`. On manual intake, this account confirms the data is synthetic; it is not the person's consent |
| `decision` | `identity_review` | `misma_persona` · `persona_distinta` · vacío mientras está pendiente / empty while pending | Decisión humana sobre un posible duplicado por correo (KAN-274, decisión PO 26/11/2026); se registra una sola vez / human decision on a possible duplicate by email, recorded once |
| `reason`, `decided_by`, `decided_at` | `identity_review` | Texto de 1–500 caracteres, cuenta de personal y fecha / 1–500 characters, staff account and timestamp | Motivo, autor y fecha. El motivo no se copia al historial CRM ni a la auditoría. Sin datos sensibles / reason, author and date; the reason is not copied to the CRM history or the audit log. No sensitive data |
| `original_person_id`, `candidate_person_ids`, `linked_person_id` | `identity_review` | Referencias a `person` / references to `person` | Ficha creada en la inscripción, fichas que coincidían en ese momento y, si es la misma persona, ficha a la que se une / record created at intake, records that matched then and, if the same person, the record it is linked to |
| `kind`, `reason`, `actor_user_id`, `occurred_at` | `admission_withdrawal` | `renuncia` · `baja`; texto de 1–500 caracteres, cuenta de personal y fecha / 1–500 characters, staff account and timestamp | Renuncia o baja de una persona admitida (KAN-164). El motivo no se copia al historial CRM ni a la auditoría. Sin datos de salud ni situación personal / resignation or withdrawal of an admitted person; the reason is not copied to the CRM history or the audit log. No health or personal-situation data |

El silencio solo genera una alerta; la decisión la toma una persona y queda en `preselection_decision` (append-only). La prueba `api/tests/test_data_dictionary_drift.py` vigila las columnas de `call`. / Silence only raises an alert; a person decides and the decision is stored in `preselection_decision` (append-only). `api/tests/test_data_dictionary_drift.py` guards the `call` columns.

### 6.2 Formulario ampliado en EduGest (KAN-42, 30/11/2026) / Extended form in EduGest

| Campo | Dónde se guarda | Obligatorio en la web | Grupo (KAN-107) |
|---|---|---|---|
| Teléfono (E.164) | `application_profile.telefono` | Sí | G1 |
| Año de nacimiento | `application_profile.anio_nacimiento` | Sí | G2 |
| Provincia | `application_profile.provincia` | Sí | G4 |
| Horas semanales de dedicación | `application_profile.horas_semanales` | Sí | G5 |
| Experiencia en programación | `application_profile.experiencia_programacion` | No | G5 |
| Acceso a ordenador | `application_profile.acceso_ordenador` | No | G5 |
| Nacionalidad, país de nacimiento | `application_profile.nacionalidad`, `pais_nacimiento` (ISO 3166-1) | Sí | G3 |
| Género | `application_profile.genero` (con «Prefiero no identificarme») | Sí | G3 |
| Situación actual | `application_profile.situacion` («ninguna» va sola) | Sí, al menos una | G6 |
| Aceptación de términos | `application_profile.terminos_aceptados_at` | Sí | — |
| Prueba de nivel del curso | `application_knowledge_check` (respuestas, aciertos, nivel) | Sí, si el curso tiene prueba | G5, orientativo |

En la API `perfil` y `prueba_nivel` son opcionales mientras se migran los formularios por convocatoria; la web pública siempre los envía. / In the API both blocks are optional until per-call forms exist; the public web form always sends them.

## 7. Observaciones de accesibilidad (Formularios A y B)

Para no repetirlas en el nuestro:
- Los desplegables con búsqueda añaden campos "Buscar" sin etiqueta propia; un lector de pantalla los lee como "Buscar" sin contexto.
- En los grupos de casillas, cada casilla aparece marcada como obligatoria, cuando la regla real es "marca al menos una".
- Los obligatorios se indican solo con `*`, sin texto que lo explique.

## 8. Decisiones de la PO (Elizabeth, 17/11/2026, en KAN-93)

| Pregunta | Decisión |
|---|---|
| ¿Recoger nacionalidad, país de nacimiento y género? | **Sí**, como en el formulario de Somos F5 (la entidad necesita esos datos) |
| ¿La lista de "situación actual" es fija? | **Diseñar las opciones configurables por convocatoria**, pero implementar al principio una configuración sencilla |
| ¿Cuándo pedir la disponibilidad? | **Mantener el campo, pero no obligatorio** en la inscripción inicial |
| ¿Separar nombre y apellidos? | **Sí, ahora en el contrato de API**, antes de ampliar el formulario |

**Sigue abierto:**
- URL del Formulario C y confirmación de sus puntos "por confirmar".
- Conjunto mínimo común de campos para todos los formularios (KAN-42), ya que cada formación tiene el suyo: A y B ya difieren en curso, ordenador y experiencia en programación.
- **La edad mínima depende de la convocatoria:** mayoría de edad en el bootcamp (A), más de 16 años en el curso de 15 h (B). Debe ser un requisito configurable por convocatoria (KAN-42/KAN-107), no una regla fija. Con solo el año de nacimiento la edad es aproximada: marcar para revisión humana, sin excluir automáticamente.

## 9. Siguiente paso

Cuando la PO cierre el alcance: Elizabeth separa nombre y apellidos en `ApplicationCreate` y el contrato, y define la configuración por convocatoria (KAN-107); Anas adapta el formulario (KAN-42 / KAN-125) con `pnpm gen:api`.
