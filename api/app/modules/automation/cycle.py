"""Plan one bounded automation cycle without persistence, scheduling or delivery."""

from dataclasses import dataclass
from datetime import datetime

from app.modules.automation.engine import (
    Policy,
    Proposal,
    Task,
    TaskKind,
    identifier,
    propose,
    require_timezone,
)

MAX_CYCLE_TASKS = 100


@dataclass(frozen=True)
class CycleCandidate:
    task: Task
    stage: str


@dataclass(frozen=True)
class CatalogueSnapshot:
    """Eligibility supplied by a trusted caller, not an authorization decision."""

    call_id: str
    version: str
    eligibility: frozenset[tuple[str, TaskKind]]
    approved: bool = False


def plan_cycle(
    candidates: tuple[CycleCandidate, ...],
    *,
    policy: Policy,
    catalogue: CatalogueSnapshot | None,
    now: datetime,
) -> tuple[Proposal, ...]:
    """Filter one trusted call snapshot and reuse the engine's idempotency keys.

    A future adapter must derive the stage and catalogue from authorized server
    data and recheck eligibility before persisting a proposal transactionally.
    """
    require_timezone(now)
    if len(candidates) > MAX_CYCLE_TASKS:
        raise ValueError("Automation cycle exceeds the batch limit")
    if not policy.enabled or catalogue is None or catalogue.approved is not True:
        return ()
    if catalogue.call_id != policy.call_id:
        raise ValueError("Catalogue outside policy call scope")
    identifier(catalogue.version)

    eligible = []
    seen = set()
    for candidate in candidates:
        task = candidate.task
        if task.call_id != policy.call_id:
            raise ValueError("Task outside policy call scope")
        identity = (task.application_id, task.task_id)
        if identity in seen:
            raise ValueError("Duplicate task in cycle snapshot")
        seen.add(identity)
        if (candidate.stage, task.kind) in catalogue.eligibility:
            eligible.append(task)

    return propose(eligible, policy, now)
