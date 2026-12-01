"""Import one real offline score into the disposable registration stack."""

import json
import os
from pathlib import Path

from sqlalchemy import select

from app.core.db import SessionLocal
from app.modules.identity.models import Person
from app.modules.learning.models import Enrollment
from import_dropout_alerts import import_alerts

if os.environ.get("GISTAR_E2E_FIXTURE") != "disposable-synthetic":
    raise RuntimeError("Refusing to modify a non-disposable environment")

batch = json.loads(Path("/tmp/dropout-scores.json").read_text(encoding="utf-8"))
row = next((row for row in batch["rows"] if row["experimental_support_signal"] is True), None)
if row is None:
    row = next(row for row in batch["rows"] if row["status"] == "abstained")
sample = {**batch, "rows": [row]}
with SessionLocal.begin() as db:
    enrollment_id = db.scalar(
        select(Enrollment.id).join(Person, Person.id == Enrollment.person_id)
        .where(Enrollment.cohort_id == "COH-IA", Enrollment.estado == "activa", Person.is_synthetic)
        .order_by(Enrollment.id).limit(1)
    )
    if enrollment_id is None:
        raise RuntimeError("Synthetic cohort must be seeded")
    mapping = {row["enrollment_id"]: enrollment_id}
    if import_alerts(db, sample, "COH-IA", mapping) != 1 or import_alerts(db, sample, "COH-IA", mapping) != 0:
        raise RuntimeError("Import must create exactly one alert and preserve it on retry")
