"""KAN-66: stores offline synthetic scores (ml.dropout.score) as reviewable risk alerts.

Nothing here scores anybody, decides anything or touches an enrollment. A score row becomes one `risk_alert` that a
teacher reviews. The link between a fixture enrollment id and a database enrollment is an explicit input (the KAN-173
adapter will produce it); it is never guessed. All or nothing: one invalid row stores nothing.
"""

import re
import uuid
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import audit
from app.modules.identity.models import Person
from app.modules.learning.models import Enrollment
from app.modules.risk.models import RiskAlert

HASH = re.compile(r"[0-9a-f]{64}")
SIGNALS = ("unjustified_absence_days", "justified_absence_days", "attendance_unknown_fraction", "mean_competency_level")
RANGES = {"unjustified_absence_days": (0, None), "justified_absence_days": (0, None),
          "attendance_unknown_fraction": (0, 1), "mean_competency_level": (1, 3)}


class IngestError(ValueError):
    """The payload or the mapping cannot be stored. `problems` lists every reason, one line each."""

    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems))
        self.problems = problems


@dataclass(frozen=True)
class IngestReport:
    created: int = 0
    unchanged: int = 0
    dry_run: bool = False
    skipped: list[str] = field(default_factory=list)


def number(value: Any, low: float, high: float | None) -> Decimal | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != value or value < low or (high is not None and value > high):
        raise ValueError("outside its range")
    return Decimal(str(round(float(value), 7)))


def parse_row(row: dict[str, Any], model_hash: str) -> dict[str, Any]:
    """Validates one score row and returns the columns of its alert. Raises ValueError with a short reason."""
    if row.get("model_hash") != model_hash:
        raise ValueError("model hash differs from the file's")
    if not (str(row.get("person_id", "")).startswith("synthetic-person-") and str(row.get("enrollment_id", "")).startswith("synthetic-person-")):
        raise ValueError("not a synthetic fixture identifier")
    if row.get("synthetic_only") is not True or row.get("human_review_only") is not True or row.get("validated_for_people") is not False:
        raise ValueError("row is not marked synthetic and human-review only")
    try:
        cutoff = date.fromisoformat(row["cutoff"])
    except (KeyError, TypeError, ValueError):
        raise ValueError("invalid cutoff") from None
    values: dict[str, Decimal | None] = {}
    observed = {item.get("feature"): item.get("observed_value") for item in row.get("signals") or []}
    if set(observed) != set(SIGNALS):
        raise ValueError("signals are not the expected four")
    for name in SIGNALS:
        try:
            values[name] = number(observed[name], *RANGES[name])
        except ValueError:
            raise ValueError(f"signal {name} is outside its range") from None
    if row.get("status") == "scored":
        if row.get("abstention_reason") is not None or not isinstance(row.get("experimental_support_signal"), bool):
            raise ValueError("scored row without a clean signal")
        try:
            score = number(row.get("synthetic_proxy_score"), 0, 1)
        except ValueError:
            score = None
        if score is None:
            raise ValueError("scored row without a score between 0 and 1")
        scored = dict(synthetic_proxy_score=score, experimental_support_signal=row["experimental_support_signal"], abstention_reason=None)
    elif row.get("status") == "abstained":
        reason = row.get("abstention_reason")
        if not isinstance(reason, str) or not reason.strip() or len(reason) > 120 or row.get("synthetic_proxy_score") is not None:
            raise ValueError("abstained row must give a reason and no score")
        scored = dict(synthetic_proxy_score=None, experimental_support_signal=None, abstention_reason=reason)
    else:
        raise ValueError("unknown status")
    return dict(cutoff=cutoff, status=row["status"], **scored, **values)


def store_alerts(db: Session, payload: dict[str, Any], enrollment_map: dict[str, str], model_version: str,
                 dry_run: bool = False) -> IngestReport:
    """Creates the missing alerts of a scores file. Re-running it changes nothing; evidence is never edited in place."""
    problems: list[str] = []
    model_hash = payload.get("model_hash")
    if payload.get("synthetic_only") is not True or payload.get("human_review_only") is not True or payload.get("validated_for_people") is not False:
        problems.append("file is not marked synthetic, human-review only and not validated for people")
    if not isinstance(model_hash, str) or not HASH.fullmatch(model_hash):
        problems.append("model_hash must be 64 lowercase hex characters")
    if not isinstance(model_version, str) or not model_version.strip() or len(model_version.strip()) > 80:
        problems.append("model version is required (max 80 characters)")
    if problems:
        raise IngestError(problems)
    wanted: list[tuple[str, dict[str, Any]]] = []
    for index, row in enumerate(payload.get("rows") or []):
        label = f"row {index + 1}"
        target = enrollment_map.get(str(row.get("enrollment_id")))
        if target is None:
            problems.append(f"{label}: no database enrollment mapped to it")
            continue
        try:
            wanted.append((target, parse_row(row, model_hash)))
        except ValueError as error:
            problems.append(f"{label}: {error}")
    enrollments = {}
    for target in {target for target, _ in wanted}:
        try:
            enrollment = db.get(Enrollment, uuid.UUID(target))
        except (ValueError, AttributeError, TypeError):
            problems.append(f"«{target}» is not an enrollment id")
            continue
        person = db.get(Person, enrollment.person_id) if enrollment else None
        if enrollment is None or person is None:
            problems.append(f"enrollment {target} does not exist")
        elif not person.is_synthetic:
            problems.append(f"enrollment {target} belongs to a person who is not synthetic")
        elif enrollment.estado != "activa":
            problems.append(f"enrollment {target} is not active")
        else:
            enrollments[target] = enrollment
    if len({(target, row["cutoff"]) for target, row in wanted}) != len(wanted):
        problems.append("the same enrollment appears twice for one cutoff")
    if problems:
        raise IngestError(problems)
    created = unchanged = 0
    for target, columns in wanted:
        current = db.scalar(select(RiskAlert).where(RiskAlert.enrollment_id == enrollments[target].id,
                                                    RiskAlert.model_hash == model_hash, RiskAlert.cutoff == columns["cutoff"]))
        if current is None:
            db.add(RiskAlert(enrollment_id=enrollments[target].id, model_version=model_version.strip(), model_hash=model_hash, **columns))
            created += 1
        elif all(getattr(current, name) == value for name, value in columns.items()):
            unchanged += 1
        else:
            raise IngestError([f"alert for enrollment {target} at {columns['cutoff']} already exists with other values"])
    if dry_run:
        db.rollback()
        return IngestReport(created, unchanged, True)
    audit.record(db, None, "risk.alerts_imported", "model", model_hash[:16], created=created, unchanged=unchanged,
                 model_version=model_version.strip(), model_hash=model_hash)
    db.commit()
    return IngestReport(created, unchanged)
