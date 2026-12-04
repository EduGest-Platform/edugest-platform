"""Generate declared hypothetical scenarios; these are not exports of application/automation tables."""
import argparse
import json
from pathlib import Path


EXAMPLE_CASE_COUNTS = (100, 101)


def scenario(mixed=False, *, case_count=100):
    if type(case_count) is not int or case_count not in EXAMPLE_CASE_COUNTS:
        raise ValueError("Choose the 100-case baseline or the 101-case A9 example")
    occurrences, evidence = [], []
    for index in range(case_count):
        application_id = f"synthetic-case-{index:03d}"
        for task_type in ("documentation", "exercises"):
            task_id = f"synthetic-{task_type}-{index:03d}"
            automated = mixed and (task_type == "documentation" or index < case_count // 2)
            evidence_id = f"synthetic-completion-{task_type}-{index:03d}" if automated else None
            occurrences.append({"application_id": application_id, "task_id": task_id, "task_type": task_type,
                                "eligible": True, "automated": automated, "evidence_id": evidence_id})
            if automated:
                evidence.append({"id": evidence_id, "kind": "hypothetical_completion", "application_id": application_id,
                                 "task_id": task_id, "task_type": task_type})
    return {
        "schema_version": 1, "synthetic_only": True,
        "scenario_id": f"synthetic-mixed-{case_count}" if mixed else f"synthetic-manual-only-{case_count}",
        "catalogue": {"version": "synthetic-example-v1", "unit": "per_task_occurrence",
                      "approval": "hypothetical_not_approved", "manual_minutes": {"documentation": 10, "exercises": 20}},
        "occurrences": occurrences, "evidence": evidence,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--case-count", type=int, choices=EXAMPLE_CASE_COUNTS, default=100,
                        help="101 exercises A9 volume only; it is not acceptance or measured evidence.")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for mixed in (False, True):
        payload = scenario(mixed, case_count=args.case_count)
        (args.out / (payload["scenario_id"] + ".json")).write_text(
            json.dumps(payload, sort_keys=True, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
