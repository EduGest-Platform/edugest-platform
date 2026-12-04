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
from app.modules.automation.engine import Action, Policy, Reason, Task, TaskKind, propose  # noqa: E402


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

    def test_catalogue_keeps_session_reminder_and_human_silence_review_separate(self):
        session = replace(self.candidate, task=replace(
            self.candidate.task, task_id="session", kind=TaskKind.INFORMATION_SESSION,
        ))
        response = replace(session, task=replace(session.task, task_id="response", kind=TaskKind.RESPONSE))
        catalogue = replace(self.catalogue, eligibility=frozenset({
            (session.stage, TaskKind.INFORMATION_SESSION), (response.stage, TaskKind.RESPONSE),
        }))
        policy = replace(self.policy, reminder_lead=timedelta(minutes=30), response_grace=timedelta(minutes=15))
        candidates = (session, response)
        lead = self.now - policy.reminder_lead
        grace = self.now + policy.response_grace
        tick = timedelta(microseconds=1)

        for instant in (lead - tick, self.now, grace - tick):
            with self.subTest(instant=instant):
                self.assertEqual(self.evaluate(candidates, policy=policy, catalogue=catalogue, now=instant), ())
        (reminder,) = self.evaluate(candidates, policy=policy, catalogue=catalogue, now=lead)
        self.assertEqual((reminder.action, reminder.reason), (Action.SIMULATED_REMINDER, Reason.INFORMATION_SESSION))
        (review,) = self.evaluate(candidates, policy=policy, catalogue=catalogue, now=grace)
        self.assertEqual((review.action, review.reason), (Action.HUMAN_REVIEW, Reason.RESPONSE_WINDOW_ELAPSED))

        # A fresh caller snapshot may say the candidature left the eligible stage or was handled.
        for updated in (replace(response, stage="synthetic-finished"),
                        replace(response, task=replace(response.task, completed=True))):
            self.assertEqual(self.evaluate((session, updated), policy=policy, catalogue=catalogue, now=grace), ())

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

    def test_split_at_batch_limit_preserves_the_last_task_and_retry_keys(self):
        # Caller-defined batches only: this does not assert persistence or scheduling.
        candidates = tuple(
            replace(self.candidate, task=replace(self.candidate.task, application_id=f"application-{index:03d}"))
            for index in range(MAX_CYCLE_TASKS + 1)
        )
        with self.assertRaisesRegex(ValueError, "batch limit"):
            self.evaluate(candidates)

        first_batch, tail = candidates[:MAX_CYCLE_TASKS], candidates[MAX_CYCLE_TASKS:]
        first = self.evaluate(first_batch)
        last = self.evaluate(tail)
        self.assertEqual(len(first), MAX_CYCLE_TASKS)
        self.assertEqual(len(last), 1)
        self.assertEqual(last[0].key[1], tail[0].task.application_id)

        full_engine_plan = propose([item.task for item in candidates], self.policy, self.now)
        planned = {item.key for item in first + last}
        self.assertEqual(len(planned), MAX_CYCLE_TASKS + 1)
        self.assertEqual(planned, {item.key for item in full_engine_plan})

        # A caller that replays both batches later must see the same idempotency keys.
        retry_time = self.now + timedelta(hours=1)
        replay = self.evaluate(tail, now=retry_time) + self.evaluate(first_batch, now=retry_time)
        self.assertEqual(planned, {item.key for item in replay})

    def test_blank_version_and_naive_time_are_invalid(self):
        with self.assertRaises(ValueError):
            self.evaluate(catalogue=replace(self.catalogue, version=" "))
        with self.assertRaises(ValueError):
            self.evaluate(now=self.now.replace(tzinfo=None))
