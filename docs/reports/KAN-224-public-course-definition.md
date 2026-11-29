# KAN-224 — Minimum public course information and states / Información pública mínima y estados

Status: **proposed for acceptance** by the Product Owner, with cross-review by Anas. It describes the behaviour of `dev@c1bfce0`; it does not approve new rules. Endpoint details stay in [KAN-226-public-catalog-boundaries.md](KAN-226-public-catalog-boundaries.md).

Estado: **propuesta pendiente de aceptación** por la PO, con revisión cruzada de Anas. Describe el comportamiento de `dev@c1bfce0`; no aprueba reglas nuevas. El detalle de las rutas sigue en [KAN-226-public-catalog-boundaries.md](KAN-226-public-catalog-boundaries.md).

One public course is one call (`Call`) of a programme (`Program`). / Un curso público es una convocatoria (`Call`) de un programa (`Program`).

## 1. Minimum public information / Información pública mínima

| API field / Campo | Meaning / Significado | Shown in the web / En la web | Checked when publishing / Comprobado al publicar |
|---|---|---|---|
| `id` | Offer identifier / Identificador de la oferta | Not shown; opens the detail / No se muestra; abre la ficha | — |
| `program_id` | Programme identifier, list filter / Identificador del programa, filtro | Not shown / No se muestra | — |
| `program_name` | Programme name / Nombre del programa | List and detail / Listado y ficha | **No** (see D1) |
| `name` | Offer name / Nombre de la oferta | List and detail | Not blank / No vacío |
| `opens_on` | First application date / Apertura de solicitudes | List and detail | Not after `closes_on` / No posterior al cierre |
| `closes_on` | Last application date / Cierre de solicitudes | List and detail | Same rule / Misma regla |
| `capacity` | Places offered, not places left / Plazas ofertadas, no libres | Detail only / Solo ficha | Zero or more / Cero o más |
| `admission_state` | `abierta` or `cerrada` | List and detail | — |

All eight are required in the API contract. / Los ocho son obligatorios en el contrato.

**Not public / No público:** people and applications, application counts, programme description, code prefix and counter, silence and selection policies, editorial state and version. Adding a field needs a decision and a change to the tests. / No son públicos: personas y candidaturas, número de candidaturas, descripción del programa, prefijo y contador de códigos, políticas de silencio y de selección, y estado y versión editorial. Añadir un campo exige una decisión y cambiar las pruebas.

**Not defined yet / Aún sin definir:** description, requirements, contents, duration, schedule, mode, location and price. The detail page says that requirements and contents are pending and must not be inferred. / Aún sin definir: descripción, requisitos, contenidos, duración, horario, modalidad, lugar y precio. La ficha avisa de que requisitos y contenidos adicionales están pendientes y no deben deducirse.

## 2. States / Estados

Two independent fields. / Dos campos independientes.

- **Publication / Publicación** (`publication_state`): `draft` or `published`. A new call starts as `draft`.
- **Admission / Inscripción** (`estado`): `abierta` or `cerrada`.

| Publication | Admission | Public list and detail, and `/calls` / Catálogo, ficha y `/calls` | New application / Nueva solicitud |
|---|---|---|---|
| `draft` | `abierta` | Hidden; detail `404` / Oculta | `404` |
| `draft` | `cerrada` | Hidden; detail `404` / Oculta | `404` |
| `published` | `abierta` | Visible | Accepted if the other intake checks pass / Aceptada si cumple el resto de controles |
| `published` | `cerrada` | Visible | `409` |

- Only global administration reads and changes publication (`draft` ⇄ `published`). A change must send the expected version; a stale one returns `409`. Each real change is audited. / Solo la administración global consulta y cambia la publicación (`draft` ⇄ `published`). Un cambio debe indicar la versión esperada; una versión antigua devuelve `409`. Cada cambio real se audita.
- Withdrawing an offer hides it and blocks new applications; existing applications remain, and authorized staff can still open them. / Retirar una oferta la oculta y bloquea solicitudes nuevas; las existentes se conservan y el personal autorizado puede abrirlas.
- An unknown identifier and a draft return the same public `404`. / Un identificador inexistente y un borrador dan el mismo `404`.
- There is no screen to publish or withdraw; it is done through the API. / No hay pantalla para publicar o retirar; se hace por la API.

## 3. Open decisions for the Product Owner / Decisiones pendientes de la PO

| ID | Finding / Hallazgo | Suggestion, not applied / Propuesta, sin aplicar |
|---|---|---|
| D1 | Publishing does not check that the programme name is filled in. No route creating programmes was reviewed or added here. / Al publicar no se comprueba que el programa tenga nombre. Aquí no se revisó ni se añadió ninguna ruta de alta de programas. | Require it, as for the offer name. / Exigirlo, como el de la oferta. |
| D2 | **Dates do not open or close admission:** only `admission_state` does. An offer past `closes_on` and still `abierta` shows as open and accepts applications. / **Las fechas no abren ni cierran la inscripción:** solo el estado. Una oferta con el plazo vencido y `abierta` se muestra abierta y admite solicitudes. | Decide together with the late-intake rule (KAN-147, KAN-164). / Decidirlo junto con la regla de ingreso fuera de plazo (KAN-147, KAN-164). |
| D3 | A `published` offer with `capacity` 0 is valid. / Se puede publicar con 0 plazas. | Confirm it is intended. / Confirmar si es intencionado. |
| D4 | Descriptive fields in section 1 are missing. / Faltan los campos descriptivos. | Decide which ones the MVP needs and who writes them. / Decidir cuáles necesita el MVP y quién los redacta. |
| D5 | Not a public route: signed-in `/calls/{id}/summary` returns `403` for an existing call outside the caller's scope and `404` for an unknown one, so it reveals that a call (also a draft) exists. / Ruta no pública: con sesión, el resumen devuelve `403` si la convocatoria existe fuera del ámbito y `404` si no existe; revela que existe, también en borrador. | Decide whether signed-in staff may learn this; if not, answer `404` in both cases. / Decidir si el personal con sesión puede saberlo; si no, responder `404` en ambos casos. |

## 4. Acceptance checklist / Lista de aceptación

- [ ] The Product Owner accepts the eight minimum fields and the excluded ones. / La PO acepta los campos mínimos y los excluidos.
- [ ] The Product Owner accepts the state table. / La PO acepta la tabla de estados.
- [ ] D1–D5 are decided or deferred. / D1–D5 decididas o aplazadas.
- [ ] Anas reviews the web against section 1. / Anas revisa la web frente a la sección 1.

## 5. Evidence / Evidencia — 28/11/2026

Disposable PostgreSQL 16 with pgvector, synthetic data only, Windows, Python 3.13. / PostgreSQL 16 desechable, solo datos sintéticos.

| Check, from `api/` / Comprobación | Result / Resultado |
|---|---|
| `pytest tests/test_public_course_definition.py tests/test_catalog_publication*.py tests/test_public_catalog*.py tests/test_public_routes_auth.py tests/test_contract.py` | 70 passed |
| `pytest tests/test_public_course_definition.py` | 6 passed: required fields, four state combinations, withdraw (new application `404`) and republish / campos obligatorios, cuatro combinaciones, retirar (solicitud nueva `404`) y volver a publicar |
| Injected fault: `/calls` shows drafts / `/calls` muestra borradores | Both draft cases failed; reverted / Fallaron los dos casos de borrador; revertido |
| Injected fault: `capacity` becomes optional / `capacity` opcional | The contract test failed; reverted / Falló la prueba de contrato; revertido |
| Web columns of section 1 / Columnas web de la sección 1 | Read from `PublicCourseList.tsx` and `PublicCourseDetail.tsx`; web tests and browser journey not run here / Leídas del código; no se ejecutaron pruebas web ni de navegador |

No production code, contract or migration change. / Sin cambios de código de producción, contrato ni migraciones.
