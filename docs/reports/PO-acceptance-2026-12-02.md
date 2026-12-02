# Aceptación de la PO sobre `dev@0dc6b57` / PO acceptance on `dev@0dc6b57` (02/12/2026)

Registro de cierre de los tickets de Elizabeth (PO/backend) antes de la congelación del 04/12. Solo documentación: no cambia código, contrato ni migraciones. Datos sintéticos. / Closure record for Elizabeth's tickets (PO/backend) before the 04/12 freeze. Documentation only: no code, contract or migration change. Synthetic data.

**Quién acepta / Who accepts:** Elizabeth Sena, PO, por instrucción expresa del 02/12/2026. Las revisiones cruzadas que no constan en los informes enlazados **no se dan por hechas**: se anotan como «no registrada». / By explicit instruction of 02/12/2026. Cross-reviews not recorded in the linked reports are **not assumed**: they are noted as "not recorded".

## Evidencia común / Common evidence

| Comprobación / Check | Comando o fuente / Command or source | Resultado / Result |
|---|---|---|
| CI en `dev@0dc6b57` (API, web, contrato, compose, secrets, feedback, rag, dropout, automation) | [CI 46990328809](https://github.com/EduGest-Platform/edugest-platform/actions/runs/46990328809) | PASS |
| E2E F1 registration en el mismo SHA | [F1 46990328549](https://github.com/EduGest-Platform/edugest-platform/actions/runs/46990328549) | PASS |
| Tipos, pruebas web, build y cliente de API al día | `pnpm install --frozen-lockfile`, `pnpm exec tsc --noEmit -p .`, `pnpm test`, `pnpm build`, `pnpm gen:api && git diff --exit-code src/shared/api/schema.gen.ts` | PASS (local, 02/12/2026) |
| Una sola cabecera Alembic | Lectura de `api/alembic/versions/` | PASS: `0037_selection_scoring` |
| Pruebas de API con PostgreSQL | Solo en el CI de arriba | NOT RUN en local: no hay Docker en esta sesión |

## Estado por ticket / Status per ticket

| Ticket | Evidencia / Evidence | Decisión / Decision | Lo que queda fuera / Left out |
|---|---|---|---|
| KAN-48 Decisión conjunta, cupo, quórum | PR #405; `test_selection_decisions.py`, `test_selection_quorum.py`, `test_selection_scoring.py`, `test_selection_vote_evidence.py`; [KAN-156](KAN-156-decision-contract.md) | Aceptada | Cupo por cohorte y roles por convocatoria: KAN-282, posterior a la demo |
| KAN-49 Matrícula e identidad continua | PR #372, #394; `test_place_acceptance.py`, `test_enrollment_documentation_*.py`; [KAN-49](KAN-49-enrollment-documentation.md) | Aceptada | Invitación real por correo: posterior a la demo (KAN-284, punto 5) |
| KAN-156 API de decisión y lista de espera | [Contrato y decisiones de PO del 28/11](KAN-156-decision-contract.md); `test_selection_decisions.py`, `test_waitlist_last_place.py` | Aceptada | Revisión cruzada de David: no registrada. `waiting_order_confirmed` sigue en `false` hasta que la fundación confirme el orden |
| KAN-46 Requisitos y excepciones humanas | `test_requirement_reviews.py`, `test_requirement_prefilter.py`, `test_requirement_exception_ethics.py`; [KAN-154](KAN-154-exception-ethics-evidence.md) | Aceptada | «El taller opcional solo suma según regla validada»: no hay regla validada; se aplaza a la decisión de la fundación. Hallazgos 1–4 de KAN-154: aplazados |
| KAN-187 Indicadores y consultas agregadas | [Catálogo](KAN-187-indicator-catalogue.md) y [resumen](KAN-187-progress-overview.md) | Aceptada | Revisión de Anas: no registrada |
| KAN-224 Información pública mínima y estados | [Definición](KAN-224-public-course-definition.md): 70 pruebas pasadas el 28/11 | Aceptada. D1–D5 **aplazadas** | D1–D5, para la decisión posterior de la fundación |
| KAN-38 Invitación de personal | [Evidencia](KAN-38-staff-acceptance-evidence.md): PR #270 y pruebas de invitación y revocación | Aceptada | «La fundación envía la invitación» (KAN-222): decisión de alcance posterior |
| KAN-51 Comentarios con hilos | [Evidencia](KAN-51-discussion-acceptance-evidence.md). El «cierre pendiente» de ese informe ya está cubierto: `e2e/discussion-dossier.mjs` (texto con HTML como texto literal tras editar y recargar) y `api/tests/test_discussion_security.py` | Aceptada | Sin realtime: se actualiza por refresco manual, como indica el criterio |
| KAN-256 Evidencias contra briefing | [Aceptación del MVP](KAN-256-release-acceptance.md), [preselección](KAN-256-preselection-acceptance.md) y esta tabla | Aceptada contra el SHA indicado | Ensayo humano del guion: lo registra Yohanna (KAN-221) |
| KAN-211 Congelar alcance | [Propuesta](KAN-211-scope-freeze-proposal.md) | Aceptada: sin funcionalidades nuevas tras la congelación, salvo bugs P0 | La fecha vigente es el **04/12** (el ticket decía 27/11) |
| KAN-112 Exclusiones vs requisitos de campaña | Ver «Validación de exclusiones» abajo | Aceptada | — |
| KAN-73 Seguridad de la demo | [Gate de seguridad](KAN-73-demo-security-gate.md) | **No se cierra** | Evidencia del entorno real, CSP y retención aceptada: BLOCKED hasta KAN-102 |

## Validación de exclusiones (KAN-112) / Exclusions validation

| Elemento de la campaña / Campaign element | Qué hace EduGest / What EduGest does |
|---|---|
| Requisito obligatorio o recomendado (`call_requirement.kind`), por convocatoria y con financiador opcional | Solo se revisa a mano: resultados `met`, `not_met`, `exception_under_review`, `exception_approved`. No cambia la etapa de la candidatura |
| Falta de un requisito | Pide revisión humana. No rechaza (`test_requirement_prefilter.py`) |
| Campos del perfil de inscripción y prueba de conocimientos | Entrada para la persona evaluadora; nunca puntúa ni excluye (`intake_details.py`, `knowledge_check.py`) |
| Ranking | Propuesta ordenada para revisar; no admite, no rechaza y no excluye (`ranking/engine.py`) |
| Decisión de admisión | Humana, con quórum de firmantes autorizados y motivo obligatorio |

Conclusión: ninguna regla de EduGest excluye automáticamente a una persona; todo requisito incumplido llega a una persona. / Conclusion: no EduGest rule excludes anyone automatically; every unmet requirement reaches a person.
