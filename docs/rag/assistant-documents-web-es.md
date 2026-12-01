# Documentos del asistente desde la web (KAN-63)

Pantalla **«Documentos del asistente»**: el equipo docente sube, retira y borra los documentos de su cohorte con los que responde el asistente, sin tocar el repositorio. Usa el mismo pipeline que la ingesta del corpus ([knowledge-ingest-es.md](knowledge-ingest-es.md)).

## Quién puede hacer qué

| Perfil | Ver la lista | Subir, retirar y borrar |
|---|---|---|
| Docente | Sus cohortes | Sus cohortes |
| Administración | Todas | Todas |
| Coordinación | Su ámbito | No |
| Coder, captación y selección | No (la pestaña no aparece y la API responde 403) | No |

Lo decide el servidor con el permiso `knowledge.manage` (`api/app/core/authz.py`). Solo el perfil docente lo tiene porque el asistente se alimenta exclusivamente con materiales que comparte el equipo docente (Melissa, ronda 3, Q16). Ocultar la pestaña no basta: cada petición se comprueba en la API.

## Qué se puede subir

- **PDF con texto seleccionable**, **Markdown (.md)** o **texto (.txt)** en UTF-8. Hasta 5 MB y, en PDF, hasta 60 páginas.
- Un PDF escaneado (una imagen del texto), con contraseña o dañado se rechaza con un motivo claro.
- El texto de un PDF llega línea a línea. Se recompone en párrafos y las líneas cortas sin punto que dan paso a un párrafo se tratan como títulos de sección, así cada apartado es un fragmento propio y las frases no quedan cortadas.
- El archivo no se guarda: solo su texto, que pasa por el **filtro de datos personales** (correos, DNI o NIE, teléfonos y nombres de personas registradas). Si encuentra alguno, no se guarda nada y queda un evento `knowledge.document.rejected` en la auditoría.
- Hay que confirmar que el documento solo contiene datos ficticios (el proyecto trabaja con datos sintéticos).

Cada documento subido recibe una clave `WEB1`, `WEB2`... con el mismo formato que las del corpus, para que el asistente pueda citarla. El corpus no puede usar claves que empiecen por `WEB`.

## Versiones, retirar y borrar

| Acción | Qué pasa |
|---|---|
| Subir documento | Nuevo documento `WEBn`, versión `v1`, vigente desde hoy salvo que se indique otra fecha |
| Subir versión nueva | Misma clave y versión siguiente (`v2`...). La anterior queda retirada en el mismo paso |
| Retirar | Pasa a `obsoleto`. El asistente deja de usarlo al momento, porque la búsqueda solo usa documentos vigentes |
| Borrar | Solo si ya está retirado. Se borra con sus fragmentos y queda el evento `knowledge.document.deleted` |

**Subidas a la vez:** la elección de la clave y la versión, la ingesta y el commit van bajo un bloqueo de PostgreSQL de la transacción (`pg_advisory_xact_lock`), así que dos subidas simultáneas nunca comparten clave ni versión y ninguna puede cambiar de cohorte el documento de otra. Si aun así chocaran, la segunda se rechaza con un 409 sin tocar nada.

**Solo se gestionan los documentos subidos desde la web** (columna `origin = 'web'`, migración 0036). Los del corpus aparecen en la lista como «Del repositorio» y se cambian en `evals/rag/corpus/`. Así la ingesta del corpus, que se ejecuta al arrancar el contenedor, nunca retira lo subido desde la web, y la web nunca pisa el corpus.

## Embeddings y datos que cambian

- Al subir se calculan los embeddings si `GISTAR_RAG_EMBED` está activado y hay clave de Gemini. Si fallan, el documento se guarda igual y se busca solo por palabras; la pantalla lo dice.
- Un documento solo se vuelve a trocear y a vectorizar cuando cambia su contenido (huella SHA-256 del título y el texto).
- Los datos vivos del alumnado (faltas, entregas, competencias) **no** se convierten en embeddings: el asistente los lee en el momento con las herramientas de consulta y solo da totales del grupo. Así nunca quedan desactualizados y no se copian datos personales a un índice.

## API

| Método y ruta | Permiso |
|---|---|
| `GET /api/v1/cohorts/{cohort_id}/knowledge-documents` | `knowledge.read` |
| `POST /api/v1/cohorts/{cohort_id}/knowledge-documents` (archivo en Base64) | `knowledge.manage` |
| `POST /api/v1/knowledge-documents/{document_id}/retire` | `knowledge.manage` |
| `DELETE /api/v1/knowledge-documents/{document_id}` | `knowledge.manage` |

## Auditoría

| Evento | Datos guardados |
|---|---|
| `knowledge.documents_viewed` | cohorte y número de documentos |
| `knowledge.document.uploaded` | documento, clave, versión, cohorte, tipo de archivo, fragmentos y si tiene embeddings |
| `knowledge.document.retired` | documento, clave, versión y, si es por versión nueva, cuál la sustituye |
| `knowledge.document.deleted` | documento, clave, versión y número de fragmentos |
| `knowledge.document.rejected` | clave, versión, motivo y tipos de dato encontrados |

Nunca se guarda el título, el texto ni el valor de un dato personal.

## Pruebas

- API: `api/tests/test_knowledge_manage.py` (permisos por perfil, los tres formatos, archivos rotos, datos personales, versiones, retirar, borrar y convivencia con la ingesta del corpus).
- Web: `src/gistar/__tests__/assistantDocuments.test.tsx` (quién ve la pestaña, validación del formulario y acciones de cada fila).

## Límites

- No se lee texto de imágenes (sin OCR) ni documentos Word.
- El detector de datos personales no encuentra un nombre suelto ni el de una persona no registrada (ver [knowledge-ingest-es.md](knowledge-ingest-es.md)).
- Los documentos son por cohorte; no hay documentos de programa desde la web.
