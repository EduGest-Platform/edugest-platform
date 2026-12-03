# KAN-122: programación de propuestas de automatización / Scheduled automation proposals

**Estado / Status:** propuesta para revisión de David y Producto. No sustituye una decisión aprobada ni habilita ninguna política. / Proposal for David and Product review. It does not replace an approved decision or enable a policy.

## Qué se puede reutilizar / What can be reused

- El [motor determinista](../../api/app/modules/automation/engine.py) evalúa una convocatoria, produce claves estables y deja al llamante la autorización y la escritura atómica. Una política empieza desactivada. / The deterministic engine evaluates a single call, produces stable keys, and leaves authorization and atomic writes to its caller. A policy is disabled by default.
- La [simulación de recordatorios](KAN-129-simulated-reminders.md) es una operación explícita y autorizada; no descubre ni programa tareas por sí sola. El [registro del prefiltro](KAN-183-automation-executions.md) es evidencia de evaluación, no de entrega. / The reminder simulation is an explicit authorized operation, not a discovery or scheduling loop. The prefilter record proves evaluation, not delivery.
- El [scheduler de correo](../../api/app/modules/email/scheduler.py) ofrece un patrón de ciclo acotado y parada, pero su ejecución depende de flags de correo y puede entregar mensajes. No debe invocarse desde este incremento. / The email scheduler is a reference for bounded cycles and shutdown, but it is gated by email flags and can send messages. This increment must not call it.
- El [ADR-0003 del repositorio](../adr/0003-sesiones-opacas-y-rbac-por-ambito.md) trata sesiones y RBAC, no programación. La referencia «ADR-003» de Jira requiere confirmación. / The repository ADR-0003 concerns sessions and RBAC, not scheduling. The Jira reference needs confirmation.

## Primer incremento propuesto / Proposed first increment

1. **Un ciclo ejecutable con reloj inyectado.** Tomar un lote acotado de tareas sintéticas y políticas explícitamente habilitadas; validar convocatoria, etapa elegible y versión del catálogo antes de llamar al motor. Sin política o catálogo elegible, terminar sin escribir. No habilitar políticas por defecto ni cambiar estados de candidatura. / Run one bounded cycle with an injected clock. Validate call, eligible stage and catalogue version before evaluating. Missing policy or eligible catalogue is a no-op; no default activation or application transitions.
2. **Persistir solo propuestas internas.** Guardar cada clave de operación con unicidad en PostgreSQL y el estado de propuesta dentro de una transacción. Dos ciclos concurrentes deben converger en una fila. No integrar SMTP, webhooks ni proveedores externos. La revisión humana continúa separada de la evaluación. / Store only internal proposals under a PostgreSQL uniqueness constraint and one transaction. Two concurrent cycles converge on one row. No SMTP, webhooks or external provider; keep human review separate.
3. **Añadir ejecución periódica tras decidir el proceso dueño.** Evaluar reutilizar un proceso backend ya autorizado frente a un ciclo controlado por el backend. No iniciar un loop en cada réplica web ni crear un servicio nuevo por defecto. Si se permite más de un consumidor, acordar adjudicación transaccional, recuperación y límites antes de activar la periodicidad. / Add periodic execution only after agreeing who owns the process. Do not start a loop in every web replica or add a new service by default. If multiple consumers are allowed, agree transactional claiming, recovery and limits first.

## Pruebas que autorizan el siguiente paso / Tests needed before advancing

| Caso / Case | Resultado exigido / Required outcome |
| --- | --- |
| Política desactivada, etapa no elegible o convocatoria ajena / Disabled policy, ineligible stage or different call | Cero propuestas; sin cambio en candidatura / Zero proposals; application unchanged |
| Fecha límite y reloj reproducible / Deadline with deterministic clock | Antes del plazo no se propone; al vencer solo se propone una vez / No proposal before due time; one proposal when due |
| Dos ciclos y reintento tras rollback, PostgreSQL desechable / Concurrent cycles and retry after rollback, disposable PostgreSQL | Una propuesta confirmada por clave; sin intento externo / One committed proposal per key; no external attempt |
| Reinicio y candidato que deja de ser elegible / Restart and changed eligibility | No reactivar propuestas fuera de política; traza mínima sin contenido personal / Do not reactivate ineligible proposals; minimal audit without personal content |

**Decisiones pendientes / Open decisions:** David confirma la referencia de ADR, el dueño del ciclo y el patrón de recuperación. Producto confirma catálogo, ámbitos y reglas elegibles en KAN-121/KAN-160. KAN-122 sigue En curso hasta que exista código y prueba de integración sobre PostgreSQL desechable. / David confirms the ADR reference, cycle owner and recovery pattern. Product confirms the catalogue, scope and eligible rules. KAN-122 remains in progress until code and disposable PostgreSQL integration evidence exist.
