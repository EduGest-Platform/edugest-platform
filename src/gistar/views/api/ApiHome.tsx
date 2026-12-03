import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { useApiSession } from '../../../shared/api/session'
import type { Schemas } from '../../../shared/api/client'
import { useLanguage } from '../../components/AppearanceControls'
import { menuFor, ROLES, VIEWS } from '../../config'
import { EN_MENU, EN_ROLES } from '../../navigationLabels'
import { useGistar } from '../../store'
import type { Role, View } from '../../types'
import { Card, PageTitle } from '../../ui'
import { ApiCoordinationDashboard } from './ApiCoordinationDashboard'
import { TeacherSupport } from './TeacherSupport'
import { AdminDashboard, SelectionDashboard, TeacherDashboard } from './RoleDashboards'
import { LearnerIndicatorsCard, RecruitmentIndicatorsCard } from './RoleIndicators'
import { useAcademicCohorts } from './ApiCohorts'
import { pickCohort } from '../../teacherSupport'

type Bilingual = readonly [spanish: string, english: string]

const HOME_NAMES: Record<Role, Bilingual> = {
  admin: ['Panel de Administración', 'Administration dashboard'],
  docente: ['Panel docente', 'Teacher dashboard'],
  coder: ['Panel de coder', 'Learner dashboard'],
  aspirante: ['Panel de aspirante', 'Applicant dashboard'],
  fundacion: ['Panel de personal de la fundación', 'Foundation staff dashboard'],
  seleccion: ['Panel de Selección', 'Selection dashboard'],
  coordinacion: ['Panel de Coordinación', 'Coordination dashboard'],
}

/** What each shortcut is for, in the words of the person using it. */
const PURPOSE: Partial<Record<View, Bilingual>> = {
  inscripcion: ['Enviar una candidatura a una convocatoria abierta.', 'Apply to an open intake.'],
  candidatura: ['Consultar el estado de tu candidatura.', 'Check the status of your application.'],
  progreso: ['Tu asistencia, tus competencias y tu portfolio.', 'Your attendance, competencies and portfolio.'],
  entregas: ['Entregas y su feedback.', 'Submissions and their feedback.'],
  candidaturas: ['Candidaturas de tu ámbito, en lista o en tablero.', 'Applications in your scope, as a list or a board.'],
  tablero: ['Seguimiento compartido de los programas.', 'Shared programme follow-up.'],
  cohortes: ['Las cohortes que puedes consultar.', 'The cohorts you can consult.'],
  analitica: ['Indicadores de tus cohortes.', 'Metrics for your cohorts.'],
  competencias: ['Marco de competencias y evaluaciones.', 'Competency framework and assessments.'],
  rubricas: ['Rúbricas de las actividades.', 'Activity rubrics.'],
  asistencia: ['Registrar y consultar la asistencia.', 'Record and check attendance.'],
  alertas: ['Alertas de seguimiento para revisar.', 'Follow-up alerts to review.'],
  asistente: ['Preguntas sobre la documentación, con citas.', 'Questions about the documentation, with citations.'],
  auditoria: ['Quién hizo qué y cuándo.', 'Who did what and when.'],
  programas: ['Programas, convocatorias y cohortes.', 'Programmes, intakes and cohorts.'],
  accesos: ['Quién puede hacer qué.', 'Who can do what.'],
  documentos: ['Los documentos con los que responde el asistente.', 'The documents the assistant answers from.'],
}

/** The home of the signed-in account in server mode. */
export function ApiHome() {
  const { role, navigate } = useGistar()
  const { me } = useApiSession()
  if (role === 'coordinacion') return <ApiCoordinationDashboard />
  if (!me) return <p role="status">Cargando tu sesión…</p>
  const dashboard = dashboardFor(role)
  return <PersonalHome me={me} role={role} onOpen={navigate} extra={dashboard} />
}

/** The role dashboards of #438, plus what recruitment staff and learners have to do. Other roles keep their shortcuts. */
function dashboardFor(role: Role): ReactNode {
  switch (role) {
    case 'admin': return <AdminDashboard />
    case 'seleccion': return <SelectionDashboard />
    case 'docente': return <TeacherHome />
    case 'fundacion': return <RecruitmentIndicatorsCard />
    case 'coder': return <LearnerIndicatorsCard />
    default: return null
  }
}

/** The teacher's figures follow the cohort chosen in «Apoyo de IA para tu cohorte». */
function TeacherHome() {
  const { cohorts } = useAcademicCohorts()
  const { teacherCohort } = useGistar()
  const cohort = pickCohort(cohorts, teacherCohort)
  // The figures follow the cohort chosen in «Apoyo de IA para tu cohorte», which sits right under them.
  return (
    <TeacherDashboard cohortId={cohort?.id ?? null} cohortName={cohort?.nombre} support={<TeacherSupport />} />
  )
}

/**
 * Built only from the session of the person on screen: no figures or names from the local demo data, so nobody can see
 * information that belongs to someone else (PO decision 30/11/2026).
 */
export function PersonalHome({ me, role, onOpen, extra }: { me: Schemas['MeOut']; role: Role; onOpen: (view: View) => void; extra?: ReactNode }) {
  const language = useLanguage()
  const english = language === 'en'
  const pick = ([spanish, translated]: Bilingual) => (english ? translated : spanish)
  const shortcuts = menuFor(role, true).filter((view) => view !== 'dashboard')
  return (
    <div lang={language} className="space-y-5">
      <PageTitle title={`${english ? 'Hello' : 'Hola'}, ${me.display_name}`}
        sub={`${pick(HOME_NAMES[role])} · ${ownSummary(me, role, english)}`} />
      {extra}
      {/* With a dashboard the menu is enough; the shortcuts stay only for homes without one. */}
      {!extra && <Card title={english ? 'Start here' : 'Empieza por aquí'}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {shortcuts.map((view) => {
            const { label, icon: Icon } = VIEWS[view]
            const purpose = PURPOSE[view]
            return (
              <li key={view}>
                <button type="button" onClick={() => onOpen(view)}
                  className="flex h-full w-full cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 text-left hover:bg-mist">
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <b className="block text-sm font-semibold text-ink">{english && view !== 'ficha' ? EN_MENU[view] ?? label : label}</b>
                    {purpose && <span className="block text-xs text-muted">{pick(purpose)}</span>}
                  </span>
                  <ArrowRight className="size-4 shrink-0" aria-hidden />
                </button>
              </li>
            )
          })}
        </ul>
      </Card>}
    </div>
  )
}

function ownSummary(me: Schemas['MeOut'], role: Role, english: boolean): string {
  const roleName = english ? EN_ROLES[role] : ROLES[role]
  if (role === 'coder') {
    const active = me.enrollments.filter((enrollment) => enrollment.estado === 'activa').length
    if (english) return `${active} active ${active === 1 ? 'enrollment' : 'enrollments'}`
    return `${active} ${active === 1 ? 'matrícula activa' : 'matrículas activas'}`
  }
  if (role === 'aspirante') {
    const total = me.application_ids.length
    if (english) return `${total} ${total === 1 ? 'application' : 'applications'}`
    return `${total} ${total === 1 ? 'candidatura' : 'candidaturas'}`
  }
  return roleName
}
