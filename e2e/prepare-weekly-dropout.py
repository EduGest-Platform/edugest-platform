"""Load one generated signal into an isolated Compose database and verify the review."""
import json
import os
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

from sqlalchemy import select

from app import models  # noqa: F401
from app.core.config import settings
from app.core.db import SessionLocal
from app.modules.identity.models import Person
from app.modules.learning.models import Enrollment
from app.modules.risk.ingest import store_alerts
from app.modules.risk.models import Intervention, RiskAlert


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def main():
    db_url = urlsplit(settings.database_url)
    require(
        os.environ.get("GISTAR_E2E_FIXTURE") == "disposable-synthetic"
        and settings.environment == "local"
        and (db_url.hostname, db_url.path) == ("db", "/gistar"),
        "Refusing to use anything other than the disposable local Compose database",
    )
    scores = json.loads(Path("/tmp/weekly-dropout-scores.json").read_text(encoding="utf-8"))
    require(
        scores.get("synthetic_only") is True
        and scores.get("human_review_only") is True
        and scores.get("validated_for_people") is False
        and scores.get("threshold_accepted_by_po") is False,
        "Expected synthetic, unvalidated scores for human review",
    )
    signal = next(
        (row for row in scores["rows"]
         if row["status"] == "scored" and row["experimental_support_signal"] is True),
        None,
    )
    require(signal is not None, "The weekly synthetic batch did not produce a reviewable signal")
    with SessionLocal() as db:
        enrollment = db.scalars(
            select(Enrollment).join(Person, Person.id == Enrollment.person_id)
            .where(Enrollment.cohort_id == "COH-IA", Person.legacy_ref == "E-001", Person.is_synthetic)
        ).one()
        require(enrollment.estado == "activa", "The synthetic demo enrollment must be active")
        if os.environ.get("GISTAR_WEEKLY_DROPOUT_STEP") == "verify":
            alert = db.scalars(select(RiskAlert).where(RiskAlert.enrollment_id == enrollment.id)).one()
            require(
                alert.review_state == "closed" and alert.model_hash == scores["model_hash"]
                and alert.model_version == scores["model_version"] and alert.experimental_support_signal is True,
                "The browser must close the alert created by the weekly model",
            )
            kinds = Counter(db.scalars(select(Intervention.kind).where(Intervention.alert_id == alert.id)))
            require(kinds == {"support": 1, "closure": 1}, "Expected one support note and one closure, without duplicates")
            print(json.dumps({"closed": 1, "support_notes": 1, "enrollment_still_active": True}))
        else:
            require(os.environ.get("GISTAR_WEEKLY_DROPOUT_STEP") == "import", "Unknown fixture operation")
            require(db.scalar(select(RiskAlert.id).limit(1)) is None, "A fresh database with no alerts is required")
            batch = {**scores, "rows": [signal]}
            # Explicit demo pairing, not a match between actual people. Only one signal enters the sandbox.
            mapping = {signal["enrollment_id"]: str(enrollment.id)}
            first = store_alerts(db, batch, mapping, scores["model_version"])
            repeat = store_alerts(db, batch, mapping, scores["model_version"])
            require((first.created, first.unchanged, repeat.created, repeat.unchanged) == (1, 0, 0, 1),
                    "Expected one imported alert and no extra alert on repeat")
            print(json.dumps({"created": first.created, "repeat_created": repeat.created,
                              "repeat_unchanged": repeat.unchanged, "model_hash": scores["model_hash"]}))


if __name__ == "__main__":
    main()
