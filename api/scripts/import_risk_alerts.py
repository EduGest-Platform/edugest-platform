"""KAN-66: stores offline synthetic scores as alerts for teacher review.

Run from api/:
  python -m scripts.import_risk_alerts --scores ../ml/artifacts/demo/scores.json --mapping mapping.json \\
      --model-version synthetic-baseline-v1 [--dry-run]
  python -m scripts.import_risk_alerts --list-enrollments COH-IA     # helps to write the mapping

`mapping.json` is {"<enrollment_id in scores.json>": "<enrollment uuid in the database>"}. Nothing is guessed:
a row without a mapping stops the whole import. Only synthetic people with an active enrollment are accepted.
"""

import argparse
import json
import sys
from pathlib import Path

from sqlalchemy import select

from app.core.db import SessionLocal
from app.modules.identity.models import Person
from app.modules.learning.models import Enrollment
from app.modules.risk.ingest import IngestError, store_alerts


def list_enrollments(cohort_id: str) -> None:
    with SessionLocal() as db:
        rows = db.execute(select(Enrollment.id, Person.display_name).join(Person, Person.id == Enrollment.person_id)
                          .where(Enrollment.cohort_id == cohort_id, Enrollment.estado == "activa", Person.is_synthetic)
                          .order_by(Person.display_name)).all()
    for enrollment_id, name in rows:
        print(f"{enrollment_id}\t{name}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Store synthetic scores as reviewable alerts (no real people).")
    parser.add_argument("--scores", type=Path)
    parser.add_argument("--mapping", type=Path)
    parser.add_argument("--model-version")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--list-enrollments", metavar="COHORT_ID")
    args = parser.parse_args(argv)
    if args.list_enrollments:
        list_enrollments(args.list_enrollments)
        return 0
    if not (args.scores and args.mapping and args.model_version):
        parser.error("--scores, --mapping and --model-version are required")
    try:
        payload = json.loads(args.scores.read_text(encoding="utf-8"))
        mapping = json.loads(args.mapping.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        print(f"Nothing was stored: {error}", file=sys.stderr)
        return 1
    with SessionLocal() as db:
        try:
            report = store_alerts(db, payload, mapping, args.model_version, dry_run=args.dry_run)
        except IngestError as error:
            db.rollback()
            print("Nothing was stored:", *error.problems, sep="\n  - ", file=sys.stderr)
            return 1
    print(f"{'Would create' if report.dry_run else 'Created'} {report.created}; unchanged {report.unchanged}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
