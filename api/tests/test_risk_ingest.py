"""KAN-66: offline synthetic scores become reviewable alerts, only for synthetic people and only when asked."""
import copy
import json
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.modules.audit.models import AuditEvent
from app.modules.identity.models import Person
from app.modules.learning.models import Enrollment
from app.modules.risk.ingest import IngestError, parse_row, store_alerts
from app.modules.risk.models import RiskAlert
from scripts.import_risk_alerts import main
from tests.conftest import DOCENTE, login

HASH = "b" * 64
SIGNALS = [{"feature": name, "observed_value": value} for name, value in (
    ("unjustified_absence_days", 2.0), ("justified_absence_days", 1.0), ("attendance_unknown_fraction", 0.1), ("mean_competency_level", 2.5))]


def row(fixture="synthetic-person-0001-enrollment", **changes):
    values = {"person_id": "synthetic-person-0001", "enrollment_id": fixture, "cohort_id": "synthetic-cohort-a", "cutoff": "2026-11-24",
              "model_hash": HASH, "synthetic_only": True, "validated_for_people": False, "human_review_only": True,
              "status": "scored", "synthetic_proxy_score": 0.42, "experimental_support_signal": True,
              "abstention_reason": None, "signals": copy.deepcopy(SIGNALS)}
    return {**values, **changes}


def payload(*rows, **changes):
    return {"synthetic_only": True, "human_review_only": True, "validated_for_people": False, "threshold_accepted_by_po": False,
            "model_hash": HASH, "rows": list(rows), **changes}


@pytest.fixture
def enrollment_ids(db):
    return [str(item) for item in db.scalars(select(Enrollment.id).where(Enrollment.cohort_id == "COH-IA", Enrollment.estado == "activa")
                                             .order_by(Enrollment.id))]


def alerts(db):
    return db.scalar(select(func.count()).select_from(RiskAlert))


def test_a_scored_and_an_abstained_row_become_alerts_a_teacher_can_open(client, db, enrollment_ids):
    abstained = row("fixture-b", status="abstained", synthetic_proxy_score=None, experimental_support_signal=None,
                    abstention_reason="insufficient_exposure_proposed_minimum", enrollment_id="synthetic-person-0002-enrollment")
    report = store_alerts(db, payload(row(), abstained), {"synthetic-person-0001-enrollment": enrollment_ids[0],
                                                           "synthetic-person-0002-enrollment": enrollment_ids[1]}, "synthetic-baseline-v1")
    assert (report.created, report.unchanged) == (2, 0)
    listing = client.get("/api/v1/cohorts/COH-IA/risk-alerts", headers=login(client, DOCENTE)).json()
    assert listing["total"] == 2
    scored = next(item for item in listing["items"] if item["status"] == "scored")
    assert scored["experimental_support_signal"] is True and scored["review_state"] == "pending"
    assert scored["unjustified_absence_days"] == 2.0 and scored["model_version"] == "synthetic-baseline-v1"


def test_running_it_twice_changes_nothing_and_never_resets_a_review(db, enrollment_ids):
    mapping = {"synthetic-person-0001-enrollment": enrollment_ids[0]}
    store_alerts(db, payload(row()), mapping, "v1")
    alert = db.scalar(select(RiskAlert))
    alert.review_state = "in_review"
    db.commit()
    report = store_alerts(db, payload(row()), mapping, "v1")
    assert (report.created, report.unchanged) == (0, 1)
    assert db.scalar(select(RiskAlert)).review_state == "in_review" and alerts(db) == 1


def test_stored_evidence_is_never_edited_in_place(db, enrollment_ids):
    mapping = {"synthetic-person-0001-enrollment": enrollment_ids[0]}
    store_alerts(db, payload(row()), mapping, "v1")
    with pytest.raises(IngestError, match="already exists with other values"):
        store_alerts(db, payload(row(synthetic_proxy_score=0.9)), mapping, "v1")
    assert float(db.scalar(select(RiskAlert.synthetic_proxy_score))) == 0.42


def test_replaying_scores_uses_the_same_precision_as_postgresql(db, enrollment_ids):
    scored = row(synthetic_proxy_score=0.12345675)
    for signal, value in zip(scored["signals"], (2.125, 1.335, 0.12345675, 2.3333333), strict=True):
        signal["observed_value"] = value
    mapping = {scored["enrollment_id"]: enrollment_ids[0]}
    assert store_alerts(db, payload(scored), mapping, "v1").created == 1
    stored = db.scalar(select(RiskAlert))
    assert stored.unjustified_absence_days == Decimal("2.13")
    assert stored.justified_absence_days == Decimal("1.34")
    assert stored.attendance_unknown_fraction == Decimal("0.1234568")
    assert stored.mean_competency_level == Decimal("2.33")
    assert stored.synthetic_proxy_score == Decimal("0.1234568")
    assert store_alerts(db, payload(scored), mapping, "v1").unchanged == 1

    scored["signals"][-1]["observed_value"] = 2.34
    with pytest.raises(IngestError, match="already exists with other values"):
        store_alerts(db, payload(scored), mapping, "v1")
    assert alerts(db) == 1


def test_importing_a_batch_emitted_by_the_offline_scorer(db, enrollment_ids):
    # Keep one emitted row so the API suite can run with its own dependencies.
    scores = json.loads((Path(__file__).parent / "fixtures" / "dropout_scores.json").read_text(encoding="utf-8"))
    scored = scores["rows"][0]
    mapping = {scored["enrollment_id"]: enrollment_ids[0]}

    assert store_alerts(db, scores, mapping, "v1").created == 1
    assert db.scalar(select(RiskAlert.cutoff)) == date(2026, 7, 25)
    assert store_alerts(db, scores, mapping, "v1").unchanged == 1


@pytest.mark.parametrize("cutoff", ["2026-07-25", "2026-07-25T00:00:00Z", "2026-07-26T01:15:00+02:00"])
def test_cutoffs_are_stored_as_utc_dates(cutoff):
    assert parse_row(row(cutoff=cutoff), HASH)["cutoff"] == date(2026, 7, 25)


@pytest.mark.parametrize(("scores", "message"), [
    (None, "scores must be an object with a rows list"),
    (payload(rows=None), "scores must be an object with a rows list"),
    (payload(rows={}), "scores must be an object with a rows list"),
    (payload(row(), None), "row 2: expected an object"),
    (payload(row(signals=[None])), "row 1: signals must be a list of objects"),
    (payload(row(signals=SIGNALS + [SIGNALS[0]])), "row 1: signals are not the expected four"),
])
def test_malformed_scores_are_rejected_without_writing(db, enrollment_ids, scores, message):
    mapping = {row()["enrollment_id"]: enrollment_ids[0]}
    with pytest.raises(IngestError, match=message):
        store_alerts(db, scores, mapping, "v1")
    assert alerts(db) == 0


def test_one_bad_row_stores_nothing(db, enrollment_ids):
    mapping = {"synthetic-person-0001-enrollment": enrollment_ids[0]}
    with pytest.raises(IngestError) as caught:
        store_alerts(db, payload(row(), row("synthetic-person-0009-enrollment")), mapping, "v1")
    assert "row 2: no database enrollment mapped to it" in caught.value.problems
    assert alerts(db) == 0


def test_real_inactive_or_unknown_enrollments_are_refused(db, enrollment_ids):
    mapping = {"synthetic-person-0001-enrollment": enrollment_ids[0]}
    person = db.get(Person, db.get(Enrollment, enrollment_ids[0]).person_id)
    person.is_synthetic = False
    db.commit()
    with pytest.raises(IngestError, match="not synthetic"):
        store_alerts(db, payload(row()), mapping, "v1")
    person.is_synthetic = True
    db.get(Enrollment, enrollment_ids[0]).estado = "baja_voluntaria"
    db.commit()
    with pytest.raises(IngestError, match="not active"):
        store_alerts(db, payload(row()), mapping, "v1")
    with pytest.raises(IngestError, match="not an enrollment id"):
        store_alerts(db, payload(row()), {"synthetic-person-0001-enrollment": "not-a-uuid"}, "v1")
    assert alerts(db) == 0


def test_dry_run_stores_nothing_and_a_real_run_leaves_an_audit_event(db, enrollment_ids):
    mapping = {"synthetic-person-0001-enrollment": enrollment_ids[0]}
    assert store_alerts(db, payload(row()), mapping, "v1", dry_run=True).dry_run and alerts(db) == 0
    store_alerts(db, payload(row()), mapping, "v1")
    event = db.scalar(select(AuditEvent).where(AuditEvent.action == "risk.alerts_imported"))
    assert event.meta == {"created": 1, "unchanged": 0, "model_version": "v1", "model_hash": HASH} and event.target_id == HASH[:16]


@pytest.mark.parametrize("changes", [
    {"synthetic_only": False}, {"human_review_only": False}, {"validated_for_people": True}, {"model_hash": "short"}, {"model_hash": "B" * 64},
])
def test_a_file_not_marked_synthetic_or_without_provenance_is_refused(db, enrollment_ids, changes):
    with pytest.raises(IngestError):
        store_alerts(db, payload(row(), **changes), {"synthetic-person-0001-enrollment": enrollment_ids[0]}, "v1")
    assert alerts(db) == 0


@pytest.mark.parametrize("changes", [
    {"person_id": "real-person-1"}, {"model_hash": "c" * 64}, {"cutoff": "24/11/2026"}, {"status": "maybe"},
    {"cutoff": "2026-07-25T00:00:00"}, {"cutoff": "0001-01-01T00:00:00+01:00"},
    {"synthetic_proxy_score": 1.5}, {"synthetic_proxy_score": None}, {"synthetic_proxy_score": True},
    {"experimental_support_signal": None}, {"abstention_reason": "x"}, {"signals": SIGNALS[:3]},
    {"status": "abstained"}, {"status": "abstained", "synthetic_proxy_score": 0.3, "abstention_reason": "x"},
])
def test_invalid_rows_are_rejected(changes):
    with pytest.raises(ValueError):
        parse_row(row(**changes), HASH)


def test_a_signal_outside_its_range_is_rejected():
    signals = [{**item, "observed_value": 4 if item["feature"] == "mean_competency_level" else item["observed_value"]} for item in SIGNALS]
    with pytest.raises(ValueError, match="mean_competency_level"):
        parse_row(row(signals=signals), HASH)


def test_a_missing_signal_value_is_kept_as_unknown_not_as_zero():
    signals = [{**item, "observed_value": None if item["feature"] == "mean_competency_level" else item["observed_value"]} for item in SIGNALS]
    assert parse_row(row(signals=signals), HASH)["mean_competency_level"] is None


def test_the_command_reports_what_it_did(db, enrollment_ids, tmp_path, capsys):
    scores, mapping = tmp_path / "scores.json", tmp_path / "mapping.json"
    scores.write_text(json.dumps(payload(row())))
    mapping.write_text(json.dumps({"synthetic-person-0001-enrollment": enrollment_ids[0]}))
    args = ["--scores", str(scores), "--mapping", str(mapping), "--model-version", "v1"]
    assert main([*args, "--dry-run"]) == 0 and "Would create 1" in capsys.readouterr().out
    assert main(args) == 0 and "Created 1" in capsys.readouterr().out
    mapping.write_text("{}")
    assert main(args) == 1 and "no database enrollment mapped" in capsys.readouterr().err
    mapping.write_text("[]")
    assert main(args) == 1 and "enrollment mapping must be an object" in capsys.readouterr().err
    scores.write_text("{")
    assert main(args) == 1 and "Nothing was stored" in capsys.readouterr().err
