# Incremento F6 · Alineación con la visión del stakeholder

**Fecha:** 2026-11-30 · **Estado:** PROPUESTO, sin commit ni PR · **Alcance:** diseño + motor offline verificado. Sin endpoints, migraciones ni UI (se integran tras decisión de la PO y confirmación de la Fundación).

**EN summary:** maps the stakeholder's model (roles, calls, applications, ranking, dossier, learner conversion) onto what EduGest already stores; adds an offline, explainable and advisory ranking engine and a read-only learner-stage mapping with tests. Admission stays a human decision with quorum.

## 1. Mapeo de su modelo al nuestro

| Visión del stakeholder | En EduGest hoy | Brecha |
|---|---|---|
| Rol (alumnado, administrativo, profesorado) | `RoleAssignment` por ámbito (7 perfiles, RBAC en servidor) | Más fino que el suyo; se mantiene |
| Staff (coordinación, selección) | `StaffProfile` + invitaciones con aprobación de acceso aparte | Cubierto |
| Alumnado (ciudad, intereses, skills, formación) | `Person` + respuestas de candidatura versionadas por convocatoria (KAN-107) | «skills» e «intereses» no son campos estructurados comparables |
| Convocatoria (temporada, capacidad, skills necesarios) | `Call` (plazas, quórum, silencio) + `CallRequirement` versionado | «skills necesarios» existe como requisitos, sin pesos |
| Curso | `Program` + `Cohort` | Cubierto |
| Evento de usuario (email/llamada/presencial) | `ApplicationEvent` (canales email, telefono, presencial, videollamada) | Cubierto |
| Candidaturas / Alumnos | `Application` / `Enrollment` | Cubierto |
| **Ranking alumnado** | **No existe** | **Este incremento (motor offline)** |
| Expediente (asset_type, asset_reference) | Documentación de matrícula y corpus RAG; sin tabla única de activos por persona | Decisión de producto |
| Procesos = funciones/vistas/skills IA | Servicios + motor de automatización + prefiltro | Cubierto como servicios; «vistas» pendientes |

## 2. Conversión de alumnado (mapeo propuesto)

| Estado del stakeholder | Dato almacenado |
|---|---|
| lead / prospecto | Sin `Application` (solicitud de contacto) |
| candidato | `enviada`, `requisitos_en_revision` |
| calificado | `convocada`, `evaluacion_en_curso`, `pendiente_decision_humana` |
| admitido | `admitida` (con `Enrollment` activa y documentación pendiente) |
| matriculado | `Enrollment` con `documentation_state = accredited` |
| baja | `retirada` o `Enrollment.baja_voluntaria` |
| *(no están en su modelo)* | `lista_espera`, `no_admitida` |

Incoherencia a resolver con el stakeholder: el documento lista **«confirmado»** entre admitido y matriculado, pero el diagrama no lo dibuja y no hay dato que lo respalde. Implementación: `api/app/modules/ranking/funnel.py` (solo lectura).

## 3. Conflicto de fondo: «admitido = ranking por encima del límite»

La constitución prohíbe que la IA automatice admisiones o exclusiones, y el sistema exige decisión humana con quórum. Propuesta: el ranking **ordena y explica**; la línea de capacidad es una *propuesta* (`proposed_within_capacity`), nunca un cambio de estado.

## 4. Qué añade el incremento

- `api/app/modules/ranking/engine.py`: `RankingPolicy` explícita por convocatoria (criterios con peso, capacidad, cobertura mínima, sin valores por defecto), `rank()` determinista con desempate por fecha de registro y huella (`fingerprint`) de las reglas. Evidencia ausente suma 0 y se lista; requisito obligatorio sin cumplir o cobertura baja marcan `needs_human_review`; nadie se excluye.
- El motor offline solo admite los códigos `exercises`, `interview` y `session`. Se rechazan criterios desconocidos o alias, incluidos los atributos protegidos (KAN-107). El orden y el umbral de revisión usan los valores sin redondear.
- **EN:** The offline engine accepts only `exercises`, `interview` and `session`. Unknown criteria and aliases are rejected, including protected attributes (KAN-107). Ranking order and the review threshold use unrounded values.
- `api/app/modules/ranking/funnel.py`: traducción de estados.
- `evals/ranking/test_ranking.py`: `python -m unittest discover -s evals/ranking -v`.

## 5. Evidencia ejecutada (2026-11-30, sandbox)

| Comprobación | Resultado |
|---|---|
| `python -m unittest discover -s evals/ranking -v` | 12/12 OK |
| `python -m unittest discover -s evals/automation` | 45/45 OK (sin regresión) |
| `ruff check` (E4,E7,E9,F) sobre ficheros nuevos | OK |
| Repetido sobre el árbol actualizado (30/11, cabeza Alembic `0032`) | 12/12 y 45/45 OK; ruff OK |
| pytest/PostgreSQL, Vitest, build, E2E | **NOT_RUN** (no se tocan esos ficheros) |

## 5 bis. Revisión tras la actualización de la plataforma (2026-11-30)

- **Se mantiene:** las etapas de candidatura y los estados de matrícula no cambiaron, y sigue sin existir ranking; el mapeo y el motor siguen válidos. No tocan `models.py`, `main.py` ni migraciones, así que no hay conflicto con las revisiones `0026`–`0032`.
- **Nuevo y relevante:** módulo `email` (cola con plantillas de invitación Zoom, recordatorio y aviso académico). La entrega está desactivada por defecto y limitada a un sumidero SMTP local; los recordatorios de preselección siguen simulados.
- **Ajuste:** el mensaje externo de resultado de selección es genérico (decisión PO 22/11, KAN-175). El desglose del ranking es **solo interno** y nunca debe llegar al aspirante.
- Módulos nuevos de administración, tablero y cuenta demo no afectan a este incremento.

## 6. Decisiones pendientes (PO / Fundación)

1. Criterios y pesos por convocatoria, y quién los aprueba (hoy el orden de lista de espera es FIFO provisional, sin confirmar).
2. Origen del criterio de ejercicios/LeetCode (registro manual o importación).
3. ¿Existe el estado «confirmado»? ¿Se añaden lista de espera y no admitido a su modelo?
4. Mantener el desglose del ranking fuera de cualquier comunicación externa.
5. Persistencia (tabla `ranking_run` con huella de reglas), endpoint y vista: posterior al freeze del 04/12 salvo decisión de la PO.

## 7. Fuera de alcance

HubSpot en vivo, importador de hojas de cálculo, integración LeetCode, decisiones automáticas, datos reales.
