"""Run from repository root: python -m unittest discover -s evals/ranking -v."""

import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "api"))

from app.modules.ranking.engine import Applicant, Criterion, RankingPolicy, rank
from app.modules.ranking.funnel import LearnerStage, learner_stage

T0 = datetime(2026, 11, 2, tzinfo=timezone.utc)


def policy(capacity=2, min_coverage=0.5, version="v1"):
    return RankingPolicy("synthetic-call", version, (Criterion("exercises", 30), Criterion("interview", 50), Criterion("session", 20)),
                         capacity, min_coverage)


def applicant(code, minutes=0, **signals):
    return Applicant(code, T0 + timedelta(minutes=minutes), signals)


class RankingTests(unittest.TestCase):
    def test_orders_by_weighted_score_and_explains_each_point(self):
        result = rank([applicant("a", exercises=1, interview=0.2, session=1), applicant("b", exercises=0.5, interview=1, session=0)], policy())
        self.assertEqual([item.application_id for item in result.ranked], ["b", "a"])
        self.assertEqual(result.ranked[0].score, 65.0)
        self.assertEqual({c.code: c.points for c in result.ranked[0].contributions}, {"exercises": 15.0, "interview": 50.0, "session": 0.0})

    def test_missing_evidence_scores_zero_but_never_excludes(self):
        result = rank([applicant("a", interview=1)], policy())
        only = result.ranked[0]
        self.assertEqual((only.score, only.missing_evidence, only.coverage), (50.0, ("exercises", "session"), 0.5))
        self.assertFalse(only.needs_human_review)

    def test_low_coverage_or_unmet_required_ask_for_human_review(self):
        low = Applicant("low", T0, {"exercises": 1})
        unmet = Applicant("unmet", T0, {"exercises": 1, "interview": 1, "session": 1}, unmet_required=("req-residence",))
        flags = {item.application_id: item.needs_human_review for item in rank([low, unmet], policy()).ranked}
        self.assertEqual(flags, {"unmet": True, "low": True})

    def test_coverage_threshold_uses_the_unrounded_value(self):
        criteria = (Criterion("exercises", 2), Criterion("interview", 1))
        candidate = applicant("a", exercises=1)
        above = RankingPolicy("synthetic-call", "v1", criteria, 1, 0.666667)
        equal = RankingPolicy("synthetic-call", "v1", criteria, 1, 2 / 3)

        flagged = rank([candidate], above).ranked[0]
        self.assertEqual(flagged.coverage, 0.666667)
        self.assertTrue(flagged.needs_human_review)
        self.assertFalse(rank([candidate], equal).ranked[0].needs_human_review)

    def test_capacity_is_a_proposal_line_only(self):
        result = rank([applicant(c, minutes=i, interview=1) for i, c in enumerate("abc")], policy(capacity=2))
        self.assertTrue(result.advisory)
        self.assertEqual([item.proposed_within_capacity for item in result.ranked], [True, True, False])

    def test_ties_break_by_registration_then_id_and_are_repeatable(self):
        people = [applicant("z", 5, interview=1), applicant("b", 5, interview=1), applicant("a", 9, interview=1)]
        first = [item.application_id for item in rank(people, policy()).ranked]
        self.assertEqual(first, ["b", "z", "a"])
        self.assertEqual(first, [item.application_id for item in rank(list(reversed(people)), policy()).ranked])

    def test_capacity_line_uses_unrounded_scores_before_breaking_ties(self):
        earlier = applicant("earlier", interview=0.5)
        higher = applicant("higher", minutes=1, interview=0.500000001)

        first, second = rank([earlier, higher], policy(capacity=1)).ranked
        self.assertEqual(first.score, second.score)
        self.assertEqual((first.application_id, second.application_id), ("higher", "earlier"))
        self.assertTrue(first.proposed_within_capacity)
        self.assertFalse(second.proposed_within_capacity)

    def test_only_supported_criteria_are_accepted(self):
        for code in ("gender", "Gender", "nationality", "vulnerability", "disability", "nacionalidad", "custom_signal"):
            with self.subTest(code=code), self.assertRaises(ValueError):
                Criterion(code, 10)

    def test_hidden_criteria_and_bad_values_are_rejected(self):
        with self.assertRaises(ValueError):
            rank([applicant("a", gender=1)], policy())
        for bad in (1.5, -0.1, float("nan"), True):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                applicant("a", interview=bad)

    def test_policy_validation_and_fingerprint(self):
        with self.assertRaises(ValueError):
            RankingPolicy("c", "v1", (Criterion("exercises", 1), Criterion("exercises", 2)), 1, 0.5)
        with self.assertRaises(ValueError):
            policy(capacity=-1)
        self.assertEqual(policy().fingerprint(), policy().fingerprint())
        self.assertNotEqual(policy().fingerprint(), policy(version="v2").fingerprint())
        self.assertEqual(rank([], policy()).ranked, ())

    def test_duplicate_applications_are_rejected(self):
        with self.assertRaises(ValueError):
            rank([applicant("a"), applicant("a")], policy())


class FunnelTests(unittest.TestCase):
    def test_every_stored_stage_has_a_learner_stage(self):
        expected = {
            None: LearnerStage.LEAD, "enviada": LearnerStage.CANDIDATO, "requisitos_en_revision": LearnerStage.CANDIDATO,
            "convocada": LearnerStage.CALIFICADO, "evaluacion_en_curso": LearnerStage.CALIFICADO,
            "pendiente_decision_humana": LearnerStage.CALIFICADO, "admitida": LearnerStage.ADMITIDO,
            "lista_espera": LearnerStage.LISTA_ESPERA, "no_admitida": LearnerStage.NO_ADMITIDO, "retirada": LearnerStage.BAJA,
        }
        for stage, learner in expected.items():
            with self.subTest(stage=stage):
                self.assertEqual(learner_stage(stage), learner)

    def test_enrollment_and_documentation_decide_admitido_or_matriculado(self):
        self.assertEqual(learner_stage("admitida", "activa", "pending"), LearnerStage.ADMITIDO)
        self.assertEqual(learner_stage("admitida", "activa", "accredited"), LearnerStage.MATRICULADO)
        self.assertEqual(learner_stage("admitida", "baja_voluntaria", "accredited"), LearnerStage.BAJA)

    def test_unknown_stage_fails_loudly(self):
        with self.assertRaises(ValueError):
            learner_stage("inventada")


if __name__ == "__main__":
    unittest.main()
