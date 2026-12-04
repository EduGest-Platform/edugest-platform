# Synthetic dropout experiments / Experimentos sintéticos de abandono

## KAN-159 — local MLflow tracking / tracking MLflow local

ES: instalar `ml/requirements-tracking.txt` para la serie completa. Tras train/evaluate/score/model_card: `python -m ml.dropout.tracking --artifacts ml/artifacts/demo --store ml/artifacts/tracking`. Crea una BD SQLite y artefactos locales; rechaza URIs remotas incluso localhost. Registra métricas, soporte, hashes, semilla, versión y un modelo JSON de flavor propio, sin pyfunc/servidor ni promoción. MLflow 3.1.1 coincide con el contenedor de demo; skinny, SQLAlchemy y Alembic se aíslan del entorno API. No modifica el MLflow compartido, cuentas, datos de producto ni roles.

EN: tracking/registry URIs are explicitly local SQLite; artifact/model sources use explicit local file URIs, never implicit global tracking configuration. Successful identical artifact sets reuse a finished run and registry version. A single-writer file lock rejects concurrent writers; inspect a stale lock before manually removing it. Failures mark the run FAILED and release resources; a partial failed run/version may require inspection, not automatic deletion. Undefined metrics remain in JSON rather than invented numeric logs. No stage/alias promotion occurs. Custom JSON artifacts use our offline predictor; they are not a serving/pyfunc flavor. SQLite pools are explicitly closed through an adapter for pinned MLflow 3.1.1 to permit Windows cleanup. The tests exercise actual SQLite tracking, registry retrieval, artifact download, retry reuse and injected failure cleanup.

## KAN-180 / KAN-189 — offline scoring and model card / scoring offline y ficha

[Model card for the synthetic baseline / Ficha del modelo sintético](../docs/reports/KAN-210-dropout-model-card.md). Snapshot generated on 2 December 2026 from `dev@49407e4`, with Python 3.12 and the pinned dependencies in `ml/requirements.txt`. / Ficha generada el 2 de diciembre de 2026 desde `dev@49407e4`, con Python 3.12 y las dependencias fijadas en `ml/requirements.txt`.

From the repository root, with those dependencies installed / Desde la raíz del repositorio, con esas dependencias instaladas:

```sh
python -m ml.dropout.train --out ml/artifacts/demo --seed 42 --people 300
python -m ml.dropout.evaluate --artifacts ml/artifacts/demo
python -m ml.dropout.model_card --artifacts ml/artifacts/demo
```

ES: tras train/evaluate, ejecutar `python -m ml.dropout.score --artifacts ml/artifacts/demo` y `python -m ml.dropout.model_card --artifacts ml/artifacts/demo`. Genera scores sintéticos con abstención y ficha ES/EN desde los hashes/métricas reales del ensayo. La población activa es metadata conocida al corte, no una feature ni una lectura del estado final. Se abstiene con contexto desconocido/inactivo, menos de 3 días equivalentes, asistencia desconocida >.5 o sin umbral de validación. Son límites técnicos propuestos, no una política PO aceptada. Las señales son valores observados, no atribuciones causales; un score bajo no demuestra ausencia de riesgo.

EN: commands above write local `scores.json` and `model-card.md`, bound to dataset/model/evaluation hashes. Only synthetic test-period fixtures are scored. The optional KAN-66 import below maps those results to synthetic demo enrollments; there is no real learner scoring. All outputs retain synthetic-only/human-review/not-validated flags. No server, role grant, automatic intervention or model promotion. The JSON prototype is not a production model. The generated card records seed, environment, target proposal, observed results/coverage, missingness location and responsible reviewers; no approval is fabricated.

## KAN-65 — señales de entregas en el modelo sintético

El modelo sintético v2 incorpora dos fracciones sobre actividades publicadas con plazo vencido en los últimos 14 días: primer envío conocido después del plazo y ausencia de un envío conocido al corte. Las publicaciones futuras y los envíos registrados después del corte quedan fuera. Sin actividades elegibles, ambas fracciones quedan sin dato. Regenera los artefactos para comparar v2 con otros ensayos.

La salida conserva el instante UTC en `cutoff_at` y expone la fecha UTC en `cutoff` para el importador de [#369](https://github.com/EduGest-Platform/edugest-platform/pull/369). En la demo, prepara un lote con las observaciones que quieras revisar y asigna explícitamente sus identificadores sintéticos a matrículas sintéticas activas. La visibilidad y el acceso a la revisión desde Analítica del grupo corresponden a [#371](https://github.com/EduGest-Platform/edugest-platform/pull/371).

La revisión de datos y ética de Elizabeth, la aceptación del umbral experimental y la validación funcional de KAN-187 quedan pendientes de sus responsables.

### Scheduled synthetic scoring / Scoring sintético programado

ES — El [workflow de abandono sintético](../.github/workflows/synthetic-dropout-scoring.yml) está programado los lunes a las 05:23 UTC en la rama por defecto y también admite ejecución manual. Entrena, evalúa y puntúa datos de prueba sintéticos; registra métricas y una versión JSON sin promoción en **MLflow local al runner**. La base SQLite y los datos por observación no se publican ni se envían a un servidor MLflow compartido.

En el mismo run se empareja explícitamente **una señal experimental** con una matrícula sintética de una base PostgreSQL nueva y desechable. El importador comprueba que repetir el lote no duplica la alerta. Chromium abre **Analítica del grupo → Revisar alertas**, registra una nota de apoyo y cierra la alerta; PostgreSQL confirma ambas intervenciones y que la matrícula sigue activa. No se toca staging ni se automatizan decisiones sobre personas.

Para ver el resultado: abre el run en **Actions → Synthetic dropout scoring**. El resumen incluye ID del run de MLflow, versión del modelo y recuentos por cohorte. El artefacto `synthetic-dropout-evidence-…` conserva 14 días el resumen, la evaluación agregada, la ficha del modelo y las dos capturas de EduGest. No contiene scores individuales, credenciales ni un registro MLflow persistente remoto. El umbral sigue pendiente de aceptación y los resultados no validan predicción sobre personas.

EN — The Monday/manual workflow trains, evaluates and scores a synthetic holdout, registers the experiment and an unpromoted JSON model in runner-local MLflow, and imports one explicitly mapped synthetic signal into disposable PostgreSQL. Chromium verifies teacher support and closure without changing enrollment. The Actions summary and 14-day evidence bundle show aggregate results, local tracking provenance and synthetic screenshots; no individual scores, remote tracking or staging writes.

## KAN-179 / KAN-198 — evaluation / evaluación

ES: después de entrenar, ejecutar `python -m ml.dropout.evaluate --artifacts ml/artifacts/demo`. Produce `evaluation.json` y `evaluation.csv` con soporte, prevalencia, matriz de confusión, precisión/recall/F1, PR-AUC, Brier y bins de calibración. Cero soporte o métricas indefinidas se registran como null. La regla 3/6 informa cobertura y se abstiene con medias jornadas; su resultado binario no se presenta como probabilidad calibrada. Comparar soportes/cobertura antes de comparar filas. Los agregados describen snapshots correlacionados dentro de persona, no observaciones independientes ni intervalos de confianza.

EN: the same command writes a reproducible ML-only evaluation table for validation/test. Training data never fit preprocessing on those periods. An experimental 25% review-capacity budget chooses the logistic threshold by F1 on validation only (highest-threshold tie break), never test labels. The shared threshold is also reported for Dummy; its alert fraction may exceed the proposed budget. One-class validation leaves threshold unset and any .5 diagnostic classification is labelled fallback, not a support policy. A threshold above 1 means no selected alerts. Hash checks bind dataset/model/evaluation. No synthetic metric establishes real calibration, fairness or intervention readiness; target/window/capacity and threshold still need Abdur/Elizabeth acceptance. This is the ML portion of KAN-198, not RAG/70% evaluation.

## ES

Responsable de tareas: Abdur. Cambios preparados con asistencia de Codex por Yohanna, sin reasignar Jira ni atribuir autoría a Abdur. Revisión técnica: David; definición de objetivo, esquema y aceptación: Elizabeth con Abdur. Solo prevención de abandono; nada de RAG ni decisiones sobre personas.

KAN-138 implementa un experimento **offline y sintético**, basado en la propuesta KAN-114, no una definición de abandono aprobada. La etiqueta es baja voluntaria confirmada en 14 días, no ausencia ni silencio. Casos sin seguimiento suficiente se censuran; casos ya retirados al corte no entrenan. La generación incluye una causa latente sintética compartida, ruido independiente para el resultado y la actividad, y eventos repetidos por persona. Esto facilita patrones artificiales: cualquier métrica puede estar inflada y no acredita validez real ni equidad.

Los datos académicos son un contrato de fixtures separado: no existen adaptadores a EDU-02/04, historia de rúbricas ni seed unificado del producto. KAN-173 queda pendiente. No se añaden columnas ni requisitos reales a PostgreSQL. Las competencias producen agregados, no columnas fijas por código. La señal ilustrativa 3/6 cuenta sesiones registradas, excluye pendientes y se abstiene si hay medias jornadas en la ventana, cuya equivalencia sigue pendiente.

Features: ventana de 14 días con eventos ocurridos y conocidos al corte; denominador cero produce null. Imputación/escalado se ajustan solo con entrenamiento. Personas y cohortes no cruzan particiones, y los horizontes de entrenamiento terminan antes del siguiente periodo. IDs, etiqueta, notas y estado final nunca entran al estimador. El baseline compara DummyClassifier y LogisticRegression; el artefacto JSON conserva parámetros numéricos, hashes, semilla y versiones, sin pickle ejecutable.

Dependencias aisladas en `ml/requirements.txt`: numpy/scipy/scikit-learn para el baseline solicitado y joblib/threadpoolctl como dependencias transitivas fijadas. No se añaden a la API ni se cambian sus imágenes. CI `dropout` verifica el experimento; pasar CI no valida el modelo ni cierra Jira. No subir artefactos entrenados, registros ni secretos al repo.

```powershell
python -m venv .venv-ml
.venv-ml/Scripts/python -m pip install -r ml/requirements-tracking.txt
.venv-ml/Scripts/python -m unittest discover -s ml/dropout/tests -v
.venv-ml/Scripts/python -m ml.dropout.train --out ml/artifacts/demo --seed 42 --people 300
```

En Linux: usar `.venv-ml/bin/python`. La ruta de salida es local e ignorada. Modelo no publicado, ni servidor ni datos reales. Las fechas, ventanas, umbrales y política de datos insuficientes de KAN-114 siguen pendientes de aceptación antes de cualquier uso funcional.

Solo baseline / baseline only: install `ml/requirements.txt` and run `unittest discover -s ml/dropout/tests -p test_data_train.py`; full discovery includes MLflow integration tests and needs the tracking dependencies / la suite completa incluye MLflow y necesita esas dependencias.

## EN

Task owner remains Abdur; changes prepared by Yohanna with Codex assistance, without Jira reassignment or impersonating authorship. David reviews methodology; Abdur/Elizabeth own target/schema acceptance. This is offline synthetic-only dropout work, never RAG or automated decisions about people.

The proposed 14-day confirmed-voluntary-withdrawal target is not an accepted client definition. Incomplete follow-up is censored; already withdrawn cases are outside the active population. Independent outcome noise and a shared synthetic latent cause are used, not a feature threshold masquerading as a label. Artificial correlations can inflate every metric: neither real-world validity nor fairness is established.

Academic fixtures are separate from the product schema: no EDU-02/04 adapter, historical rubric lifecycle or unified seed is delivered; KAN-173 remains pending. Competencies are aggregated dynamically. The illustrative 3/6 rule counts registered sessions and excludes unknowns; half-day parity remains unresolved, so that signal abstains when half-days occur in its window.

Only as-of observations enter 14-day features; zero exposure is null. Training-only preprocessing, person/cohort-disjoint temporal splits and horizon gaps guard leakage. Metadata/IDs, labels, notes and final state are excluded from estimator features. Dummy and logistic baselines use isolated pinned scientific dependencies, not API dependencies. JSON stores numeric parameters, seed, hashes and versions without executable pickle. See [SimpleImputer](https://scikit-learn.org/stable/modules/generated/sklearn.impute.SimpleImputer.html) and [LogisticRegression](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LogisticRegression.html).

Commands above use Windows paths; use `.venv-ml/bin/python` on Linux. Local generated artifacts stay ignored. CI verifies a demonstration pipeline only. No deployment, real data, task-completion claim or target/threshold acceptance. KAN-114 decisions remain pending before functional use.
