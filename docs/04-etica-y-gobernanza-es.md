# Ética y gobernanza de la IA en EduGest

Versión en inglés: `04-ethics-and-governance-en.md`. Fecha: 01/12/2026.

Este documento reúne en un solo sitio cómo se usa la IA en EduGest, dónde decidimos **no** usarla, qué riesgos vemos y cómo se controlan. No añade reglas nuevas: resume lo que ya dicen la constitución del proyecto (`CONSTITUTION.es.md`, apartados C y D) y los documentos enlazados al final, para que se pueda revisar sin recorrer todo el repositorio.

**Límite de partida:** todo se ha desarrollado y medido con **datos sintéticos**. Nada de lo que aparece aquí demuestra cómo se comportaría el sistema con personas reales.

## 1. Qué es IA en EduGest y cómo encaja en el Reglamento de IA

**Análisis preliminar del equipo, no asesoría legal.** No afirmamos ninguna clasificación: la tendría que confirmar la Fundación con asesoría jurídica antes de usar el sistema con personas reales.

### 1.1 Software convencional frente a componentes de IA

La mayor parte de EduGest es **software convencional**: reglas, cálculos y flujos definidos por personas (inscripción, requisitos, prefiltro, ranking orientativo, asistencia, competencias, corrector por tests, borradores de feedback por plantilla). Según el Reglamento de IA de la UE (artículo 3.1 y considerando 12), la definición de sistema de IA no incluye los sistemas basados en reglas definidas únicamente por personas físicas para ejecutar operaciones de forma automática. Solo hay **dos componentes de IA**:

1. **El asistente documental**, que usa Gemini para interpretar preguntas, buscar por significado y redactar respuestas sobre los documentos del curso.
2. **El modelo experimental de predicción de abandono**, una regresión logística entrenada con datos sintéticos. No está conectada de forma automática a la plataforma: sus puntuaciones solo llegan como alertas pendientes de revisión mediante una importación manual, con mapeo explícito y solo para personas sintéticas (KAN-66).

### 1.2 Encaje de cada componente

El anexo III, punto 3, considera de alto riesgo los sistemas de IA destinados a: a) decidir el acceso o la admisión; b) evaluar resultados de aprendizaje, también cuando se usan para orientar el proceso de aprendizaje; c) evaluar el nivel educativo que recibirá o al que podrá acceder una persona; y d) vigilar y detectar comportamientos prohibidos durante los exámenes. El artículo 6.3 permite que un sistema del anexo III no se considere de alto riesgo si no plantea un riesgo significativo de daño para la salud, la seguridad o los derechos fundamentales de las personas físicas (por ejemplo, si solo hace una tarea de procedimiento limitada o preparatoria). Esa excepción no se aplica si el sistema elabora perfiles de personas físicas, es decir, si trata de forma automatizada datos personales para evaluar aspectos personales (artículo 3.52, que remite al artículo 4.4 del RGPD). Además, quien considere que su sistema del anexo III no es de alto riesgo debe documentar esa evaluación antes de introducirlo en el mercado o ponerlo en servicio, y registrarlo (artículos 6.4 y 49.2).

| Componente | Finalidad prevista | Encaje preliminar |
|---|---|---|
| Asistente documental | Responder dudas sobre calendario, normas, criterios y proyectos, con cita | No admite, no evalúa resultados de aprendizaje, no asigna nivel y no vigila exámenes: no encaja en los supuestos a) a d). Sí le aplica la obligación de transparencia del artículo 50: la persona sabe que habla con una IA, y la web lo indica en cada respuesta |
| Modelo de abandono (experimento) | Señalar a un tutor coders que podrían necesitar apoyo, para que una persona lo revise | **Dudoso.** No admite ni evalúa resultados de aprendizaje, pero sus señales usan asistencia y niveles de competencias y podrían orientar el proceso de aprendizaje (supuesto b). Hoy solo usa datos sintéticos, así que no trata datos personales ni elabora perfiles. Si se usara con datos reales de coders, puntuar a cada persona a partir de su asistencia y sus competencias sí sería elaborar perfiles, y no podría acogerse a la excepción del artículo 6.3. Por prudencia, lo tratamos **como si fuera de alto riesgo**: solo orientativo, con abstención y revisión humana, y sin conectarlo de forma automática a la plataforma sin una evaluación previa documentada. Hoy solo existe una importación manual de puntuaciones sintéticas como alertas que revisa una persona (KAN-66) |
| Componentes convencionales que intervienen en la admisión (prefiltro, ranking, quórum) | Ayudar a revisar candidaturas | No son IA, pero afectan a decisiones sobre personas: aplicamos la misma supervisión humana y trazabilidad |

### 1.3 Principios que aplicamos a todo

- **Nada decide sobre una persona, con IA o sin ella.** Admisión, exclusión, baja o nota las decide siempre una persona, y queda registrado (constitución, D.5).
- **Solo datos sintéticos**, también en las demos (C.1).
- **Mínimos datos personales** y ninguno en los prompts ni en los registros de los modelos (C.5).
- **Permisos en el servidor**, por rol y ámbito, denegando por defecto (C.3).

## 2. Dónde hay IA y dónde decidimos no usarla

| Pieza | ¿Usa IA? | Por qué | Control humano |
|---|---|---|---|
| Prefiltro de requisitos de la candidatura | No: reglas | Una falta documental no debe convertirse en un rechazo automático | Siempre propone revisión humana; nunca rechaza (matriz KAN-181, R01) |
| Ranking orientativo de candidaturas (motor sin conectar, incremento F6) | No: reglas con pesos explícitos | Ordenar y explicar ayuda a deliberar; un modelo opaco no se podría justificar | Solo acepta ejercicios, entrevista y sesión, y rechaza atributos protegidos; la línea de capacidad es una propuesta, nunca un cambio de estado; el desglose no llega al aspirante (`docs/incrementos/F6-vision-stakeholder.md`) |
| Decisión de selección y admisión | No | Es una decisión sobre una persona | Quórum de 2 personas distintas por defecto, configurable por convocatoria |
| Cierre por falta de respuesta | No: reglas | El silencio no prueba desinterés | Solo avisa; cerrar o reabrir lo decide una persona (KAN-181, R11) |
| Corrector del ejercicio de acceso | No: tests | Un test es más fiable y explicable que un modelo para comprobar código | Legibilidad y explicación las evalúa el docente |
| Borrador de feedback | No: plantilla | Rúbrica y tests bastan; un texto generado podría inventar | No se publica sin la aprobación del docente |
| Asistente: saludos, ayuda, cifras del personal | No: reglas y herramientas de solo lectura | Una regla o una consulta exacta es más fiable | El LLM nunca ejecuta SQL ni elige su ámbito (C.6) |
| Asistente: preguntas sobre documentos | **Sí:** Gemini interpreta y redacta | Hace falta entender preguntas formuladas de muchas maneras | Solo usa fragmentos de su ámbito; el servidor comprueba las citas y descarta lo no respaldado |
| Modelo de abandono | **Sí:** regresión logística (experimento) | Detectar señales de riesgo a tiempo | Solo orientativo; se abstiene si faltan datos; sin conexión automática (sus puntuaciones solo entran por una importación manual de datos sintéticos, KAN-66); toda alerta la revisa una persona |

**Criterio general:** la IA solo se usa donde hace falta criterio (entender lenguaje o detectar patrones). Lo que tiene una respuesta exacta se resuelve con reglas, tests o consultas, que son más fiables y fáciles de auditar.

## 3. Riesgos principales y cómo se controlan

| Riesgo | Control | Lo que queda abierto |
|---|---|---|
| Discriminación indirecta por nacionalidad, país de nacimiento o género (pueden actuar como sustitutos del origen) | Se conservan por decisión de la PO, pero **no se usan para ordenar, puntuar ni priorizar** a nadie (evaluación de privacidad KAN-107, R3) | Acreditar la exigencia del financiador antes de usarlos con datos reales |
| Datos de salud o de vulnerabilidad en el formulario | Tratados como categoría especial, con acceso restringido (KAN-107, R4) | Base jurídica a determinar por la persona delegada de protección de datos |
| Rechazo o cierre automático de candidaturas, o un ranking tomado como decisión | Prefiltro, avisos de silencio y ranking sin efecto sobre la candidatura; decisión humana auditada (KAN-181, F6) | Que ninguna pantalla futura presente una propuesta como decisión |
| El asistente inventa o responde mal | Solo fragmentos del ámbito; control de citas en el servidor; «no consta» cuando no hay fuente; etiqueta visible de cuándo responde la IA | Evaluación pequeña y sintética: 0 de 23 equivocadas en el banco principal y 1 de 10 en el de reserva (h05). Es una protección, no una garantía |
| Fuga de datos entre cohortes o personas | Ámbito decidido en el servidor antes de buscar; 403 a una cohorte ajena; tests negativos | Solo probado con los casos de los tests |
| Datos personales enviados a un proveedor externo | Filtro de datos personales antes de la IA; solo datos sintéticos, porque el nivel gratuito de Gemini permite a Google usar el contenido | Con datos reales: nivel de pago, servicio en Europa o modelo propio |
| Señales de riesgo de abandono tomadas como causas o como certeza | Abstención con datos insuficientes; las señales son observaciones, no causas; un riesgo bajo no demuestra ausencia de riesgo | La etiqueta y las ventanas de KAN-114 siguen pendientes de aceptación |
| Presentar escenarios como ahorro real (objetivo del 70 %) | El medidor exige evidencia y marca los escenarios como hipotéticos (KAN-205) | **No está demostrado**: hace falta medirlo con datos reales |
| Creer que los datos sintéticos prueban equidad | Constitución y matriz lo dicen expresamente (KAN-181, R14) | Haría falta una evaluación de impacto y de disparidad con datos reales |

## 4. Linaje del dato: de dónde sale cada cosa

- **Datos de la demo:** generados por el equipo con semillas fijas (`docs/datos/seed-v2-es.md`), marcados como sintéticos en la base de datos.
- **Documentos del asistente:** solo los comparte el equipo docente (Melissa, ronda 3, Q16), desde el repositorio o desde la pantalla «Documentos del asistente», que solo el perfil docente de la cohorte puede usar para subir, retirar o borrar. Cada documento guarda versión, vigencia y una huella del contenido; la búsqueda solo usa los vigentes y cada respuesta cita el documento y su versión.
- **Modelo de abandono:** datos generados con una semilla fija; las personas y las cohortes no se mezclan entre entrenamiento y prueba; cada artefacto guarda los hashes de datos, modelo y evaluación (`ml/README.md`).
- **Decisiones y accesos:** quedan en la auditoría con quién, qué y cuándo. Del asistente no se guarda ni la pregunta ni la respuesta, solo el modo, el modelo y los documentos usados.

## 5. Qué haría falta antes de usarlo con personas reales

Fuera del alcance de este proyecto, y responsabilidad de la Fundación:

1. Base jurídica, evaluación de impacto (EIPD) y revisión de la persona delegada de protección de datos.
2. Confirmar con asesoría jurídica la clasificación de cada componente de IA (apartado 1.2). Si alguno es de alto riesgo, cumplir sus obligaciones (gestión de riesgos, documentación técnica, supervisión humana y registros); si se concluye que un sistema del anexo III no lo es, documentar esa evaluación y registrarlo antes de ponerlo en servicio (artículos 6.4 y 49.2).
3. Proveedor de IA con garantías (nivel de pago o servicio en Europa) o un modelo propio.
4. Evaluación de equidad del modelo de abandono con datos representativos, y aceptación formal de su definición (KAN-114).
5. Medir el ahorro de tiempo con datos reales antes de afirmar cualquier cifra.

## Documentos fuente

- Constitución del proyecto: `CONSTITUTION.es.md` (apartados C y D)
- Matriz de riesgos de la preselección: `docs/reports/KAN-181-preselection-risk-matrix.md`
- Evaluación de privacidad del formulario: `docs/producto/kan-107-3-evaluacion-privacidad.md`
- Registro ético de excepciones a requisitos: `docs/reports/KAN-154-exception-ethics-evidence.md`
- Definición del abandono: `docs/reports/KAN-114-dropout-definition.es.md`
- Experimento de abandono y model card: `ml/README.md`
- Tecnologías del asistente: `docs/adr/0005-stack-ia-asistente-es.md`
- Funcionamiento y política del asistente: `docs/rag/assistant-ask-es.md`
- Privacidad de los registros del asistente: `docs/reports/KAN-209-assistant-log-privacy.md`
- Escenarios del objetivo del 70 %: `docs/reports/KAN-205-scenario-results.md`
- Ranking orientativo y visión del stakeholder: `docs/incrementos/F6-vision-stakeholder.md`
