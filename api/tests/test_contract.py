from pathlib import Path

from app.main import app
from scripts.export_openapi import OUT, render

PUBLIC = {("/api/v1/applications", "post"), ("/api/v1/calls", "get"), ("/api/v1/auth/login", "post"), ("/health", "get")}
PUBLIC |= {('/api/v1/public/courses', 'get'), ('/api/v1/public/courses/{course_id}', 'get')}
# KAN-42: questions of an open course's knowledge check, for anonymous applicants. No personal data, no correct answers.
PUBLIC |= {('/api/v1/public/calls/{call_id}/knowledge-check', 'get'),
           ('/api/v1/public/application-status/requests', 'post'), ('/api/v1/public/application-status/view', 'post')}


def test_committed_contract_matches_api():
    assert Path(OUT).read_text(encoding="utf-8") == render(), "Contrato desactualizado: ejecuta python scripts/export_openapi.py y pnpm gen:api"


def test_private_operations_declare_bearer_security():
    spec = app.openapi()
    for path, ops in spec["paths"].items():
        for method, op in ops.items():
            if (path, method) in PUBLIC:
                continue
            assert op.get("security"), f"{method.upper()} {path} no declara autenticación"
