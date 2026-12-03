# KAN-139 · Techo teórico del 70 % con los tiempos declarados por la Fundación

**Fecha / Date:** 2026-12-03 · **Estado / Status:** PROPUESTO; aritmética, no medición · **Revisión pedida / Review requested:** Elizabeth (catálogo y correspondencias), Melissa (unidad y aceptación)

**EN summary:** A4-based sensitivity scenarios return 58.3% and 66.7% under an illustrative 60-minute baseline with one occurrence per activity. Both optimistically count all declared documentation-request and session-convening/reminder minutes as follow-up or reminder minutes; scenario A also counts the exercise-correction estimate. These are scenario ceilings, not measured savings or an approved catalogue. The actual eligible minute splits and frequencies are unknown.

## 1. Qué responde y qué no

Responde: dado un conjunto de tareas que la plataforma podría automatizar, ¿cuál es el porcentaje máximo de tiempo manual que podría cubrir? No responde: cuánto ahorra hoy la plataforma, si las tareas se ejecutan de verdad ni si la Fundación acepta la fórmula (`client_approval` sigue en `PENDING`).

La función es `evals/automation/ceiling.py` (`ceiling` y `required_partial_share`). No incluye catálogo por defecto: los minutos siempre son explícitos y por ocurrencia.

## 2. Datos de entrada

Minutos indicativos del cuestionario A4 (04/11/2026). Para reproducir la sensibilidad se supone una ocurrencia de cada actividad por candidatura. A4 no confirma esa frecuencia ni que todas las actividades de la tabla tengan el mismo alcance que la acción del motor:

| Tipo técnico | Actividad A4 | Min | Correspondencia en el catálogo |
|---|---|---|---|
| `requirements` | Comprobar requisitos | 20 | CAT-01: revisión humana; el motor no valida requisitos |
| `documentation` | Pedir información o documentos que faltan | 15 | CAT-03: solo el seguimiento. No se conoce su reparto de minutos frente a la petición inicial |
| `information_session` | Convocar o recordar una sesión | 20 | CAT-04: solo el recordatorio. No se conoce su reparto de minutos frente a convocar u organizar la sesión |
| `exercises` | Revisar o corregir ejercicios | 5 | CAT-05: solo recordatorio; **no** corrige |

Base ilustrativa de los dos escenarios: 60 minutos con una ocurrencia de cada actividad. No aplicar esta suma por defecto a cada candidatura real. Quedan fuera por diseño: entrevistas (5–10), registrar valoraciones (30) y comunicar el resultado (45–60), porque no son tipos permitidos de la preselección y no tienen equivalente en el motor (el tipo `response` es la revisión del silencio, CAT-06, no la comunicación del resultado).

## 3. Resultados

Ambos escenarios atribuyen, de forma optimista, los 15 minutos de petición documental al seguimiento y los 20 minutos de convocatoria/recordatorio al recordatorio. B solo retira los cinco minutos de ejercicios; no corrige esos otros dos supuestos.

| Escenario | Minutos potencialmente automatizables en el supuesto | Techo del escenario |
|---|---|---|
| A. Recordatorios y seguimiento, contando el tiempo de A4 en ejercicios | `information_session`, `documentation`, `exercises` | **66,7 %** |
| B. Sin imputar los minutos de corrección de ejercicios | `information_session`, `documentation` | **58,3 %** |

Parte de los 20 minutos de «comprobar requisitos» que debería contar como comprobación mecánica automatizada para llegar al 70 %:

| Escenario | Parte necesaria |
|---|---|
| A | **10 %** (2 de 20 minutos) |
| B | **35 %** (7 de 20 minutos) |

## 4. Lectura

- Con el denominador fijo de 60 minutos, el 70 % equivale a 42 minutos. En B faltan 7. Por cada minuto de esos 35 que resulte corresponder a trabajo humano (petición inicial o convocatoria, por ejemplo), la brecha crece un minuto. Si cambia el denominador o la frecuencia, hay que recalcular.
- Que el 70 % sea alcanzable depende de una decisión pendiente en CAT-01: separar el trabajo humano de las comprobaciones mecánicas acordadas. Hoy el motor solo consume faltantes ya calculados y propone revisión humana.
- Los resultados dependen de que los minutos y las frecuencias correspondan a la misma unidad; A4 deja en blanco la columna de frecuencia.

## 5. Preguntas para validar

1. **Elizabeth:** ¿Qué parte de «comprobar requisitos» (20 min) es mecánica y puede contar como automatizada sin sustituir la valoración humana?
2. **Elizabeth:** ¿Qué parte del tiempo declarado corresponde solo al seguimiento documental y solo al recordatorio de sesión? ¿Hay minutos propios para recordar ejercicios, separados de corregirlos?
3. **Melissa:** ¿La unidad es candidatura, lote o convocatoria? ¿Cuántas ocurrencias reales tiene cada actividad y qué medida se usará para validar el 70 %?

## 6. Cómo reproducirlo

```bash
python - <<'PY'
import sys; sys.path.insert(0, "evals/automation")
from ceiling import ceiling, required_partial_share
a4 = {"requirements": 20, "documentation": 15, "information_session": 20, "exercises": 5}
follow_up = {"information_session", "documentation"}
for label, types in (("A", follow_up | {"exercises"}), ("B", follow_up)):
    bound = ceiling(a4, types)
    share = required_partial_share(a4, types, "requirements")
    gap = share * a4["requirements"]
    print(f"{label}: {bound:.1f}%; brecha {gap:g} min; {share:.0%} de requisitos")
PY
```

## 7. Límites

Estimaciones declaradas, no medidas. Sin aprobación del cliente. No acredita ahorro en producción ni sustituye el medidor (`run_metrics.py`). No contiene datos personales.
