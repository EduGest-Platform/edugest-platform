"""KAN-139: the ceiling arithmetic, its refusals and the hypothetical A4 reading used in the report."""
import unittest

from ceiling import ceiling, required_partial_share

# Foundation's declared A4 minutes (2026-11-04) for the types the engine can represent. Used only here, as a reading:
# the runner never ships a default catalogue.
A4 = {"requirements": 20, "documentation": 15, "information_session": 20, "exercises": 5}


class CeilingTests(unittest.TestCase):
    def test_reminders_and_follow_up_alone_stay_below_seventy(self):
        self.assertAlmostEqual(ceiling(A4, {"information_session", "documentation", "exercises"}), 66.6667, places=3)
        self.assertAlmostEqual(ceiling(A4, {"information_session", "documentation"}), 58.3333, places=3)

    def test_nothing_automatable_is_zero_and_everything_is_one_hundred(self):
        self.assertEqual(ceiling(A4, set()), 0.0)
        self.assertEqual(ceiling(A4, set(A4)), 100.0)

    def test_share_of_requirement_checks_needed_to_reach_the_target(self):
        base = {"information_session", "documentation", "exercises"}
        self.assertAlmostEqual(required_partial_share(A4, base, "requirements"), 0.10, places=6)
        strict = {"information_session", "documentation"}
        self.assertAlmostEqual(required_partial_share(A4, strict, "requirements"), 0.35, places=6)

    def test_exact_target_requires_all_partial_minutes(self):
        minutes = {"documentation": 2.3, "requirements": 1.2, "exercises": 1.5}
        self.assertEqual(required_partial_share(minutes, {"documentation"}, "requirements"), 1.0)

    def test_target_just_above_the_exact_ceiling_is_unreachable(self):
        minutes = {"documentation": 2.3, "requirements": 1.2, "exercises": 1.5}
        self.assertIsNone(required_partial_share(minutes, {"documentation"}, "requirements", 70.00000000000001))

    def test_zero_when_already_reached_and_none_when_out_of_reach(self):
        self.assertEqual(required_partial_share(A4, {"information_session", "documentation", "exercises"}, "requirements", 60), 0.0)
        self.assertIsNone(required_partial_share(A4, {"documentation"}, "requirements", 99))

    def test_a_higher_target_never_needs_less(self):
        base = {"information_session", "documentation"}
        shares = [required_partial_share(A4, base, "requirements", target) for target in (60, 65, 70)]
        self.assertEqual(shares, sorted(shares))

    def test_a_declared_range_moves_the_ceiling_in_the_expected_direction(self):
        low = {**A4, "response": 45}
        high = {**A4, "response": 60}
        names = {"information_session", "documentation", "exercises"}
        self.assertGreater(ceiling(low, names), ceiling(high, names))

    def test_refuses_what_the_metric_does_not_allow(self):
        for bad in ({}, {"interview": 10}, {"requirements": -1}, {"requirements": True}, {"requirements": float("inf")}, {"requirements": 0}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                ceiling(bad, set())
        with self.assertRaises(ValueError):
            ceiling(A4, {"response"})
        with self.assertRaises(ValueError):
            required_partial_share(A4, {"requirements"}, "requirements")
        for target in (0, 101, True):
            with self.subTest(target=target), self.assertRaises(ValueError):
                required_partial_share(A4, {"documentation"}, "requirements", target)


if __name__ == "__main__":
    unittest.main()
