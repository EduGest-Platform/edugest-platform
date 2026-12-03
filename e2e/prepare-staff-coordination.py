"""Prepare two synthetic Coordination accounts and distinct requests for KAN-257."""
import os

from sqlalchemy import select
from sqlalchemy.engine import make_url

from app import models  # noqa: F401 (register relationship targets)
from app.core.config import settings
from app.core.db import SessionLocal, utcnow
from app.modules.catalog.models import Cohort
from app.modules.identity.models import RoleAssignment, User
from app.modules.staff.models import AccessChangeRequest, StaffProfile

if (
    os.environ.get("GISTAR_E2E_FIXTURE") != "disposable-synthetic"
    or settings.environment != "local"
    or make_url(settings.database_url).host != "db"
):
    raise SystemExit("This fixture requires the disposable local Compose database")

fixtures = (
    ("coordinacion.kan257.ia@gistar.example", "COH-IA", "approved"),
    ("coordinacion.kan257.data@gistar.example", "COH-DATA", "requested"),
)

with SessionLocal() as db:
    admin = db.scalar(select(User).where(User.email == "admin@gistar.example"))
    coordinator = db.scalar(select(User).where(User.email == "coordinacion@gistar.example"))
    if not admin or not coordinator or any(db.get(Cohort, cohort) is None for _, cohort, _ in fixtures):
        raise SystemExit("Load the synthetic seed before preparing KAN-257")
    if db.scalar(select(User.id).where(User.email.in_([email for email, _, _ in fixtures]))):
        raise SystemExit("Use a fresh disposable database for this fixture")

    for email, cohort, state in fixtures:
        user = User(email=email, display_name=f"Coordinación sintética {cohort}",
                    password_hash=coordinator.password_hash)
        db.add(user)
        db.flush()
        db.add(RoleAssignment(user_id=user.id, role="coordinacion", scope_type="global", scope_id=None))
        profile = StaffProfile(user_id=user.id, state="active", created_by=admin.id)
        db.add(profile)
        db.flush()
        db.add(AccessChangeRequest(
            staff_profile_id=profile.id, requested_by=user.id, requested_role="docente",
            scope_type="cohort", scope_id=cohort, state=state,
            reviewed_by=admin.id if state == "approved" else None,
            reviewed_at=utcnow() if state == "approved" else None,
        ))
    db.commit()
