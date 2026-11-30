"""Explainable, advisory ranking of applications for one call.

The result is an ordered proposal for people to review. It never admits, rejects or excludes anyone: missing evidence
scores zero but is listed, unmet required requirements raise a flag, and «proposed_within_capacity» only draws a line
for the selection team to discuss. Pure functions: no database, email or clock.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from hashlib import sha256
import json
import math

# KAN-107 (PO 18-19/11): no quotas or priorities by these attributes until requirements and legality are documented.
PROTECTED_CRITERIA = frozenset({
    "age", "birth_country", "disability", "ethnicity", "gender", "health", "nationality", "religion", "vulnerability",
})
MAX_WEIGHT = 100


def identifier(value: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError("Identifiers must be non-empty strings")
    return value.strip()


@dataclass(frozen=True)
class Criterion:
    """One thing that adds points, e.g. «exercises» or «interview». Weights are relative to the other criteria."""

    code: str
    weight: int

    def __post_init__(self):
        object.__setattr__(self, "code", identifier(self.code))
        if self.code in PROTECTED_CRITERIA:
            raise ValueError(f"«{self.code}» cannot be used to rank people")
        if type(self.weight) is not int or not 1 <= self.weight <= MAX_WEIGHT:
            raise ValueError(f"Weight must be an integer between 1 and {MAX_WEIGHT}")


@dataclass(frozen=True)
class RankingPolicy:
    """Everything a call decides explicitly. No defaults, so nobody ranks by accident."""

    call_id: str
    version: str
    criteria: tuple[Criterion, ...]
    capacity: int
    min_coverage: float

    def __post_init__(self):
        object.__setattr__(self, "call_id", identifier(self.call_id))
        object.__setattr__(self, "version", identifier(self.version))
        if not isinstance(self.criteria, tuple) or not self.criteria:
            raise ValueError("Criteria must be a non-empty tuple")
        if len({criterion.code for criterion in self.criteria}) != len(self.criteria):
            raise ValueError("Criteria codes must be unique")
        if type(self.capacity) is not int or self.capacity < 0:
            raise ValueError("Capacity must be a non-negative integer")
        if isinstance(self.min_coverage, bool) or not 0 <= self.min_coverage <= 1:
            raise ValueError("Minimum coverage must be between 0 and 1")

    @property
    def total_weight(self) -> int:
        return sum(criterion.weight for criterion in self.criteria)

    def fingerprint(self) -> str:
        """Stable hash of the rules, so a stored ranking can say exactly which rules produced it."""
        payload = {
            "call_id": self.call_id, "version": self.version, "capacity": self.capacity, "min_coverage": self.min_coverage,
            "criteria": sorted((criterion.code, criterion.weight) for criterion in self.criteria),
        }
        return sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()


@dataclass(frozen=True)
class Applicant:
    """Evidence already collected by people or by deterministic checks. A signal is 0..1, or None when there is none."""

    application_id: str
    registered_at: datetime
    signals: Mapping[str, float | None]
    unmet_required: tuple[str, ...] = ()

    def __post_init__(self):
        object.__setattr__(self, "application_id", identifier(self.application_id))
        if self.registered_at.tzinfo is None:
            raise ValueError("registered_at must include a timezone")
        for code, value in self.signals.items():
            if value is not None and (isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 1 or math.isnan(value)):
                raise ValueError(f"Signal «{code}» must be a number between 0 and 1, or None")
        object.__setattr__(self, "unmet_required", tuple(sorted({identifier(ref) for ref in self.unmet_required})))


@dataclass(frozen=True)
class Contribution:
    code: str
    weight: int
    value: float | None  # None = no evidence
    points: float  # of 100, already weighted


@dataclass(frozen=True)
class RankedApplicant:
    position: int
    application_id: str
    score: float
    coverage: float
    contributions: tuple[Contribution, ...]
    missing_evidence: tuple[str, ...]
    unmet_required: tuple[str, ...]
    needs_human_review: bool
    proposed_within_capacity: bool


@dataclass(frozen=True)
class RankingProposal:
    call_id: str
    rule_version: str
    rules_fingerprint: str
    capacity: int
    ranked: tuple[RankedApplicant, ...]
    advisory: bool = True  # always: admission is a human decision with quorum (selection module)


def contributions_for(applicant: Applicant, policy: RankingPolicy) -> tuple[Contribution, ...]:
    unknown = set(applicant.signals) - {criterion.code for criterion in policy.criteria}
    if unknown:
        raise ValueError(f"Signals without a criterion in this policy: {sorted(unknown)}")
    result = []
    for criterion in sorted(policy.criteria, key=lambda item: item.code):
        value = applicant.signals.get(criterion.code)
        points = 0.0 if value is None else 100 * criterion.weight * value / policy.total_weight
        result.append(Contribution(criterion.code, criterion.weight, value, round(points, 6)))
    return tuple(result)


def score_applicant(applicant: Applicant, policy: RankingPolicy) -> tuple[float, float, tuple[Contribution, ...]]:
    contributions = contributions_for(applicant, policy)
    score = round(sum(item.points for item in contributions), 6)
    covered_weight = sum(item.weight for item in contributions if item.value is not None)
    return score, round(covered_weight / policy.total_weight, 6), contributions


def rank(applicants: list[Applicant], policy: RankingPolicy) -> RankingProposal:
    """Order by score, then earlier registration, then id: neutral, repeatable and the same as the provisional waiting order."""
    if len({applicant.application_id for applicant in applicants}) != len(applicants):
        raise ValueError("Each application can appear only once")
    scored = [(applicant, *score_applicant(applicant, policy)) for applicant in applicants]
    scored.sort(key=lambda row: (-row[1], row[0].registered_at, row[0].application_id))
    ranked = tuple(
        RankedApplicant(
            position=position, application_id=applicant.application_id, score=score, coverage=coverage,
            contributions=contributions,
            missing_evidence=tuple(item.code for item in contributions if item.value is None),
            unmet_required=applicant.unmet_required,
            needs_human_review=bool(applicant.unmet_required) or coverage < policy.min_coverage,
            proposed_within_capacity=position <= policy.capacity,
        )
        for position, (applicant, score, coverage, contributions) in enumerate(scored, start=1)
    )
    return RankingProposal(policy.call_id, policy.version, policy.fingerprint(), policy.capacity, ranked)
