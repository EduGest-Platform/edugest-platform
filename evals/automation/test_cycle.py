from dataclasses import replace
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "api"))

from app.modules.automation.cycle import (  # noqa: E402
    MAX_CYCLE_TASKS,
    CatalogueSnapshot,
    CycleCandidate,
    plan_cycle,
)
from app.modules.automation.engine import Action, Policy, Task, TaskKind, propose  # noqa: E402


class AutomationCycleTest(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 3, 10, tzinfo=timezone.utc)
        self.policy = Policy("call-a", "policy-1", timedelta(), enabled=True)
        self.catalogue = CatalogueSnapshot(
            "call-a",
            "catalogue-synthetic",
            frozenset({("synthetic-intake", TaskKind.DOCUMENTATION)}),
            approved=True,
        )
        self.candidate = CycleCandidate(
            Task("call-a", "application-a", "task-a", TaskKind.DOCUMENTATION, self.now),
            "synthetic-intake",
        )

    def evaluate(self, candidates=None, **options):
        inputs = {"policy": self.policy, "catalogue": self.catalogue, "now": self.now}
        inputs.update(options)
        return plan_cycle((self.candidate,) if candidates is None else candidates, **inputs)

    def test_default_policy_missing_catalogue_and_unapproved_catalogue_are_noops(self):
        self.assertEqual(self.evaluate(policy=replace(self.policy, enabled=False)), ())
        self.assertEqual(self.evaluate(catalogue=None), ())
        self.assertEqual(self.evaluate(catalogue=replace(self.catalogue, approved=False)), ())

    def test_wrong_stage_kind_and_completed_task_are_filtered(self):
        wrong_stage = replace(self.candidate, stage="synthetic-finished")
        wrong_kind = replace(self.candidate.task, task_id="other-kind", kind=TaskKind.INTERVIEW)
        completed = replace(self.candidate.task, task_id="completed", completed=True)
        result = self.evaluate((wrong_stage, replace(self.candidate, task=wrong_kind),
                                replace(self.candidate, task=completed)))
        self.assertEqual(result, ())

    def test_due_boundary_and_retry_preserve_the_engines_key(self):
        self.assertEqual(self.evaluate(now=self.now - timedelta(seconds=1)), ())
        (first,) = self.evaluate()
        (retry,) = self.evaluate(now=self.now + timedelta(hours=1))
        self.assertEqual(first.action, Action.SIMULATED_REMINDER)
        self.assertEqual(first.key, retry.key)
        self.assertEqual(first, propose([self.candidate.task], self.policy, self.now)[0])

    def test_out_of_scope_catalogue_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Catalogue outside"):
            self.evaluate(catalogue=replace(self.catalogue, call_id="call-b"))

    def test_out_of_scope_task_is_rejected_even_if_stage_is_ineligible(self):
        foreign = replace(self.candidate, task=replace(self.candidate.task, call_id="call-b"),
                          stage="synthetic-finished")
        with self.assertRaisesRegex(ValueError, "Task outside"):
            self.evaluate((foreign,))

    def test_duplicate_task_is_not_hidden_by_stage_filter(self):
        with self.assertRaisesRegex(ValueError, "Duplicate task"):
            self.evaluate((self.candidate, replace(self.candidate, stage="synthetic-finished")))

    def test_oversized_batch_is_refused_without_truncating(self):
        with self.assertRaisesRegex(ValueError, "batch limit"):
            self.evaluate((self.candidate,) * (MAX_CYCLE_TASKS + 1))

    def test_blank_version_and_naive_time_are_invalid(self):
        with self.assertRaises(ValueError):
            self.evaluate(catalogue=replace(self.catalogue, version=" "))
        with self.assertRaises(ValueError):
            self.evaluate(now=self.now.replace(tzinfo=None))
