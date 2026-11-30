# KAN-277 — PR #278 integration / Integración

## ES — 30/11/2026

Se incorpora `dev` (`4582c8f`) al PR de correo. La resolución de permisos conserva tanto `email.send` como `admissions.withdraw` para docentes dentro de su ámbito. Una regresión comprueba ambos permisos y deniega una cohorte ajena.

La revisión `0031_merge_email_withdrawal` une `0030_merge_email_zoom` y `0027_merge_withdrawal_zoom` sin reescribir migraciones existentes. OpenAPI y el cliente TypeScript se regeneran desde la API combinada.

VERIFIED_RUNNING: 137 pruebas Python sin PostgreSQL (correo e historial de Alembic), Ruff de archivos modificados, única cabecera Alembic, frescura documental del esquema, TypeScript, 190 pruebas web y build. Sin marcadores de conflicto ni errores de espacios.

CODE_PRESENT_NOT_RUN: upgrade, downgrade y drift contra PostgreSQL y E2E de recuperación en este resultado combinado. Docker deniega acceso al motor local. La evidencia histórica del PR no se presenta como una ejecución nueva. El E2E continúa incluido en CI con entrega desactivada. No se envían correos, activan servicios ni fusiona el PR; la aprobación debe renovarla la persona revisora.

## EN — 2026-11-30

Merge `dev` (`4582c8f`) into the email PR. Preserve both scoped teacher email and admission-withdrawal permissions; add a regression for the allowed cohort and a foreign cohort. Join the email and withdrawal migration heads with a new no-op merge revision, preserving existing history. Regenerate OpenAPI and the TypeScript client from the combined application.

VERIFIED_RUNNING: 137 offline Python email/Alembic tests, Ruff for edited files, a single Alembic head, schema-reference freshness, TypeScript, 190 web tests and production build. Diff checks pass and conflict markers are removed.

CODE_PRESENT_NOT_RUN: PostgreSQL upgrade/downgrade/drift and recovery E2E on this combined tree. Local Docker access is denied. Historical PR evidence is not a fresh execution. The recovery E2E remains in CI with delivery disabled. No mail is sent, services enabled or PR merged. Human re-review remains required.
