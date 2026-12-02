# Asistente de documentación: conversación con cita o abstención (KAN-130 DA6, KAN-151, KAN-63, KAN-210, KAN-250)

`POST /api/v1/assistant/ask` (y su versión en directo, `/ask/stream`) responde preguntas sobre la documentación del curso. Con la IA activada, Gemini **redacta** la respuesta **solo con los fragmentos recuperados** y cita cada dato; sin IA, devuelve el **fragmento literal** con su cita. Si no hay fuente, dice explícitamente que **no consta** y a quién preguntar. Está diseñado para no inventar: el modelo solo recibe esos fragmentos y el servidor descarta las respuestas mal citadas. Es una protección, no una garantía: la evaluación con datos sintéticos registró una respuesta equivocada en el banco de reserva (h05). Solo datos sintéticos (ADR-0005).

[Evaluación, casos adversariales y límites medidos](assistant-evaluation-es.md). La [ficha del modelo sintético de abandono](../reports/KAN-210-dropout-model-card.md) documenta el experimento offline independiente.

## Contrato

Entrada: `{"question": "...", "cohort_id": "COH-IA", "history": [...]}`. La pregunta tiene entre 3 y 500 caracteres; `cohort_id` es opcional y limita la búsqueda a una de tus cohortes; `history` lleva como mucho los 6 últimos mensajes (`role` `user` o `assistant`, hasta 1.500 caracteres cada uno) para entender preguntas de seguimiento. El historial no se guarda en el servidor.

Salida:

| Campo | Significado |
|---|---|
| `status` | `answered` o `no_source` (abstención: no hay fuente en tu ámbito) |
| `mode` | `generated`: redactada por la IA con los fragmentos; `extractive`: el fragmento literal; `template`: respuesta fija (saludo, ayuda, fuera de tema, datos personales) |
| `source_kind` | `documents`, `records` (cifras de las herramientas, sin IA) o `conversation` (saludos, ayuda, fuera de tema) |
| `model` | Modelo de IA que intervino, si lo hubo |
| `fallback` | Por qué no se usó la IA: `llm_disabled`, `personal_data`, `timeout`, `http_429`, `http_503`, `rejected_…` (respuesta del modelo descartada por el control) |
| `retrieval` | `hybrid` (palabras y significado) o `keyword` (solo palabras) |
| `answer` | El texto redactado con citas `[A4]`, «Según «título» (versión): fragmento», o «No consta en los documentos de tu ámbito» con a quién preguntar y qué documentos hay |
| `citations` | Una tarjeta por documento citado: título, versión, vigencia y su fragmento más relevante |
| `as_of` | Fecha de corte: la vigencia se comprueba en esta fecha (hoy, en Madrid) |
| `scope_cohorts` | Cohortes en las que se ha buscado |

## Quién puede preguntar (`app/modules/knowledge/scope.py`)

| Perfil | Documentos |
|---|---|
| Coder | Los de las cohortes de sus matrículas **activas**. Una baja no ve nada |
| Docente y coordinación | Los de las cohortes de su ámbito (permiso `knowledge.read`) |
| Administración | Todos |
| Captación, selección y aspirantes | Ninguno: `403`. La web les muestra el asistente con el aviso «Todavía no hay documentos del asistente para tu perfil» |

El ámbito lo decide el servidor, nunca la pregunta. Pedir una cohorte ajena con `cohort_id` devuelve `403`.

## Cómo busca (`app/modules/knowledge/retrieval.py`)

1. **Primero el ámbito.** Solo son candidatos los fragmentos de documentos del ámbito, `vigente` y dentro de su vigencia. El filtro va en la misma consulta SQL que la búsqueda.
2. **Dos búsquedas.** Por palabras, con la búsqueda de texto de PostgreSQL en español (las raíces de 4 o más letras coinciden también como prefijo), y por significado, con pgvector, si hay vector de la pregunta.
3. **Mezcla con Reciprocal Rank Fusion** (constante 60).
4. **Filtro de evidencia.** Un fragmento vale si cubre al menos el 50 % de las palabras de la pregunta, ponderadas por lo raras que son en el corpus (IDF), o si su similitud es de al menos 0,70. Si no vale ninguno, el asistente se abstiene.

Si Gemini falla, la búsqueda sigue solo por palabras. Los vectores se usan únicamente con `GISTAR_RAG_EMBED=true` y `GEMINI_API_KEY`.

## Conversación y redacción con IA (KAN-63, `app/modules/assistant/`)

1. **Datos personales primero.** Si la pregunta contiene correos, teléfonos, DNI o nombres de personas, no se envía a la IA y se pide reescribirla. Los mensajes del historial con datos personales tampoco se envían.
2. **Entender el mensaje.** Saludos, agradecimientos y «¿qué puedes hacer?» se reconocen con reglas fijas y se responden al instante, sin IA. El resto lo clasifica Gemini (pregunta, charla, ayuda o fuera de tema) y, si es un seguimiento («¿y en qué aula?»), lo reescribe como pregunta completa usando el historial.
3. **Cifras con herramientas.** Las preguntas del personal sobre faltas, entregas o competencias van a las herramientas de solo lectura, sin IA (`source_kind: records`).
4. **Buscar** con la pregunta completa, como se explica arriba (hasta 5 fragmentos).
5. **Redactar.** Gemini escribe una respuesta breve, en segunda persona, **usando solo esos fragmentos** y citando cada dato con su referencia (`[A4]`).
6. **Controlar en el servidor** antes de mostrar nada:
   - si cita un documento que no recibió → se descarta (`rejected_unknown_citation`);
   - si da datos sin cita → se descarta (`rejected_uncited_answer`);
   - si dice que no consta pero da datos → se descarta (`rejected_facts_without_support`);
   - si dice que no consta → nunca se muestra su texto: se muestra la respuesta fija del servidor.
   Descartada la respuesta, se muestra la extractiva, como sin IA.
7. **Siempre visible.** La web indica bajo cada respuesta si la redactó la IA (y con qué modelo), si es automática o si la IA no estaba disponible.

Configuración: `GISTAR_LLM_ENABLED` (apagado por defecto; activado en Render), `GISTAR_LLM_MODEL` (`gemini-3.5-flash-lite`) y la misma `GEMINI_API_KEY` de los vectores. Espera máxima de 12 segundos, sin reintento si no responde a tiempo y un reintento ante un 429 o un 503.

## Política de uso del asistente (KAN-250)

- **Qué responde:** solo lo que dicen los documentos vigentes del ámbito de quien pregunta, con cita. Las cifras del personal, desde las herramientas de solo lectura.
- **Qué no debe hacer:** decidir sobre personas (ni admisiones, ni bajas, ni notas), dar datos de otras personas, responder con conocimiento propio o inventar normas, fechas o cifras. El ámbito y el control de citas lo impiden en el servidor; lo demás depende de las instrucciones del modelo y se ha comprobado solo con los casos de `docs/rag/assistant-evaluation-es.md`.
- **Quién mantiene los documentos:** solo el equipo docente (Melissa, ronda 3, Q16). Si algo no consta, el asistente remite a una persona y sugiere añadirlo a los documentos.
- **Supervisión humana:** sus respuestas orientan; las decisiones las toma siempre una persona.
- **Datos:** solo sintéticos. La pregunta y los fragmentos se envían a Gemini en el nivel gratuito, cuyos términos permiten a Google usar ese contenido. Por eso está prohibido conectarlo a datos reales; con datos reales haría falta el nivel de pago, un servicio en Europa (RGPD) o un modelo propio (ADR-0005).

## Medición de la búsqueda con el banco de preguntas (23/11/2026)

24 preguntas (`evals/rag/questions.jsonl`), fecha de referencia 01/12/2026. Una pregunta con documento esperado acierta si ese documento es el primero; una sin documento acierta si el asistente se abstiene.

**Solo palabras** (barrido de la cobertura):

| Cobertura mínima | Aciertos | Primer documento correcto | Abstención correcta | Respuestas equivocadas | Fugas | Obsoletos |
|---|---|---|---|---|---|---|
| 0,2 | 19/24 | 14/14 | 5/10 | 5 | 0 | 0 |
| 0,4 | 17/24 | 8/14 | 9/10 | 1 | 0 | 0 |
| **0,5 (elegido)** | **17/24** | **7/14** | **10/10** | **0** | **0** | **0** |
| 0,6 | 15/24 | 5/14 | 10/10 | 0 | 0 | 0 |

**Híbrido, con vectores reales de Gemini** (cobertura 0,5, barrido de la similitud):

| Similitud mínima | Aciertos | Primer documento correcto | Abstención correcta | Respuestas equivocadas | Fugas | Obsoletos |
|---|---|---|---|---|---|---|
| 0,60 | 18/24 | 14/14 | 4/10 | 6 | 0 | 0 |
| 0,65 | 24/24 | 14/14 | 10/10 | 0 | 0 | 0 |
| **0,70 (elegido)** | **22/24** | **12/14** | **10/10** | **0** | **0** | **0** |
| 0,75 | 18/24 | 8/14 | 10/10 | 0 | 0 | 0 |

Se elige 0,70 y no 0,65 a propósito: el 24/24 se obtiene con el mismo banco que se usa para ajustar (sobreajuste), y entre 0,60 y 0,65 hay preguntas sin respuesta. 0,70 deja margen y solo cuesta dos abstenciones de más (q10 y q12). Con el ADR-0005, abstenerse es preferible a responder con un fragmento equivocado.

## Límites conocidos

- **Sinónimos en modo solo palabras.** «Fecha límite» no encuentra «Entrega»: el modo por palabras se abstiene más (7/14 respondidas). El híbrido lo cubre (12/14).
- **Sobreajuste.** Los umbrales se ajustaron con el mismo banco que los mide. Por eso KAN-188 añadió un banco de reserva (`questions_holdout.jsonl`): con preguntas formuladas de otra manera, la búsqueda encuentra menos y el asistente se abstiene más. Detalle en `docs/rag/assistant-evaluation-es.md`.
- **Límite de peticiones de Gemini.** El nivel gratuito admite pocas peticiones por minuto y cada pregunta usa dos (entender y redactar). Si se encadenan muchas seguidas, Gemini responde 429 y el asistente pasa a modo básico, avisándolo. En la demo conviene preguntar con algo de pausa.
- **Staging.** Los vectores están activados (`GISTAR_RAG_EMBED=true`) y necesitan `GEMINI_API_KEY` en el panel de Render. Sin la clave, o si Gemini falla, el asistente busca solo por palabras.
- **Preguntas generales sobre el propio progreso** («¿qué tal voy?») acaban en «no consta»: el coder ve sus datos en «Mi progreso».

## Auditoría

Cada pregunta deja una fila `assistant.ask` con el resultado (`answered`, `no_source` o `forbidden`), el modo (`generated`, `extractive` o `template`), el modelo, el modo de búsqueda, los documentos usados y, si lo hay, el motivo de reserva (`fallback`) o el código de error de Gemini. **Nunca se guarda el texto de la pregunta ni el de la respuesta.**

## Repetir la medición

Desde `api/`, siempre contra una base desechable (por ejemplo, la de pruebas), porque ejecuta la ingesta:

```sh
GISTAR_DATABASE_URL=<base de pruebas> python -m app.modules.knowledge.evaluate --sweep            # solo palabras
GISTAR_DATABASE_URL=<base de pruebas> python -m app.modules.knowledge.evaluate --hybrid --sweep   # vectores reales
```

`--hybrid` solo envía a Gemini el corpus y las preguntas sintéticas, con la clave de `api/.env`. Cada pregunta se envía una vez.
