"""Server-side authorisation: permission = role + scope. Hiding buttons in the UI is never enough."""

from dataclasses import dataclass, field

from fastapi import HTTPException, status

from app.modules.identity.models import RoleAssignment, User

# Exceptions are visible to, and can be recorded by, every role below; only admissions staff also record met / not met.
REQUIREMENT_EXCEPTION_PERMISSIONS = {"requirements.read", "requirements.exception"}
REQUIREMENT_REVIEW_PERMISSIONS = {*REQUIREMENT_EXCEPTION_PERMISSIONS, "requirements.review"}
# End of pre-selection (KAN-153): the five internal profiles may read and decide, each only inside its own scope.
PRESELECTION_PERMISSIONS = {"preselection.read", "preselection.decide"}
# Admission decision (KAN-48, PO 19/11/2026): selección and coordinación decide by default; administration through the wildcard.
SELECTION_PERMISSIONS = {"selection.read", "selection.decide"}
# Melissa round 3 Q11: only administration (wildcard) changes the selection quorum of a call. No role grant on purpose.
SELECTION_POLICY_PERMISSION = "selection.configure"
# KAN-164 (PO 26/11/2026): selection, coordination and teachers record a resignation or withdrawal in their scope.
ADMISSION_WITHDRAW_PERMISSION = "admissions.withdraw"
# KAN-49: only selection and administration record that an admitted person accepted the place (PO 01/12/2026).
PLACE_ACCEPT_PERMISSION = "admissions.accept_place"
# KAN-164 (PO 26/11/2026): one person of captación, selection or coordination sets how long a released place is open.
SEAT_REUSE_POLICY_PERMISSION = "selection.seat_reuse.configure"
# KAN-164 (PO 27/11/2026): one person of captación, selection or coordination changes the number of places of a call.
CALL_PLACES_PERMISSION = "calls.places.configure"
# PO decision 19/11/2026: administration (wildcard) and captación edit the per-call silence policy.
PRESELECTION_POLICY_PERMISSION = "preselection.configure"

# KAN-275 (Melissa round 3 Q6): selección and coordinación register applications that arrive outside the public form.
# On its own it never grants reading a dossier.
APPLICATION_CREATE_PERMISSION = "applications.create"

# Academic follow-up (KAN-55, KAN-57): teachers work only on the cohorts they are assigned to.
ATTENDANCE_PERMISSIONS = {"attendance.read", "attendance.record"}
# PO 19/11/2026: coordination sees cohort attendance totals only, never per-person rows.
ATTENDANCE_AGGREGATE_PERMISSION = "attendance.aggregate"
COMPETENCY_PERMISSIONS = {"competencies.read", "competencies.configure", "competencies.assess"}
SUBMISSION_PERMISSIONS = {"submissions.read", "submissions.review"}
# PO 23/11/2026: like attendance, coordination only sees submission and competency totals, never per-person rows.
SUBMISSION_AGGREGATE_PERMISSION = "submissions.aggregate"
COMPETENCY_AGGREGATE_PERMISSION = "competencies.aggregate"
# Melissa round 3 Q15 (PO approved 23/11/2026): a teacher manages the teaching team of its own cohorts.
TEAM_MANAGE_PERMISSION = "cohort.team.manage"
# Q15: the academic attributions of coordination (cohort indicators) also belong to the teacher of the cohort.
ACADEMIC_AGGREGATE_PERMISSIONS = {ATTENDANCE_AGGREGATE_PERMISSION, SUBMISSION_AGGREGATE_PERMISSION, COMPETENCY_AGGREGATE_PERMISSION}
# ADR-0005 (KAN-151): course documents for the RAG assistant, inside the caller's scope. Coders do not need a role:
# they read the documents of the cohorts where they have an active enrollment (app/modules/knowledge/scope.py).
KNOWLEDGE_READ_PERMISSION = "knowledge.read"
# KAN-63 (T60): upload, retire and delete assistant documents from the web. Only the teaching team of the cohort
# (Melissa, round 3, Q16: the assistant is fed exclusively with materials shared by teachers) and administration ("*").
# Coordination keeps reading the list through knowledge.read. Only documents uploaded from the web can be managed.
KNOWLEDGE_MANAGE_PERMISSION = "knowledge.manage"
# KAN-277: academic notifications; proposed teacher grant limited to explicit cohort assignments.
EMAIL_SEND_PERMISSION = "email.send"

# KAN-222 (PO decision 2026-11-28): Foundation staff may issue staff invitations; administration keeps registration and
# every privilege change. Granting it to a role is the only way to allow it. It never implies a role or an elevation.
STAFF_INVITE_PERMISSION = "staff.invite"

# KAN-231 / KAN-107: nationality, country of birth, gender and situation of an applicant (groups G3 and G6). Only selection
# (and administration through "*") reads them, and only in the application detail. Must match intake_details.py.
PROTECTED_INTAKE_PERMISSION = "applications.protected_read"

ROLE_PERMISSIONS: dict[str, set[str]] = {
    "admin": {"*"},
    # Fundación / captación: expedientes and CRM of pre-selection, requirement reviews and exceptions.
    "captacion": {
        "applications.read", "applications.crm", "calls.aggregate",
        *REQUIREMENT_REVIEW_PERMISSIONS, *PRESELECTION_PERMISSIONS, PRESELECTION_POLICY_PERMISSION,
        SEAT_REUSE_POLICY_PERMISSION, CALL_PLACES_PERMISSION, STAFF_INVITE_PERMISSION,
    },
    # Colaborador de selección: reads and annotates applications in its call, reviews requirements.
    "seleccion": {"applications.read", "applications.crm", "calls.aggregate", APPLICATION_CREATE_PERMISSION, PROTECTED_INTAKE_PERMISSION, *REQUIREMENT_REVIEW_PERMISSIONS, *PRESELECTION_PERMISSIONS, *SELECTION_PERMISSIONS, ADMISSION_WITHDRAW_PERMISSION, PLACE_ACCEPT_PERMISSION, SEAT_REUSE_POLICY_PERMISSION, CALL_PLACES_PERMISSION},
    # Coordinación: aggregated indicators (calls, cohort attendance), manual intake, plus requirement exceptions (KAN-128).
    "coordinacion": {"calls.aggregate", APPLICATION_CREATE_PERMISSION, KNOWLEDGE_READ_PERMISSION, ATTENDANCE_AGGREGATE_PERMISSION, SUBMISSION_AGGREGATE_PERMISSION, COMPETENCY_AGGREGATE_PERMISSION, *REQUIREMENT_EXCEPTION_PERMISSIONS, *PRESELECTION_PERMISSIONS, *SELECTION_PERMISSIONS, ADMISSION_WITHDRAW_PERMISSION, SEAT_REUSE_POLICY_PERMISSION, CALL_PLACES_PERMISSION},
    # Docente: no access to admissions, except reading and recording requirement exceptions (KAN-128).
    # Records attendance, configures/assesses competencies and reviews submissions of its own cohorts (KAN-55, KAN-57, KAN-56).
    # Q15: also the cohort indicators of coordination and the teaching team of its cohorts. Never the admission decision.
    # KAN-164: records that an admitted person of its cohorts resigns or withdraws.
    "docente": {*REQUIREMENT_EXCEPTION_PERMISSIONS, *PRESELECTION_PERMISSIONS, *ATTENDANCE_PERMISSIONS, *COMPETENCY_PERMISSIONS, *SUBMISSION_PERMISSIONS,
                *ACADEMIC_AGGREGATE_PERMISSIONS, TEAM_MANAGE_PERMISSION, KNOWLEDGE_READ_PERMISSION, KNOWLEDGE_MANAGE_PERMISSION,
                EMAIL_SEND_PERMISSION, ADMISSION_WITHDRAW_PERMISSION, "risk.read", "risk.review"},
}


@dataclass(frozen=True)
class Scope:
    program_id: str | None = None
    call_id: str | None = None
    cohort_id: str | None = None


@dataclass
class Principal:
    user: User
    assignments: list[RoleAssignment] = field(default_factory=list)

    @property
    def roles(self) -> list[str]:
        return sorted({a.role for a in self.assignments})

    def _grants(self, a: RoleAssignment, perm: str) -> bool:
        if perm == EMAIL_SEND_PERMISSION and a.role == "docente" and a.scope_type != "cohort":
            return False
        perms = ROLE_PERMISSIONS.get(a.role, set())
        return "*" in perms or perm in perms

    def holds(self, perm: str) -> bool:
        """True when any active assignment grants `perm`, whatever its scope. For organisation-level actions only."""
        return any(self._grants(a, perm) for a in self.assignments)

    def can(self, perm: str, scope: Scope) -> bool:
        for a in self.assignments:
            if not self._grants(a, perm):
                continue
            if a.scope_type == "global":
                return True
            if a.scope_type == "program" and a.scope_id == scope.program_id:
                return True
            if a.scope_type == "call" and a.scope_id == scope.call_id:
                return True
            if a.scope_type == "cohort" and a.scope_id == scope.cohort_id:
                return True
        return False

    def scopes_for(self, perm: str) -> tuple[bool, set[str], set[str]]:
        """(global?, program_ids, call_ids) where `perm` is granted. Used to filter list queries."""
        is_global, programs, calls = False, set(), set()
        for a in self.assignments:
            if not self._grants(a, perm):
                continue
            if a.scope_type == "global":
                is_global = True
            elif a.scope_type == "program":
                programs.add(a.scope_id)
            elif a.scope_type == "call":
                calls.add(a.scope_id)
        return is_global, programs, calls

    def require(self, perm: str, scope: Scope) -> None:
        if not self.can(perm, scope):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "No tienes permiso sobre este ámbito")
