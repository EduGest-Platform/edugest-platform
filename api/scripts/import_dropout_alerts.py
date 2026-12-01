"""Import one offline batch into the disposable synthetic review workflow."""

import argparse
import json
import re
from datetime import datetime, timezone
from math import isfinite
from pathlib import Path
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app import models  # noqa: F401
from app.core.db import SessionLocal
from app.modules.identity.models import Person
from app.modules.learning.models import Enrollment
from app.modules.risk.models import RiskAlert

SIGNALS = {
    "unjustified_absence_days": (0, 14),
    "justified_absence_days": (0, 14),
    "attendance_unknown_fraction": (0, 1),
    "mean_competency_level": (1, 3),
}
EXPERIMENTAL_FLAGS = {"synthetic_only": True, "human_review_only": True, "validated_for_people": False}


def require_flags(payload):
    if any(payload.get(name) is not value for name, value in EXPERIMENTAL_FLAGS.items()):
        raise ValueError("Only synthetic evidence for human review can be imported")


def valid_number(value, low, high):
    return type(value) in (float, int) and isfinite(value) and low <= value <= high


def observations(batch, enrollment_map):
    require_flags(batch)
    model_hash = batch.get("model_hash", "")
    version = batch.get("model_version", "")
    if not re.fullmatch(r"[a-f0-9]{64}", model_hash) or not re.fullmatch(r"synthetic-dropout-v[0-9]+", version):
        raise ValueError("Invalid synthetic model provenance")
    if not enrollment_map or len(set(enrollment_map.values())) != len(enrollment_map):
        raise ValueError("Map at least one source enrollment to a distinct demo enrollment")
    projected = {}
    seen = set()
    for row in batch["rows"]:
        source = row["enrollment_id"]
        if source not in enrollment_map:
            continue
        require_flags(row)
        if (row["model_hash"] != model_hash
                or not re.fullmatch(r"synthetic-person-[0-9]+", row["person_id"])
                or source != row["person_id"] + "-enrollment"
                or not row["cohort_id"].startswith("synthetic-test-")):
            raise ValueError("Invalid synthetic observation provenance")
        cutoff = datetime.fromisoformat(row["cutoff"])
        if cutoff.tzinfo is None:
            raise ValueError("An observation cutoff must include a time zone")
        cutoff = cutoff.astimezone(timezone.utc).date()
        status = row["status"]
        score = row["synthetic_proxy_score"]
        signal = row["experimental_support_signal"]
        reason = row["abstention_reason"]
        if status == "scored":
            if not valid_number(score, 0, 1) or type(signal) is not bool or reason is not None:
                raise ValueError("Invalid scored observation")
        elif status != "abstained" or score is not None or signal is not None or not (
            isinstance(reason, str) and 0 < len(reason.strip()) <= 120
        ):
            raise ValueError("Invalid abstained observation")
        values = {item["feature"]: item["observed_value"] for item in row["signals"] if item["feature"] in SIGNALS}
        if set(values) != set(SIGNALS) or any(
            value is not None and not valid_number(value, *SIGNALS[name]) for name, value in values.items()
        ):
            raise ValueError("Invalid observable signals")
        key = (enrollment_map[source], cutoff)
        if key in projected:
            raise ValueError("Duplicate enrollment and cutoff in source batch")
        seen.add(source)
        projected[key] = dict(
            enrollment_id=key[0], cutoff=cutoff, model_hash=model_hash, model_version=version, status=status,
            synthetic_proxy_score=score, experimental_support_signal=signal, abstention_reason=reason, **values,
        )
    if seen != set(enrollment_map):
        raise ValueError("Every mapped enrollment must occur in the scoring batch")
    # Keep abstentions visible as missing evidence. Unflagged scores do not create review work.
    return [row for row in projected.values() if row["status"] == "abstained" or row["experimental_support_signal"]]


def import_alerts(db, batch, cohort_id, enrollment_map):
    rows = observations(batch, enrollment_map)
    requested = set(enrollment_map.values())
    allowed = set(db.scalars(
        select(Enrollment.id).join(Person, Person.id == Enrollment.person_id)
        .where(Enrollment.id.in_(requested), Enrollment.cohort_id == cohort_id,
               Enrollment.estado == "activa", Person.is_synthetic)
        .order_by(Enrollment.id).with_for_update(of=(Enrollment, Person))
    ))
    if allowed != requested:
        raise ValueError("Every destination must be an active synthetic enrollment in the selected demo cohort")
    if not rows:
        return 0
    statement = insert(RiskAlert).values(rows).on_conflict_do_nothing(
        constraint="uq_risk_alert_observation",
    ).returning(RiskAlert.id)
    return len(db.scalars(statement).all())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scores", required=True, type=Path)
    parser.add_argument("--cohort", required=True)
    parser.add_argument("--enrollment-map", required=True, type=Path)
    args = parser.parse_args()
    batch = json.loads(args.scores.read_text(encoding="utf-8"))
    mapping = {source: UUID(destination) for source, destination in
               json.loads(args.enrollment_map.read_text(encoding="utf-8")).items()}
    with SessionLocal.begin() as db:
        inserted = import_alerts(db, batch, args.cohort, mapping)
    print(f"Synthetic observations imported: {inserted}")


if __name__ == "__main__":
    main()
