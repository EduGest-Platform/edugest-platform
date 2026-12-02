# Model card / Ficha del modelo — SYNTHETIC ONLY

**NOT VALIDATED FOR PEOPLE / NO VALIDADO PARA PERSONAS. No deployment or automatic decisions / sin despliegue ni decisiones automáticas.**

Protocol / protocolo: `synthetic-dropout-v2`; seed / semilla: `42`.
Dataset SHA256: `31bac4956ccd49a2ee9f13137ed194507df1d99fbd281e0b55d7d96fad080623`; model SHA256: `a67818c2d826c05cc57468f3f989864b130407451518579db299c5e635f8e028`.
Evaluation SHA256: `789740deaea2a5030e576eeeb280f0310cb77657f3957800866fa4de74e117ba`.
Environment / entorno: `{"numpy": "2.2.6", "python": "3.12.14", "sklearn": "1.7.2"}`.

## EN — intended use and limits

Offline engineering demonstration for Abdur's KAN-138/179/180/189/198 tasks. The proposed target is a human-confirmed voluntary withdrawal within 14 days of an active-enrollment cutoff; client/PO acceptance is pending. No real training, external validity, fairness certification or human intervention policy is established.
Person/cohort-disjoint temporal splits with horizon gaps; train-only imputation/scaling and missing indicators. IDs, sensitive attributes, free notes, labels and final state are excluded from estimator features. Delivery features are 14-day fractions of published overdue-at-cutoff work, based on the first recorded submission, with missing denominators marked unavailable. Synthetic latent causes and sampling can inflate metrics. Snapshots within one person are correlated; these point metrics are not confidence intervals.
Scoring abstains on unknown/inactive population, low exposure, excessive unknown attendance or missing threshold. The technical 3-day/.5-missing limits, 25% review-capacity proposal and target/window require Abdur/Elizabeth approval. Observed signals are not causal model attributions. No model chooses scope, changes enrollment, sanctions or excludes anyone.

## ES — uso y límites

Demostración técnica offline de las tareas ML de Abdur. Etiqueta propuesta: baja voluntaria confirmada por una persona en 14 días desde un corte de matrícula activa; aceptación pendiente. Datos totalmente sintéticos: no hay entrenamiento real, validez externa, certificación de equidad ni política de intervención aprobada.
Personas/cohortes y periodos separados, con margen del horizonte; imputación/escalado solo con entrenamiento y señales de ausencia de datos. IDs, atributos sensibles, notas, etiquetas y estado final no entran al estimador. Causas latentes artificiales pueden inflar métricas; snapshots de una persona están correlacionados y las cifras no son intervalos de confianza.
Abstención con población desconocida/inactiva, poca exposición, mucha asistencia desconocida o sin umbral. Los límites técnicos propuestos (3 días/.5 desconocido), capacidad del 25% y definición de etiqueta requieren aceptación de Abdur/Elizabeth. Las señales de entregas usan fechas de publicación, plazo y primer envío conocido al corte; quedan sin dato si no hay actividades vencidas en los últimos 14 días. Las señales observadas no son explicaciones causales. Sin decidir ámbito, matrícula, sanción o exclusión.

Threshold / umbral: `0.14391631988901468`; chosen on / elegido en: validation; PO accepted / aceptado: false.

## Reproduced results / Resultados reproducidos

| Model / modelo | Split | n | Positives / positivos | Coverage / cobertura | Precision | Recall | F1 | PR-AUC | Brier |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| logistic | validation | 100 | 21 | 1.0 | 0.166667 | 0.190476 | 0.177778 | 0.240203 | 0.183139 |
| dummy | validation | 100 | 21 | 1.0 | undefined | 0.0 | 0.0 | 0.21 | 0.176317 |
| session_rule | validation | 10 | 2 | 0.1 | 0.25 | 0.5 | 0.333333 | undefined | undefined |
| logistic | test | 101 | 13 | 1.0 | 0.095238 | 0.153846 | 0.117647 | 0.176077 | 0.114742 |
| dummy | test | 101 | 13 | 1.0 | undefined | 0.0 | 0.0 | 0.128713 | 0.112578 |
| session_rule | test | 11 | 2 | 0.108911 | 0.0 | 0.0 | 0.0 | undefined | undefined |

The session rule has abstentions and different support; compare coverage before metrics. Calibration bins/missingness are in evaluation.json. / La regla por sesiones tiene abstenciones y soporte distinto; comparar cobertura. Bins de calibración y datos ausentes en evaluation.json.

Task owner / responsable: Abdur. Technical review / revisión: David. Target, data and ethics / aceptación: Elizabeth with Abdur. Prepared with Codex assistance by Yohanna; no acceptance or Jira completion implied.
