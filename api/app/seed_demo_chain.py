"""KAN-79: data that lets the demo follow one admitted person into the cohort fed by the open IA call.

The upcoming cohort starts empty: no teacher, no competency tree and no activity, so nobody could follow the person who
is admitted into it. This adds those three things, only when GISTAR_DEMO_CHAIN is on and never in production.
It follows the rule of the academic seed: it creates what is missing and never changes an existing row, so a teacher
role that somebody revoked stays revoked.
"""

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import audit
from app.core.config import settings
from app.core.db import utcnow
from app.core.security import hash_password
from app.modules.catalog.models import Call, Cohort
from app.modules.competencies.models import CohortCompetencyFramework, CompetencyFramework
from app.modules.identity.models import RoleAssignment, User
from app.modules.requirements.models import CallRequirement
from app.seed_academic import TEACHER_EMAIL, _assignment

DEMO_COHORT_IDS = ("COH-IA-2027A", "COH-DATA-2027A")
DEMO_COHORT_ID = DEMO_COHORT_IDS[0]
DEMO_CALL_IDS = ("CONV-IA-2027A", "CONV-DATA-2027A")
AUTHOR_EMAIL = "admin@gistar.example"
# Synthetic requirements so the dossier has something to review. None asks for sensitive data.
DEMO_REQUIREMENTS = (
    ("demo-horario", "horario", "Puede asistir en el horario del programa", "required"),
    ("demo-equipo", "equipo", "Dispone de ordenador y conexión", "required"),
    ("demo-base", "base", "Maneja el ordenador con soltura", "recommended"),
)
# Staff the base seed does not have. «Laura» shows one person holding two roles (PO 30/11/2026).
DEMO_STAFF = (
    ("seleccion.data@gistar.example", "Selección Data (demo)", (("seleccion", "call", "CONV-DATA-2027A"),)),
    ("laura@gistar.example", "Laura · captación y selección (demo)", (
        ("captacion", "program", "P-IA"), ("captacion", "program", "P-DATA"),
        ("seleccion", "call", "CONV-IA-2027A"), ("seleccion", "call", "CONV-DATA-2027A"),
    )),
)
# Shaped like a task of seed.json, so the same helper builds the activity. The deadline falls after the defence (10/12).
DEMO_TASK = {
    "id": "DEMO-E2E-1",
    "nombre": "Reto de entrada: consulta de datos documentada",
    "fecha_entrega": date(2026, 12, 18).isoformat(),
    "rubrica": [
        "La consulta responde a la pregunta planteada",
        "El repositorio explica cómo reproducir el resultado",
        "Las decisiones técnicas están justificadas",
    ],
}


def demo_chain_enabled() -> bool:
    return settings.demo_chain and settings.environment != "production"


def load_demo_chain(db: Session) -> dict[str, int]:
    """Creates the missing demo fixtures and returns how many of each it created (all 0 on a rerun or when disabled)."""
    created = {"staff": 0, "roles": 0, "pins": 0, "assignments": 0, "requirements": 0}
    if not demo_chain_enabled():
        return created
    created["staff"] = _create_demo_staff(db)
    teacher = db.scalar(select(User).where(User.email == TEACHER_EMAIL, User.is_active))
    if teacher is not None:
        for cohort_id in DEMO_COHORT_IDS:
            cohort = db.get(Cohort, cohort_id)
            if cohort is None:
                continue
            created["roles"] += _grant_teacher_role(db, teacher, cohort)
            created["pins"] += _pin_published_framework(db, teacher, cohort)
            created["assignments"] += _assignment(db, DEMO_TASK, cohort, teacher)[1]
    created["requirements"] = sum(_add_requirements(db, call_id) for call_id in DEMO_CALL_IDS)
    db.commit()
    return created


def _add_requirements(db: Session, call_id: str) -> int:
    """Only for a call without any requirement: definitions somebody wrote are never mixed with demo ones."""
    if db.get(Call, call_id) is None:
        return 0
    if db.scalar(select(CallRequirement.id).where(CallRequirement.call_id == call_id).limit(1)) is not None:
        return 0
    # Every definition has an author. These are attributed to the demo administration account.
    author_id = db.scalar(select(User.id).where(User.email == AUTHOR_EMAIL))
    if author_id is None:
        return 0
    for ref, code, label, kind in DEMO_REQUIREMENTS:
        db.add(CallRequirement(call_id=call_id, ref=ref, code=code, version=1, label=label, kind=kind,
                               created_by=author_id))
    return len(DEMO_REQUIREMENTS)


def _create_demo_staff(db: Session) -> int:
    """Only accounts that do not exist yet: an account somebody changed or deactivated is left as it is."""
    created = 0
    password_hash = None
    for email, name, roles in DEMO_STAFF:
        if db.scalar(select(User.id).where(User.email == email)) is not None:
            continue
        if any(db.get(Call, scope_id) is None for _, kind, scope_id in roles if kind == "call"):
            continue
        password_hash = password_hash or hash_password(settings.demo_password)
        user = User(email=email, display_name=name, password_hash=password_hash)
        db.add(user)
        db.flush()
        for role, scope_type, scope_id in roles:
            db.add(RoleAssignment(user_id=user.id, role=role, scope_type=scope_type, scope_id=scope_id))
        audit.record(db, None, "demo.staff_account_seeded", "user", str(user.id))
        created += 1
    return created


def _grant_teacher_role(db: Session, teacher: User, cohort: Cohort) -> int:
    # Any earlier row counts, revoked ones included: the seed must never give back access that a person removed.
    earlier = db.scalar(select(RoleAssignment.id).where(
        RoleAssignment.user_id == teacher.id, RoleAssignment.role == "docente",
        RoleAssignment.scope_type == "cohort", RoleAssignment.scope_id == cohort.id,
    ).limit(1))
    if earlier is not None:
        return 0
    db.add(RoleAssignment(user_id=teacher.id, role="docente", scope_type="cohort", scope_id=cohort.id))
    audit.record(db, None, "demo.teacher_role_seeded", "cohort", cohort.id, user_id=str(teacher.id))
    return 1


def _pin_published_framework(db: Session, teacher: User, cohort: Cohort) -> int:
    if db.get(CohortCompetencyFramework, cohort.id) is not None:
        return 0
    framework = db.scalar(select(CompetencyFramework).where(
        CompetencyFramework.program_id == cohort.program_id, CompetencyFramework.estado == "publicada"))
    if framework is None:
        return 0
    db.add(CohortCompetencyFramework(cohort_id=cohort.id, framework_id=framework.id, assigned_by=teacher.id,
                                     assigned_at=utcnow()))
    return 1
