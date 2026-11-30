# KAN-226 — Published courses on PostgreSQL / Cursos publicados en PostgreSQL

Updates the validation limits of [KAN-226-public-catalog-boundaries.md](KAN-226-public-catalog-boundaries.md), which recorded the PostgreSQL cases and migration `0018` as not run. Contract and rules stay in that file.

Actualiza los límites de validación de [KAN-226-public-catalog-boundaries.md](KAN-226-public-catalog-boundaries.md), donde los casos PostgreSQL y la migración `0018` constaban sin ejecutar. El contrato y las reglas siguen en ese archivo.

## Evidence / Evidencia — 28/11/2026

Branch based on `dev@a8fd47c`. Disposable PostgreSQL 16 with pgvector, synthetic data only, Windows, Python 3.13. / Rama sobre `dev@a8fd47c`. PostgreSQL 16 desechable con pgvector, solo datos sintéticos.

| Check, from `api/` / Comprobación | Result / Resultado |
|---|---|
| `pytest tests/test_catalog_publication*.py tests/test_public_catalog*.py tests/test_public_routes_auth.py tests/test_manual_intake.py tests/test_contract.py` | 114 passed |
| New `test_catalog_publication_migration.py` (included above): `0017 → 0018 → 0017` with synthetic rows; it then removes them and restores `head` / Nueva prueba: ese recorrido con filas sintéticas; después las borra y vuelve a `head` | Existing open and closed calls become `published`; a later call is `draft`, version 1; downgrade removes both columns / Las existentes quedan publicadas; una posterior es borrador; el downgrade quita las columnas |
| Injected fault: remove the `UPDATE` in `0018` / Fallo inyectado: quitar el `UPDATE` | The migration test failed (`draft` instead of `published`); reverted / La prueba falló; revertido |
| `alembic heads` · `alembic check` | One head `0025_merge_staff_history_head`; no new upgrade operations / Una cabecera; sin divergencias |
| `ruff check . --select E4,E7,E9,F` (0.17.6; CI pins 0.17.5) | passed |

The browser journey `e2e/public-catalog.mjs` was not run locally; CI runs it. No migration ran on a shared database. / El recorrido de navegador no se ejecutó en local; lo ejecuta CI. No se migró ninguna base compartida.

## Open points / Puntos abiertos

- The downgrade drops editorial state: older code would show drafts. It needs a human decision and a backup before any real rollback. / El downgrade borra el estado editorial: el código anterior mostraría borradores. Requiere decisión humana y respaldo.
- Minimum public fields and editorial acceptance belong to KAN-224. / Los campos mínimos y la aceptación editorial son de KAN-224.
- Cross-review pending. Jira KAN-226 names Yohanna, who also implemented the original stack (its report requested Anas); Yohanna can review this new test and evidence, but that is not an independent review of the original code. / Revisión cruzada pendiente. Jira nombra a Yohanna, que también implementó el stack original (su informe pedía a Anas); puede revisar esta prueba y evidencia, pero no es una revisión independiente del código original.
