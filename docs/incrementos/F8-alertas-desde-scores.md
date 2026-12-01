# Incremento F8 · De scores offline a alertas revisables (KAN-66)

**Fecha:** 2026-12-01 · **Estado:** PROPUESTO, sin commit ni PR · **Alcance:** API (módulo `risk` y un script). Sin cambios de contrato, modelos ni migraciones. No toca el frontend ni el panel de baja del incremento F7.

**EN summary:** KAN-180 scores synthetic fixtures offline, and the teacher review (KAN-171) only works with preloaded alerts. This adds the missing step: a validated, idempotent, all-or-nothing import of `scores.json` into `risk_alert`. The fixture→database enrollment link is an explicit input and is never guessed.

## Estado de los KAN

| KAN | Estado | Qué cubre este incremento |
|---|---|---|
| KAN-66 · Alertas e intervención humana | Idea | **Parcial:** el almacenamiento de alertas a partir de scores. Sigue pendiente la decisión de la PO (generar o aceptar precargadas) y el adaptador que da el mapeo |
| KAN-65 · Modelo de riesgo | En curso | Nada: faltan las señales de entregas y la revisión de datos y ética de Elizabeth |
| KAN-58 / KAN-187 · Panel docente y pruebas | Idea / Pruebas | Nada: validación funcional de indicadores |
| KAN-180 · Scoring offline | Finalizada | Es la entrada de este incremento |

## Qué añade

- `api/app/modules/risk/ingest.py` · `store_alerts()`: valida el fichero y cada fila, y crea las alertas que faltan.
  - Exige `synthetic_only`, `human_review_only` y `validated_for_people = false`, un `model_hash` de 64 hex y la misma huella en todas las filas.
  - Solo acepta identificadores sintéticos y personas sintéticas con matrícula `activa`.
  - Una fila sin mapeo detiene todo: nada se adivina y nada se guarda a medias.
  - Es idempotente (clave `enrollment + model_hash + cutoff`). Repetirlo no cambia nada ni reinicia una revisión. Si la evidencia ya existe con otros valores, se rechaza: no se edita en el sitio.
  - Los valores se normalizan a la precisión de sus columnas antes de guardarlos y compararlos. Si el JSON o la estructura de sus filas y señales son inválidos, se rechaza el fichero completo.
  - Una señal ausente queda como dato desconocido, nunca como cero.
  - Deja un evento de auditoría `risk.alerts_imported` con recuentos y huella, sin datos personales.
- `api/scripts/import_risk_alerts.py`: `--dry-run`, `--list-enrollments COHORTE` (ayuda a escribir el mapeo) y mensajes claros de error.
- `api/tests/test_risk_ingest.py`: pruebas con PostgreSQL, incluidas la reimportación con valores redondeados, la validación del fichero y la lectura de las alertas por el docente vía API.

**EN:** Values are normalized to the database column scale before insertion and comparison. Invalid JSON, rows or signal structures cause the entire import to be rejected.

## Qué NO hace

- No calcula riesgo, no decide nada y no cambia matrículas.
- No inventa el vínculo entre las personas del fixture de ML y las del producto. Hasta que exista el adaptador (KAN-173) o la PO acepte alertas precargadas, el panel del docente seguirá vacío.

## Uso local

```bash
cd api
python -m scripts.import_risk_alerts --list-enrollments COH-IA
python -m scripts.import_risk_alerts --scores ../ml/artifacts/demo/scores.json --mapping mapping.json --model-version synthetic-baseline-v1 --dry-run
```

## Evidencia ejecutada (2026-12-01, sandbox, PostgreSQL 16 + pgvector)

| Comprobación | Resultado |
|---|---|
| `pytest tests/test_risk_ingest.py tests/test_risk_review.py tests/test_risk_evidence_models.py` | 41/41 OK |
| `ruff check` (E4,E7,E9,F) sobre los ficheros nuevos | OK |
| Suite completa de la API | NOT_RUN en este sandbox (se interrumpió por tiempo) |
| Contrato, E2E en navegador | NOT_RUN (no hay cambios de contrato ni de UI) |

## Pendiente (PO)

1. ¿Se generan alertas desde el modelo o se aceptan las precargadas para el MVP (KAN-66)?
2. Adaptador KAN-173 que produzca fixtures a partir de asistencia y competencias reales del producto, junto con el mapeo.
3. Revisión de datos y ética de Elizabeth antes de usar señales de entregas (KAN-65).
