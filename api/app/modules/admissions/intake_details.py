"""KAN-42: the extra data of the public form (KAN-231 fields and the course knowledge check).

Both are stored next to the application, in the same transaction, and shown only in the application detail. Protected
groups (KAN-107 G3/G6) reach only administration and selection. The knowledge check result is orientative: it never
changes the stage, never ranks and never excludes.
"""

from collections.abc import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import UserFacingError
from app.core.authz import PROTECTED_INTAKE_PERMISSION, Principal, Scope
from app.modules.admissions.knowledge_check import DONT_KNOW, DONT_KNOW_TEXT, bank_for, score
from app.modules.admissions.models import Application, ApplicationKnowledgeCheck, ApplicationProfile
from app.modules.admissions.schemas import (
    ApplicationCreate, ApplicationProfileOut, KnowledgeCheckOut, KnowledgeOption, KnowledgeQuestion, KnowledgeResult,
)
from app.modules.catalog.models import Call
from app.modules.catalog.publication_policy import require_published

CALL_WITHOUT_CHECK = "Esta formación no tiene prueba de nivel."


def public_knowledge_check(db: Session, call_id: str) -> KnowledgeCheckOut:
    """The questions of an open, published call's course, without the correct answers."""
    call = db.get(Call, call_id)
    require_published(call)
    bank = bank_for(call.program_id)
    if call.estado != "abierta" or bank is None:
        raise UserFacingError(404, "knowledge_check_not_available", CALL_WITHOUT_CHECK)
    questions = [
        KnowledgeQuestion(id=q.id, texto=q.text,
                          opciones=[KnowledgeOption(id=oid, texto=text) for oid, text in q.options] + [KnowledgeOption(id=DONT_KNOW, texto=DONT_KNOW_TEXT)])
        for q in bank.questions
    ]
    return KnowledgeCheckOut(bank_id=bank.id, titulo=bank.title, ejemplo="-ejemplo-" in bank.id, preguntas=questions)


def details_writer(db: Session, body: ApplicationCreate) -> Callable[[Application], None] | None:
    """Validates the extra data BEFORE the application is created, and returns what stores it afterwards.

    A wrong test answer must fail the request, not leave an application without its test.
    """
    knowledge = None
    if body.prueba_nivel is not None:
        call = db.get(Call, body.call_id)
        bank = bank_for(call.program_id) if call is not None else None
        if call is not None and bank is None:
            raise UserFacingError(422, "knowledge_check_not_available", CALL_WITHOUT_CHECK)
        if bank is not None:
            knowledge = (bank.id, dict(body.prueba_nivel), *score(bank, body.prueba_nivel))
    if body.perfil is None and knowledge is None:
        return None

    def add(app: Application) -> None:
        if body.perfil is not None:
            db.add(ApplicationProfile(application_id=app.id, **body.perfil.model_dump(exclude={"acepta_terminos"})))
        if knowledge is not None:
            bank_id, answers, correct, total, level = knowledge
            db.add(ApplicationKnowledgeCheck(application_id=app.id, bank_id=bank_id, answers=answers, correct=correct, total=total, level=level))

    return add


def knowledge_result(db: Session, application_id) -> KnowledgeResult | None:
    row = db.get(ApplicationKnowledgeCheck, application_id)
    return KnowledgeResult(level=row.level, correct=row.correct, total=row.total) if row else None


def profile_out(db: Session, actor: Principal, application: Application, call: Call) -> ApplicationProfileOut | None:
    row = db.scalar(select(ApplicationProfile).where(ApplicationProfile.application_id == application.id))
    if row is None:
        return None
    protected = actor.can(PROTECTED_INTAKE_PERMISSION, Scope(program_id=call.program_id, call_id=call.id))
    return ApplicationProfileOut(
        telefono=row.telefono, anio_nacimiento=row.anio_nacimiento, provincia=row.provincia, horas_semanales=row.horas_semanales,
        experiencia_programacion=row.experiencia_programacion, acceso_ordenador=row.acceso_ordenador,
        protegidos_visibles=protected,
        nacionalidad=row.nacionalidad if protected else None,
        pais_nacimiento=row.pais_nacimiento if protected else None,
        genero=row.genero if protected else None,
        situacion=list(row.situacion) if protected else None,
        terminos_aceptados_at=row.terminos_aceptados_at,
    )

