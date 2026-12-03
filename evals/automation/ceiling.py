"""KAN-139: how much of the manual time an agreed set of automations could ever cover. Arithmetic, not a measurement.

It answers two questions before anything is measured: the highest percentage reachable if only some task types are
automated, and the share of a partly automatable type (e.g. mechanical requirement checks) that must also count to
reach a target. Minutes are always explicit and per occurrence: there is no default catalogue, and no client approval.
"""
import sys
from fractions import Fraction
from numbers import Real
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "api"))
from metrics import PRESELECTION_TASK_TYPES  # noqa: E402


def checked_minutes(manual_minutes: dict) -> dict[str, Fraction]:
    if not isinstance(manual_minutes, dict) or not manual_minutes:
        raise ValueError("Manual minutes must be a non-empty object")
    result = {}
    for name, value in manual_minutes.items():
        if name not in PRESELECTION_TASK_TYPES:
            raise ValueError(f"«{name}» is not an eligible preselection task type")
        if isinstance(value, bool) or not isinstance(value, Real) or value < 0:
            raise ValueError("Manual minutes must be finite, nonnegative numbers")
        try:
            # Treat the declared decimal digits as exact, not the underlying binary float.
            result[name] = Fraction(str(value))
        except ValueError as exc:
            raise ValueError("Manual minutes must be finite, nonnegative numbers") from exc
    if sum(result.values()) == 0:
        raise ValueError("The baseline must have minutes")
    return result


def checked_types(minutes: dict[str, Fraction], names: set[str]) -> set[str]:
    unknown = set(names) - set(minutes)
    if unknown:
        raise ValueError(f"Task types without minutes: {sorted(unknown)}")
    return set(names)


def ceiling(manual_minutes: dict, automatable: set[str]) -> float:
    """Highest percentage of baseline minutes reachable when every occurrence of `automatable` types is automated."""
    minutes = checked_minutes(manual_minutes)
    names = checked_types(minutes, automatable)
    return float(100 * sum(minutes[name] for name in names) / sum(minutes.values()))


def required_partial_share(manual_minutes: dict, automatable: set[str], partial: str, target_percentage: float = 70.0) -> float | None:
    """Share (0..1) of `partial` minutes that must also be automated to reach the target.

    0.0 means the target is already reached; None means it is out of reach even at 100 %.
    """
    minutes = checked_minutes(manual_minutes)
    names = checked_types(minutes, automatable | {partial})
    if partial in automatable:
        raise ValueError("The partial type must not also be fully automatable")
    if isinstance(target_percentage, bool) or not isinstance(target_percentage, Real) or not 0 < target_percentage <= 100:
        raise ValueError("The target must be between 0 and 100")
    baseline = sum(minutes.values())
    full = sum(minutes[name] for name in names - {partial})
    needed = Fraction(str(target_percentage)) / 100 * baseline - full
    if needed <= 0:
        return 0.0
    if minutes[partial] == 0 or needed > minutes[partial]:
        return None
    return float(needed / minutes[partial])
