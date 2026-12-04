"""Loads the synthetic dataset shared with the web prototype (src/gistar/seed.json).

Usage: python -m app.seed [--reset]
Idempotent: skips when programs already exist unless --reset is given.
"""

import json
import sys
from datetime import date
from pathlib import Path

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.modules.admissions.models import Application, ApplicationEvent
from app.modules.catalog.models import Call, Cohort, Program
from app.modules.identity.models import Person, RoleAssignment, User
from app.modules.learning.models import Enrollment
from app.modules.selection.scoring import add_default_criteria
from app.seed_academic import load_academic
from app.seed_demo_chain import load_demo_chain

CALLS = [
    # id, program, nombre, prefix, opens, closes, plazas, estado, cohort fed
    ("CONV-IA-2026B", "P-IA", "Convocatoria IA aplicada · otoño 2026", "IA26B", date(2026, 6, 1), date(2026, 7, 31), 25, "cerrada", "COH-IA"),
    ("CONV-DATA-2026B", "P-DATA", "Convocatoria Data y automatización · otoño 2026", "DA26B", date(2026, 6, 1), date(2026, 7, 31), 25, "cerrada", "COH-DATA"),
    ("CONV-IA-2027A", "P-IA", "Convocatoria IA aplicada · primavera 2027", "IA27A", date(2026, 10, 15), date(2026, 12, 15), 25, "abierta", None),
    ("CONV-DATA-2027A", "P-DATA", "Convocatoria Data y automatización · primavera 2027", "DA27A", date(2026, 10, 15), date(2026, 12, 15), 25, "abierta", None),
    # Somos F5 programmes (public names). Dates and places are synthetic demo values, not the real calendar.
    ("CONV-AI4I-2027A", "P-F5-AI4I", "AI 4 Inclusion · 2027", "AI4I27", date(2026, 11, 15), date(2027, 1, 31), 30, "abierta", None),
    ("CONV-CYBER-2027A", "P-F5-CYBER", "Cyber Workforce · 2027", "CYB27", date(2026, 11, 15), date(2027, 1, 31), 30, "abierta", None),
    ("CONV-IMPIA-2027A", "P-F5-IMPULSIA", "ImpulsIA · 2027", "IMP27", date(2026, 11, 15), date(2027, 2, 15), 25, "abierta", None),
    ("CONV-AIJUMP-2027A", "P-F5-AIJUMP", "AI Jump! · 2027", "JMP27", date(2026, 11, 15), date(2027, 2, 15), 30, "abierta", None),
    ("CONV-EMPLEO-2027A", "P-F5-EMPLEO", "¡Impulsa tu empleabilidad! · 2027", "EMP27", date(2026, 11, 15), date(2027, 2, 28), 25, "abierta", None),
    ("CONV-SAGE-2027A", "P-F5-SAGE", "Sage AI Training · 2027", "SAG27", date(2026, 11, 15), date(2027, 2, 28), 30, "abierta", None),
    ("CONV-SKODE-2027A", "P-F5-SUPERKODE", "SuperKode · 2027", "SKD27", date(2026, 11, 15), date(2027, 3, 15), 20, "abierta", None),
    ("CONV-ZING-2027A", "P-F5-ZING", "Capacitaciones Zing · 2027", "ZNG27", date(2026, 11, 15), date(2027, 3, 15), 20, "abierta", None),
    ("CONV-BACKEND-2025", "P-F5-BACKEND", "Bootcamp BackEnd & DevOps · 2025", "BKD25", date(2025, 1, 15), date(2025, 2, 28), 25, "cerrada", None),
]
OPEN_CALL = {"P-IA": "CONV-IA-2027A", "P-DATA": "CONV-DATA-2027A"}

# Cohorts fed by the open calls, still without coders: the final selection decision enrolls admitted people here
# (demo path inscription -> admission -> enrollment). Not in seed.json, so the academic seed leaves them empty.
UPCOMING_COHORTS = [
    ("COH-IA-2027A", "P-IA", "CONV-IA-2027A", "IA aplicada · primavera 2027", date(2027, 2, 1), date(2027, 6, 30)),
    ("COH-DATA-2027A", "P-DATA", "CONV-DATA-2027A", "Data y automatización · primavera 2027", date(2027, 2, 1), date(2027, 6, 30)),
    # Somos F5 open intakes: each one feeds its own synthetic cohort, so admitting someone never stops at «no cohort».
    ("COH-AI4I-2027A", "P-F5-AI4I", "CONV-AI4I-2027A", "AI 4 Inclusion · 2027", date(2027, 3, 1), date(2027, 6, 30)),
    ("COH-CYBER-2027A", "P-F5-CYBER", "CONV-CYBER-2027A", "Cyber Workforce · 2027", date(2027, 3, 1), date(2027, 6, 30)),
    ("COH-IMPIA-2027A", "P-F5-IMPULSIA", "CONV-IMPIA-2027A", "ImpulsIA · 2027", date(2027, 3, 1), date(2027, 6, 30)),
    ("COH-AIJUMP-2027A", "P-F5-AIJUMP", "CONV-AIJUMP-2027A", "AI Jump! · 2027", date(2027, 3, 1), date(2027, 6, 30)),
    ("COH-EMPLEO-2027A", "P-F5-EMPLEO", "CONV-EMPLEO-2027A", "¡Impulsa tu empleabilidad! · 2027", date(2027, 3, 15), date(2027, 7, 15)),
    ("COH-SAGE-2027A", "P-F5-SAGE", "CONV-SAGE-2027A", "Sage AI Training · 2027", date(2027, 3, 15), date(2027, 7, 15)),
    ("COH-SKODE-2027A", "P-F5-SUPERKODE", "CONV-SKODE-2027A", "SuperKode · 2027", date(2027, 4, 1), date(2027, 7, 31)),
    ("COH-ZING-2027A", "P-F5-ZING", "CONV-ZING-2027A", "Capacitaciones Zing · 2027", date(2027, 4, 1), date(2027, 7, 31)),
]

# Synthetic staff accounts: role + scope. Domain .example is reserved and never deliverable.
F5_SELECTION_EMAIL = "seleccion.ofertas@gistar.example"
STAFF = [
    ("admin@gistar.example", "Administración demo", [("admin", "global", None)]),
    ("captacion.ia@gistar.example", "Captación IA (demo)", [("captacion", "program", "P-IA")]),
    ("captacion.data@gistar.example", "Captación Data (demo)", [("captacion", "program", "P-DATA")]),
    ("seleccion.ia@gistar.example", "Selección IA (demo)", [("seleccion", "call", "CONV-IA-2027A")]),
    (F5_SELECTION_EMAIL, "Selección · nuevas formaciones (demo)", [
        ("seleccion", "call", call_id)
        for call_id, program_id, *_, state, _cohort in CALLS
        if program_id.startswith("P-F5-") and state == "abierta"
    ]),
    ("docente@gistar.example", "Docente demo", [("docente", "cohort", "COH-IA"), ("docente", "cohort", "COH-DATA")]),
    ("coordinacion@gistar.example", "Coordinación demo", [("coordinacion", "global", None)]),
]
# Person accounts (lifecycle states, no internal role).
PERSON_USERS = {"A-001": "Aspirante demo", "E-001": "Coder demo"}


def load_seed() -> dict:
    return json.loads(Path(settings.seed_path).read_text(encoding="utf-8"))


def reset(db: Session) -> None:
    tables = ["audit_event", "board_presence", "application_observation", "application_label", "application_mark", "identity_review", "admission_withdrawal", "call_places_change", "discussion_comment", "discussion_thread", "access_change_request", "staff_invitation", "staff_profile", "intervention", "risk_alert", "submission", "assignment", "competency_assessment", "cohort_competency_framework", "competency", "competency_framework", "attendance_record_revision", "attendance_record", "attendance_session", "selection_score", "selection_criterion", "selection_approval", "selection_decision", "preselection_decision", "requirement_review_revision", "requirement_review", "application_event", "enrollment", "application", "auth_session", "role_assignment", "app_user", "person", "cohort", "call", "program"]
    db.execute(text(f"TRUNCATE {', '.join(tables)} RESTART IDENTITY CASCADE"))
    db.commit()


def seed(db: Session) -> None:
    data = load_seed()
    for p in data["programas"]:
        db.add(Program(id=p["id"], nombre=p["nombre"], descripcion=p.get("descripcion", "")))
    db.flush()
    for cid, prog, nombre, prefix, opens, closes, plazas, estado, _ in CALLS:
        db.add(Call(id=cid, program_id=prog, nombre=nombre, codigo_prefix=prefix, opens_on=opens, closes_on=closes, plazas=plazas, estado=estado, publication_state="published"))
    db.flush()
    for cid, *_ in CALLS:
        add_default_criteria(db, cid)
    feeds = {c[8]: c[0] for c in CALLS if c[8]}
    for c in data["cohortes"]:
        db.add(Cohort(id=c["id"], program_id=c["programa_id"], call_id=feeds.get(c["id"]), nombre=c["nombre"], inicio=date.fromisoformat(c["inicio"]), fin=date.fromisoformat(c["fin"])))
    for cid, prog, call_id, nombre, inicio, fin in UPCOMING_COHORTS:
        db.add(Cohort(id=cid, program_id=prog, call_id=call_id, nombre=nombre, inicio=inicio, fin=fin))
    db.flush()

    persons: dict[str, Person] = {}
    for a in data["candidaturas"]:
        persons[a["id"]] = Person(display_name=a["nombre_ficticio"], email=a["email_demo"].lower(), legacy_ref=a["id"])
    for c in data["coders"]:
        persons[c["id"]] = Person(display_name=c["nombre_ficticio"], email=c["email_demo"].lower(), legacy_ref=c["id"])
    db.add_all(persons.values())
    db.flush()

    calls = {c.id: c for c in db.scalars(select(Call))}
    for a in data["candidaturas"]:
        if a["estado"] == "borrador":  # drafts live only in the browser; the aspirant applies through the form
            continue
        call = calls[OPEN_CALL[a["programa_id"]]]
        app = Application(
            codigo=f"{call.codigo_prefix}-{call.next_seq:04d}", legacy_ref=a["id"], person_id=persons[a["id"]].id, call_id=call.id, stage=a["estado"],
            motivacion=a["motivacion"], disponibilidad=a.get("disponibilidad") or "Flexible", acepta_datos_sinteticos=True,
        )
        call.next_seq += 1
        db.add(app)
        db.flush()
        db.add(ApplicationEvent(application_id=app.id, tipo="creada", resumen="Candidatura importada del dataset sintético"))
    for c in data["coders"]:
        db.add(Enrollment(person_id=persons[c["id"]].id, cohort_id=c["cohorte_id"], estado="activa"))

    pwd = hash_password(settings.demo_password)
    for email, name, roles in STAFF:
        u = User(email=email, display_name=name, password_hash=pwd)
        db.add(u)
        db.flush()
        for role, st, sid in roles:
            db.add(RoleAssignment(user_id=u.id, role=role, scope_type=st, scope_id=sid))
    for ref, name in PERSON_USERS.items():
        db.add(User(email=persons[ref].email, display_name=name, password_hash=pwd, person_id=persons[ref].id))
    db.commit()


def main() -> None:
    with SessionLocal() as db:
        if "--reset" in sys.argv:
            reset(db)
        if db.scalar(select(Program.id).limit(1)):
            print("Seed: datos base ya presentes (usa --reset para recargar)")
        else:
            seed(db)
            print("Seed: datos sintéticos cargados")
        # Always reconciled, so a database seeded before KAN-173 (staging) also gets the academic data without a reset.
        # It never adds the generated applications: those only come with seed() on an empty database.
        created = load_academic(db, load_seed())
        if not any(created.values()):
            print("Seed v2: datos académicos ya presentes")
        else:
            print(f"Seed v2 (solo lo que faltaba): {created['frameworks']} árboles de competencias, "
                  f"{created['pins']} cohortes asignadas, {created['assessments']} evaluaciones, "
                  f"{created['sessions']} sesiones, {created['records']} registros de asistencia, "
                  f"{created['assignments']} actividades y {created['submissions']} entregas")
        demo = load_demo_chain(db)
        if any(demo.values()):
            print(f"Demo de punta a punta: {demo['staff']} cuentas, {demo['roles']} roles docentes, "
                  f"{demo['pins']} árboles asignados y {demo['assignments']} actividades")


if __name__ == "__main__":
    main()
