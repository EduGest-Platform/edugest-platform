# KAN-79 — Datos de la cohorte de destino de la demo / Demo target cohort fixtures

## ES

**Por qué.** La auditoría de staging del 28/11/2026 no pudo seguir a una misma persona hasta el aula. Quien se admite desde la convocatoria de IA entra en `COH-IA-2027A`, que no tenía docente, árbol de competencias ni actividades.

**Qué hace.** Con `GISTAR_DEMO_CHAIN=true`, al arrancar:

- asigna a `docente@gistar.example` el rol docente en esa cohorte;
- le asigna el árbol de competencias publicado de `P-IA`;
- crea una actividad publicada, con rúbrica y plazo el 18/12/2026;
- hace lo mismo en la cohorte de Data (`COH-DATA-2027A`);
- si faltan, crea dos cuentas de personal sintéticas (Selección Data y una con Captación y Selección) con la contraseña de personal de la demo;
- añade requisitos inventados a las dos convocatorias abiertas que no tengan ninguno.

**Alcance del rol, para aceptación de la PO.** Con el diseño de permisos actual, el rol docente de una cohorte vale también para acciones de preselección y excepciones de requisitos de la convocatoria que la alimenta. Al activar esta opción, la cuenta docente de demo las obtiene sobre la convocatoria abierta de IA.

**Límites.** Apagado por defecto; se ignora en producción. Solo crea lo que falta: no modifica filas ni devuelve un rol revocado. Si la cuenta docente está inactiva, no hace nada. Sin migración ni cambio de contrato.

**Efecto al fusionar.** `render.staging.yaml` lo activa en staging, que se despliega solo tras el CI. Puede hacer falta sincronizar el Blueprint en Render. No se ha comprobado en staging.

**No incluye.** Asistencia de esas cohortes (empiezan el 01/02/2027), ni una pantalla para crear actividades.

## EN

**Why.** The 2026-11-28 staging audit could not follow one person into the classroom. Whoever is admitted from the AI call joins `COH-IA-2027A`, which had no teacher, competency tree or activity.

**What it does.** With `GISTAR_DEMO_CHAIN=true`, at startup it gives `docente@gistar.example` the teacher role on that cohort, pins the published `P-IA` competency tree and creates one published activity with a rubric, due 2026-12-18. It does the same for the Data cohort, creates two synthetic staff accounts when missing (Data selection, and one holding recruitment and selection) with the demo staff password, and adds invented requirements to either open call that has none.

**Reach of the role, for PO acceptance.** Under the current permission design, a cohort teacher role also covers preselection and requirement-exception actions on the call that feeds the cohort. Turning this on gives the demo teacher account those actions on the open AI call.

**Limits.** Off by default and ignored in production. It only creates what is missing: it never edits rows or restores a revoked role, and does nothing for an inactive teacher account. No migration or contract change.

**Effect on merge.** `render.staging.yaml` turns it on for staging, which deploys after CI passes. The Render Blueprint may need a sync. Not verified on staging.

**Out of scope.** Attendance for these cohorts (they start 2027-02-01) and a screen to create activities.
