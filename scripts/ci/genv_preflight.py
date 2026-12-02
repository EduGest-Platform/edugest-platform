"""G-ENV preflight for the Render blueprints and the deployed demo origins (KAN-73, KAN-102).

Two read-only modes:

* ``static``: checks ``render.yaml`` and ``render.staging.yaml`` against the demo security gate.
* ``probe``: sends GET requests to an authorised HTTPS web/API origin and compares status and headers.

The report only contains check ids, PASS/FAIL and short reasons. It never prints environment values,
secrets, response bodies or cookies. It does NOT open the G-ENV gate: operator-only controls stay
``MANUAL_PENDING`` and the overall status is always ``G_ENV_NOT_OPENED``.
"""

import argparse
import http.client
import json
import re
import ssl
import sys
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

PASS, FAIL, MANUAL_PENDING = "PASS", "FAIL", "MANUAL_PENDING"
OVERALL_STATUS = "G_ENV_NOT_OPENED"

SECRET_KEY_PATTERN = re.compile(r"PASSWORD|TOKEN|SECRET|API_KEY|DATABASE_URL", re.IGNORECASE)
EXPECTED_ENVIRONMENT = {"production": "production", "staging": "staging"}
REQUIRED_WEB_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
}
DEMO_ONLY_FLAGS = ("GISTAR_DEMO_ROLE_SWITCH", "GISTAR_DEMO_CHAIN")
GENERATED_PASSWORD_KEYS = ("GISTAR_DEMO_PASSWORD", "GISTAR_DEMO_LEARNER_PASSWORD")
MANUAL_CONTROLS = (
    ("manual.secrets-distinct-per-environment", "Operator confirms distinct, rotated secrets in the Render dashboard"),
    ("manual.cors-exact-origin", "Operator confirms GISTAR_CORS_ORIGINS holds the exact public web origin"),
    ("manual.synthetic-data-only", "Operator confirms the dataset and demo accounts are synthetic"),
    ("manual.rbac-smoke", "Synthetic positive/negative role smoke (401/403/404) run by an authorised person"),
    ("manual.retention-accepted", "Product accepts the effective retention periods (KAN-73)"),
)


@dataclass(frozen=True)
class Check:
    check_id: str
    status: str
    reason: str

    def as_dict(self) -> dict:
        return {"id": self.check_id, "status": self.status, "reason": self.reason}


def _check(check_id: str, passed: bool, reason_if_failed: str) -> Check:
    return Check(check_id, PASS if passed else FAIL, "" if passed else reason_if_failed)


def _services_by_name(blueprint: dict) -> dict:
    return {service["name"]: service for service in blueprint.get("services", [])}


def _env_vars(service: dict) -> dict:
    return {entry["key"]: entry for entry in service.get("envVars", [])}


def _api_service(blueprint: dict) -> dict:
    return next(s for s in blueprint["services"] if s.get("runtime") == "docker")


def _web_service(blueprint: dict) -> dict:
    return next(s for s in blueprint["services"] if s.get("runtime") == "static")


def check_blueprint(label: str, blueprint: dict, expected_environment: str) -> list[Check]:
    """Static controls for one blueprint. ``label`` is ``production`` or ``staging``."""
    api, web = _api_service(blueprint), _web_service(blueprint)
    api_env, database = _env_vars(api), blueprint["databases"][0]
    checks = []

    environment = api_env.get("GISTAR_ENVIRONMENT", {}).get("value")
    checks.append(_check(f"{label}.environment-name", environment == EXPECTED_ENVIRONMENT[expected_environment],
                         f"GISTAR_ENVIRONMENT must be {expected_environment!r}, never local"))

    literal_secrets = sorted({
        entry["key"]
        for service in blueprint["services"]
        for entry in service.get("envVars", [])
        if SECRET_KEY_PATTERN.search(entry["key"]) and "value" in entry
    })
    checks.append(_check(f"{label}.no-literal-secrets", not literal_secrets,
                         f"secret-like keys with a literal value: {', '.join(literal_secrets)}"))

    ungenerated = [key for key in GENERATED_PASSWORD_KEYS if key in api_env and api_env[key].get("generateValue") is not True]
    checks.append(_check(f"{label}.generated-demo-passwords", "GISTAR_DEMO_PASSWORD" in api_env and not ungenerated,
                         "demo passwords must be generateValue: true and GISTAR_DEMO_PASSWORD must exist"))

    cors = api_env.get("GISTAR_CORS_ORIGINS", {})
    checks.append(_check(f"{label}.cors-set-in-dashboard", cors.get("sync") is False and "value" not in cors,
                         "GISTAR_CORS_ORIGINS must be sync: false with no literal value (exact origin set by the operator)"))

    checks.append(_check(f"{label}.proxy-hops", api_env.get("GISTAR_TRUSTED_PROXY_HOPS", {}).get("value") == "1",
                         "GISTAR_TRUSTED_PROXY_HOPS must be \"1\" behind Render's proxy"))

    checks.append(_check(f"{label}.database-private", database.get("ipAllowList") == []
                         and str(database.get("postgresMajorVersion")) == "16",
                         "database needs ipAllowList: [] (internal network only) and PostgreSQL 16"))
    database_urls = [entry for entry in api.get("envVars", []) if entry["key"] == "DATABASE_URL"]
    # The entrypoint converts DATABASE_URL only when GISTAR_DATABASE_URL is unset or empty.
    checks.append(_check(
        f"{label}.database-binding",
        "GISTAR_DATABASE_URL" not in api_env and len(database_urls) == 1 and database_urls[0] == {
            "key": "DATABASE_URL",
            "fromDatabase": {"name": database["name"], "property": "connectionString"},
        },
        "API DATABASE_URL must use this blueprint's own database without a GISTAR_DATABASE_URL override",
    ))

    headers = {h["name"]: h["value"] for h in web.get("headers", []) if h.get("path") == "/*"}
    missing = [name for name, value in REQUIRED_WEB_HEADERS.items() if headers.get(name) != value]
    checks.append(_check(f"{label}.web-headers", not missing, f"static web headers missing or different: {', '.join(missing)}"))
    checks.append(_check(f"{label}.csp-not-activated", "Content-Security-Policy" not in headers,
                         "CSP needs a separate change with a linked Product decision (KAN-73)"))

    if expected_environment == "production":
        checks.append(_check("production.demo-flags-off", not any(flag in api_env for flag in DEMO_ONLY_FLAGS),
                             f"production must not set {', '.join(DEMO_ONLY_FLAGS)}"))
        checks.append(_check("production.auto-deploy-off", all(s.get("autoDeployTrigger") == "off" for s in blueprint["services"]),
                             "production services must keep autoDeployTrigger: \"off\" (ADR-0008)"))
    else:
        checks.append(_check("staging.deploys-dev-after-checks",
                             all(s.get("branch") == "dev" and s.get("autoDeployTrigger") == "checksPass" for s in blueprint["services"]),
                             "staging must follow dev and deploy only after checks pass (PO exception 2026-11-19)"))
    return checks


def check_isolation(production: dict, staging: dict) -> list[Check]:
    """Staging must not share services or database with production."""
    shared_names = set(_services_by_name(production)) & set(_services_by_name(staging))
    return [
        _check("isolation.service-names", not shared_names, f"shared service names: {', '.join(sorted(shared_names))}"),
        _check("isolation.database-names", production["databases"][0]["name"] != staging["databases"][0]["name"],
               "staging needs its own database"),
    ]


def run_static(production: dict, staging: dict) -> list[Check]:
    return (check_blueprint("production", production, "production")
            + check_blueprint("staging", staging, "staging")
            + check_isolation(production, staging))


@dataclass(frozen=True)
class Response:
    status: int | None
    headers: dict  # lower-case names; only the headers listed in OBSERVED_HEADERS are kept
    error: str | None = None


OBSERVED_HEADERS = ("cache-control", "x-content-type-options", "strict-transport-security",
                    "x-frame-options", "referrer-policy", "content-security-policy", "location")


def fetch_https(url: str, timeout: float = 10.0) -> Response:
    """One GET over verified TLS. Redirects are not followed and the body is never read."""
    parts = urlsplit(url)
    if parts.scheme != "https" or not parts.hostname:
        return Response(None, {}, "origin must be an https URL")
    connection = http.client.HTTPSConnection(parts.hostname, parts.port or 443, timeout=timeout,
                                             context=ssl.create_default_context())
    try:
        connection.request("GET", parts.path or "/", headers={"User-Agent": "edugest-genv-preflight"})
        reply = connection.getresponse()
        kept = {name: reply.getheader(name) for name in OBSERVED_HEADERS if reply.getheader(name) is not None}
        return Response(reply.status, kept)
    except (OSError, ssl.SSLError, http.client.HTTPException) as error:
        return Response(None, {}, type(error).__name__)
    finally:
        connection.close()


def _hsts_enabled(value: str) -> bool:
    directives = [part.partition("=") for part in value.split(";")]
    ages = [age.strip() for name, _, age in directives if name.strip().lower() == "max-age"]
    if len(ages) != 1:
        return False
    age = ages[0]
    if len(age) >= 2 and age.startswith('"') and age.endswith('"'):
        age = age[1:-1]
    return re.fullmatch(r"[0-9]+", age) is not None and bool(age.lstrip("0"))


def _route_checks(name: str, response: Response, expected_status: int, required: dict, hsts: bool) -> list[Check]:
    if response.status is None:
        return [Check(f"probe.{name}.reachable", FAIL, f"transport or certificate failure: {response.error}")]
    checks = [_check(f"probe.{name}.status", response.status == expected_status,
                     f"expected {expected_status}, observed {response.status}")]
    for header, value in required.items():
        observed = response.headers.get(header.lower())
        checks.append(_check(f"probe.{name}.{header.lower()}", observed == value, f"expected {header}: {value}"))
    if hsts:
        checks.append(_check(f"probe.{name}.strict-transport-security",
                             _hsts_enabled(response.headers.get("strict-transport-security", "")),
                             "HTTPS origins outside local must send Strict-Transport-Security with a positive max-age"))
    return checks


def run_probe(web_origin: str, api_origin: str, fetch=fetch_https) -> list[Check]:
    """Header/status table from docs/reports/KAN-73-demo-security-gate.md."""
    web, api = web_origin.rstrip("/"), api_origin.rstrip("/")
    nosniff = {"X-Content-Type-Options": "nosniff"}
    return (
        _route_checks("web-root", fetch(web + "/"), 200, REQUIRED_WEB_HEADERS, hsts=True)
        + _route_checks("api-health", fetch(api + "/health"), 200, nosniff, hsts=True)
        + _route_checks("api-calls", fetch(api + "/api/v1/calls"), 200, {**nosniff, "Cache-Control": "no-store"}, hsts=True)
    )


def build_report(mode: str, checks: list[Check]) -> dict:
    manual = [Check(check_id, MANUAL_PENDING, text) for check_id, text in MANUAL_CONTROLS]
    return {
        "schema_version": 1,
        "mode": mode,
        "overall_status": OVERALL_STATUS,
        "automated_result": FAIL if any(c.status == FAIL for c in checks) else PASS,
        "note": "Automated checks never open G-ENV: manual controls need an authorised operator and Product acceptance.",
        "checks": [c.as_dict() for c in checks],
        "manual_controls": [c.as_dict() for c in manual],
    }


def _load_blueprint(path: Path) -> dict:
    import yaml  # PyYAML is installed by the CI job; imported lazily so --help works without it.
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    subcommands = parser.add_subparsers(dest="mode", required=True)
    static = subcommands.add_parser("static", help="check render.yaml and render.staging.yaml")
    static.add_argument("--production", type=Path, default=Path("render.yaml"))
    static.add_argument("--staging", type=Path, default=Path("render.staging.yaml"))
    probe = subcommands.add_parser("probe", help="GET the authorised HTTPS origins (read-only)")
    probe.add_argument("--web-origin", required=True)
    probe.add_argument("--api-origin", required=True)
    probe.add_argument("--out", type=Path, help="write the JSON report here instead of stdout")
    arguments = parser.parse_args(argv)

    try:
        if arguments.mode == "static":
            checks = run_static(_load_blueprint(arguments.production), _load_blueprint(arguments.staging))
        else:
            checks = run_probe(arguments.web_origin, arguments.api_origin)
    except (OSError, KeyError, StopIteration, IndexError, TypeError, ImportError):
        print("Preflight input could not be read as a Render blueprint.", file=sys.stderr)
        return 2

    report = json.dumps(build_report(arguments.mode, checks), indent=2, ensure_ascii=False) + "\n"
    out = getattr(arguments, "out", None)
    if out:
        out.write_text(report, encoding="utf-8", newline="\n")
    else:
        sys.stdout.write(report)
    return 1 if any(c.status == FAIL for c in checks) else 0


if __name__ == "__main__":
    sys.exit(main())
