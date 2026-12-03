"""Run the 101-case example through both CLI entry points and verify the artifacts."""
import csv
import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


TOOLS = Path(__file__).resolve().parent


class MetricCliArtifactTests(unittest.TestCase):
    def run_cli(self, script, *args):
        return subprocess.run(
            [sys.executable, str(TOOLS / script), *map(str, args)],
            check=True,
            capture_output=True,
            text=True,
            timeout=15,
        )

    def test_a9_mixed_cli_artifacts_agree_on_inputs_and_hypothetical_results(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            self.run_cli("metric_examples.py", "--case-count", 101, "--out", root / "inputs")
            source = root / "inputs" / "synthetic-mixed-101.json"
            expected_digest = hashlib.sha256(source.read_bytes()).hexdigest()
            for name in ("first", "repeat"):
                result = self.run_cli("run_metrics.py", "--input", source, "--out", root / name)
                self.assertEqual(json.loads(result.stdout), {
                    "scenario_id": "synthetic-mixed-101",
                    "status": "HYPOTHETICAL_SCENARIO_NOT_MEASURED_SAVINGS",
                    "input_sha256": expected_digest,
                })

            for filename in ("report.json", "summary.csv"):
                artifact = (root / "first" / filename).read_bytes()
                self.assertEqual(artifact, (root / "repeat" / filename).read_bytes())
                self.assertNotIn(b"synthetic-case-000", artifact)

            report = json.loads((root / "first" / "report.json").read_bytes())
            with (root / "first" / "summary.csv").open(newline="", encoding="utf-8") as file:
                rows = list(csv.DictReader(file))
            self.assertEqual(len(rows), 1)
            row = rows[0]
            self.assertEqual(report["input_sha256"], expected_digest)
            self.assertEqual(row["input_sha256"], expected_digest)
            self.assertEqual(row["status"], report["status"])
            self.assertFalse(report["production_evidence_authenticated"])
            self.assertEqual(row["production_evidence_authenticated"], "False")
            for key, value in {
                "eligible_case_count": 101,
                "eligible_task_count": 202,
                "automated_task_count": 151,
                "client_approval": "PENDING",
            }.items():
                with self.subTest(field=key):
                    self.assertEqual(report["metric"][key], value)
                    self.assertEqual(row[key], str(value))
