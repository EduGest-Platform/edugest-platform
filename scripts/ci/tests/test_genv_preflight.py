"""G-ENV preflight regressions for KAN-73 / KAN-102: each control fails closed and the report stays redacted."""

import copy
import importlib.util
import json
import subprocess
import sys
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "scripts" / "ci" / "genv_preflight.py"
SPEC = importlib.util.spec_from_file_location("genv_preflight", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

PRODUCTION = yaml.safe_load((ROOT / "render.yaml").read_text(encoding="utf-8"))
STAGING = yaml.safe_load((ROOT / "render.staging.yaml").read_text(encoding="utf-8"))
GOOD_WEB_HEADERS = {name.lower(): value for name, value in MODULE.REQUIRED_WEB_HEADERS.items()}


def failed_ids(checks):
    return {c.check_id for c in checks if c.status == MODULE.FAIL}


def api_env(blueprint):
    return MODULE._env_vars(MODULE._api_service(blueprint))


class StaticChecks(unittest.TestCase):
    def test_committed_blueprints_pass(self):
        self.assertEqual(failed_ids(MODULE.run_static(PRODUCTION, STAGING)), set())

    def mutate_staging(self, change):
        staging = copy.deepcopy(STAGING)
        change(staging)
        return failed_ids(MODULE.run_static(PRODUCTION, staging))

    def mutate_production(self, change):
        production = copy.deepcopy(PRODUCTION)
        change(production)
        return failed_ids(MODULE.run_static(production, STAGING))

    def test_local_environment_is_rejected(self):
        failures = self.mutate_staging(lambda b: api_env(b)["GISTAR_ENVIRONMENT"].update(value="local"))
        self.assertIn("staging.environment-name", failures)

    def test_literal_password_is_rejected_without_echoing_it(self):
        def change(blueprint):
            api_env(blueprint)["GISTAR_DEMO_PASSWORD"]["value"] = "super-secret-literal-value"
        staging = copy.deepcopy(STAGING)
        change(staging)
        checks = MODULE.run_static(PRODUCTION, staging)
        self.assertIn("staging.no-literal-secrets", failed_ids(checks))
        self.assertNotIn("super-secret-literal-value", json.dumps(MODULE.build_report("static", checks)))

    def test_missing_generated_demo_password_is_rejected(self):
        failures = self.mutate_production(lambda b: api_env(b)["GISTAR_DEMO_PASSWORD"].update(generateValue=False))
        self.assertIn("production.generated-demo-passwords", failures)

    def test_literal_secret_is_rejected_in_web_and_additional_services(self):
        staging = copy.deepcopy(STAGING)
        MODULE._web_service(staging).setdefault("envVars", []).append(
            {"key": "EXAMPLE_API_KEY", "value": "synthetic-web-value"}
        )
        staging["services"].append({"name": "worker", "envVars": [
            {"key": "WORKER_TOKEN", "value": "synthetic-worker-value"},
        ]})
        checks = MODULE.run_static(PRODUCTION, staging)
        check = next(c for c in checks if c.check_id == "staging.no-literal-secrets")
        self.assertEqual(check.status, MODULE.FAIL)
        self.assertIn("EXAMPLE_API_KEY", check.reason)
        self.assertIn("WORKER_TOKEN", check.reason)
        report = json.dumps(MODULE.build_report("static", checks))
        self.assertNotIn("synthetic-web-value", report)
        self.assertNotIn("synthetic-worker-value", report)

    def test_literal_cors_is_rejected(self):
        failures = self.mutate_staging(lambda b: api_env(b)["GISTAR_CORS_ORIGINS"].update(value='["*"]'))
        self.assertIn("staging.cors-set-in-dashboard", failures)

    def test_public_database_is_rejected(self):
        failures = self.mutate_production(lambda b: b["databases"][0].update(ipAllowList=[{"source": "0.0.0.0/0"}]))
        self.assertIn("production.database-private", failures)

    def test_api_must_reference_its_own_database_connection_string(self):
        failures = self.mutate_staging(lambda b: api_env(b)["DATABASE_URL"]["fromDatabase"].update(
            name=PRODUCTION["databases"][0]["name"]
        ))
        self.assertIn("staging.database-binding", failures)
        def remove_database_url(blueprint):
            api = MODULE._api_service(blueprint)
            api["envVars"] = [entry for entry in api["envVars"] if entry["key"] != "DATABASE_URL"]
        self.assertIn("production.database-binding", self.mutate_production(remove_database_url))
        failures = self.mutate_production(lambda b: MODULE._api_service(b)["envVars"].append(
            {"key": "DATABASE_URL", "sync": False}
        ))
        self.assertIn("production.database-binding", failures)

    def test_api_database_override_is_rejected_even_with_a_valid_render_binding(self):
        for override in (
            {"fromDatabase": {"name": PRODUCTION["databases"][0]["name"], "property": "connectionString"}},
            {"sync": False},
        ):
            with self.subTest(override=override):
                failures = self.mutate_staging(lambda b: MODULE._api_service(b)["envVars"].append(
                    {"key": "GISTAR_DATABASE_URL", **override}
                ))
                self.assertIn("staging.database-binding", failures)

    def test_missing_web_header_is_rejected(self):
        def change(blueprint):
            web = MODULE._web_service(blueprint)
            web["headers"] = [h for h in web["headers"] if h["name"] != "X-Frame-Options"]
        self.assertIn("staging.web-headers", self.mutate_staging(change))

    def test_csp_activation_without_product_decision_is_rejected(self):
        def change(blueprint):
            MODULE._web_service(blueprint)["headers"].append(
                {"path": "/*", "name": "Content-Security-Policy", "value": "default-src 'self'"})
        self.assertIn("production.csp-not-activated", self.mutate_production(change))

    def test_production_demo_flags_and_auto_deploy_are_rejected(self):
        def enable_flag(blueprint):
            MODULE._api_service(blueprint)["envVars"].append({"key": "GISTAR_DEMO_ROLE_SWITCH", "value": "true"})
        self.assertIn("production.demo-flags-off", self.mutate_production(enable_flag))

        def enable_auto_deploy(blueprint):
            MODULE._api_service(blueprint)["autoDeployTrigger"] = "commit"
        self.assertIn("production.auto-deploy-off", self.mutate_production(enable_auto_deploy))

    def test_staging_must_wait_for_checks(self):
        def change(blueprint):
            MODULE._api_service(blueprint)["autoDeployTrigger"] = "commit"
        self.assertIn("staging.deploys-dev-after-checks", self.mutate_staging(change))

    def test_shared_database_or_service_name_is_rejected(self):
        def share_database(blueprint):
            blueprint["databases"][0]["name"] = PRODUCTION["databases"][0]["name"]
        self.assertIn("isolation.database-names", self.mutate_staging(share_database))

        def share_service(blueprint):
            MODULE._api_service(blueprint)["name"] = MODULE._api_service(PRODUCTION)["name"]
        self.assertIn("isolation.service-names", self.mutate_staging(share_service))


def fake_fetch(overrides=None, hsts=True):
    """Healthy responses for the three routes, with per-path overrides."""
    def fetch(url):
        path = url.split("//", 1)[1].split("/", 1)[1] if url.count("/") > 2 else ""
        headers = dict(GOOD_WEB_HEADERS)
        if hsts:
            headers["strict-transport-security"] = "max-age=31536000"
        if path == "api/v1/calls":
            headers["cache-control"] = "no-store"
        reply = MODULE.Response(200, headers)
        return (overrides or {}).get(path, reply)
    return fetch


class ProbeChecks(unittest.TestCase):
    ORIGINS = ("https://web.example.test/", "https://api.example.test")

    def probe(self, **kwargs):
        return MODULE.run_probe(*self.ORIGINS, fetch=fake_fetch(**kwargs))

    def test_healthy_origins_pass(self):
        self.assertEqual(failed_ids(self.probe()), set())

    def test_missing_hsts_fails_every_route(self):
        self.assertEqual(len(failed_ids(self.probe(hsts=False))), 3)

    def test_hsts_requires_one_positive_numeric_max_age(self):
        for value in ("max-age=0", "max-age=-1", "max-age=invalid", "max-age=1; max-age=2", "x-max-age=1"):
            with self.subTest(value=value):
                reply = MODULE.Response(200, {
                    **GOOD_WEB_HEADERS, "cache-control": "no-store", "strict-transport-security": value,
                })
                self.assertEqual(len(failed_ids(MODULE.run_probe(*self.ORIGINS, fetch=lambda _: reply))), 3)
        self.assertTrue(MODULE._hsts_enabled('MAX-AGE="31536000"; includeSubDomains'))

    def test_unavailable_health_is_a_failure(self):
        failures = failed_ids(self.probe(overrides={"health": MODULE.Response(503, GOOD_WEB_HEADERS)}))
        self.assertIn("probe.api-health.status", failures)

    def test_certificate_failure_is_reported_as_unreachable(self):
        failures = failed_ids(self.probe(overrides={"": MODULE.Response(None, {}, "SSLCertVerificationError")}))
        self.assertIn("probe.web-root.reachable", failures)

    def test_calls_route_requires_no_store(self):
        broken = MODULE.Response(200, {"x-content-type-options": "nosniff", "strict-transport-security": "max-age=1"})
        self.assertIn("probe.api-calls.cache-control", failed_ids(self.probe(overrides={"api/v1/calls": broken})))

    def test_plain_http_origin_is_refused_before_any_request(self):
        response = MODULE.fetch_https("http://web.example.test/")
        self.assertIsNone(response.status)


class ReportAndCli(unittest.TestCase):
    def test_gate_is_never_opened_even_when_everything_passes(self):
        report = MODULE.build_report("static", MODULE.run_static(PRODUCTION, STAGING))
        self.assertEqual(report["automated_result"], MODULE.PASS)
        self.assertEqual(report["overall_status"], "G_ENV_NOT_OPENED")
        self.assertTrue(all(c["status"] == MODULE.MANUAL_PENDING for c in report["manual_controls"]))

    def test_cli_static_exits_zero_on_committed_blueprints(self):
        result = subprocess.run([sys.executable, str(SCRIPT), "static"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["automated_result"], "PASS")

    def test_cli_exits_two_without_echoing_unreadable_input(self):
        result = subprocess.run([sys.executable, str(SCRIPT), "static", "--production", "missing-secret-name.yaml"],
                                cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertNotIn("missing-secret-name", result.stderr + result.stdout)


if __name__ == "__main__":
    unittest.main()
