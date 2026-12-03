# KAN-139 · Techo teórico del 70 % con los tiempos declarados por la Fundación

**Fecha / Date:** 2026-12-03 · **Estado / Status:** PROPUESTO; aritmética, no medición · **Revisión pedida / Review requested:** Elizabeth (catálogo y correspondencias), Melissa (unidad y aceptación)

**EN summary:** using only the minutes the Foundation declared in questionnaire A4 (2026-11-04), reminders and follow-ups alone can cover at most 58–67 % of the preselection baseline, below the 70 % target. Reaching 70 % would need 10–35 % of the requirement-checking minutes to count as automated mechanical checks, which the catalogue (CAT-01) currently treats as human work. This is arithmetic on declared estimates: it measures nothing and approves nothing.

## 1. Qué responde y qué no

Responde: dado un conjunto de tareas que la plataforma podría automatizar, ¿cuál es el porcentaje máximo de tiempo manual que podría cubrir? No responde: cuánto ahorra hoy la plataforma, si las tareas se ejecutan de verdad ni si la Fundación acepta la fórmula (`client_approval` sigue en `PENDING`).

La función es `evals/automation/ceiling.py` (`ceiling` y `required_partial_share`). No incluye catálogo por defecto: los minutos siempre son explícitos y por ocurrencia.

## 2. Datos de entrada

Minutos declarados en el cuestionario A4 (04/11/2026), una ocurrencia por candidatura, para los cuatro tipos del motor que tienen equivalente en A4:

| Tipo técnico | Actividad A4 | Min | Correspondencia en el catálogo |
|---|---|---|---|
| `requirements` | Comprobar requisitos | 20 | CAT-01: revisión humana; el motor no valida requisitos |
| `documentation` | Pedir información o documentos que faltan | 15 | CAT-03: solo el seguimiento, no la petición inicial |
| `information_session` | Convocar o recordar una sesión | 20 | CAT-04: recordatorio de jornada |
| `exercises` | Revisar o corregir ejercicios | 5 | CAT-05: solo recordatorio; **no** corrige |

Base: 60 minutos por candidatura. Quedan fuera por diseño: entrevistas (5–10), registrar valoraciones (30) y comunicar el resultado (45–60), porque no son tipos permitidos de la preselección y no tienen equivalente en el motor (el tipo `response` es la revisión del silencio, CAT-06, no la comunicación del resultado).

## 3. Resultados

| Escenario | Automatizable | Techo |
|---|---|---|
| A. Recordatorios y seguimiento, contando el tiempo de A4 en ejercicios | `information_session`, `documentation`, `exercises` | **66,7 %** |
| B. Más estricto: el motor solo recuerda ejercicios, no los corrige | `information_session`, `documentation` | **58,3 %** |

Parte de los 20 minutos de «comprobar requisitos» que debería contar como comprobación mecánica automatizada para llegar al 70 %:

| Escenario | Parte necesaria |
|---|---|
| A | **10 %** (2 de 20 minutos) |
| B | **35 %** (7 de 20 minutos) |

## 4. Lectura

- Sin ninguna comprobación de requisitos, ni siquiera el escenario más favorable llega al 70 %.
- Que el 70 % sea alcanzable depende de una decisión pendiente en CAT-01: separar el trabajo humano de las comprobaciones mecánicas acordadas. Hoy el motor solo consume faltantes ya calculados y propone revisión humana.
- Los resultados dependen de que los minutos y las frecuencias correspondan a la misma unidad; A4 deja en blanco la columna de frecuencia.

## 5. Preguntas para validar

1. **Elizabeth:** ¿Qué parte de «comprobar requisitos» (20 min) es mecánica y puede contar como automatizada sin sustituir la valoración humana?
2. **Elizabeth:** ¿Se acepta la correspondencia de la sección 2, en particular que los ejercicios solo cuentan como recordatorio?
3. **Melissa:** ¿Son estos minutos por candidatura o por convocatoria? ¿Aceptáis el ahorro de tiempo como definición del 70 %?

## 6. Cómo reproducirlo

```bash
python - <<'PY'
import sys; sys.path.insert(0, "evals/automation")
from ceiling import ceiling, required_partial_share
a4 = {"requirements": 20, "documentation": 15, "information_session": 20, "exercises": 5}
print(ceiling(a4, {"information_session", "documentation", "exercises"}))
print(required_partial_share(a4, {"information_session", "documentation"}, "requirements"))
PY
```

## 7. Límites

Estimaciones declaradas, no medidas. Sin aprobación del cliente. No acredita ahorro en producción ni sustituye el medidor (`run_metrics.py`). No contiene datos personales.
