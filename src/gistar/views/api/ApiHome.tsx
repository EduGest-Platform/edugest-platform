import { ArrowRight } from 'lucide-react'
import { useApiSession } from '../../../shared/api/session'
import type { Schemas } from '../../../shared/api/client'
import { menuFor, ROLES, VIEWS } from '../../config'
import { useGistar } from '../../store'
import type { Role, View } from '../../types'
import { Card, PageTitle } from '../../ui'
import { ApiCoordinationDashboard } from './ApiCoordinationDashboard'

/** What each shortcut is for, in the words of the person using it. */
const PURPOSE: Partial<Record<View, string>> = {
  inscripcion: 'Enviar una candidatura a una convocatoria abierta.',
  candidatura: 'Consultar el estado de tu candidatura.',
  progreso: 'Tu asistencia, tus competencias y tu portfolio.',
  entregas: 'Entregas y su feedback.',
  candidaturas: 'Candidaturas de tu ámbito, en lista o en tablero.',
  tablero: 'Seguimiento compartido de los programas.',
  cohortes: 'Las cohortes que puedes consultar.',
  analitica: 'Indicadores de tus cohortes.',
  competencias: 'Marco de competencias y evaluaciones.',
  rubricas: 'Rúbricas de las actividades.',
  asistencia: 'Registrar y consultar la asistencia.',
  alertas: 'Alertas de seguimiento para revisar.',
  asistente: 'Preguntas sobre la documentación, con citas.',
  auditoria: 'Quién hizo qué y cuándo.',
  programas: 'Programas, convocatorias y cohortes.',
  accesos: 'Quién puede hacer qué.',
}

/** The home of the signed-in account in server mode. */
export function ApiHome() {
  const { role, navigate } = useGistar()
  const { me } = useApiSession()
  if (role === 'coordinacion') return <ApiCoordinationDashboard />
  if (!me) return <p role="status">Cargando tu sesión…</p>
  return <PersonalHome me={me} role={role} onOpen={navigate} />
}

/**
 * Built only from the session of the person on screen: no figures or names from the local demo data, so nobody can see
 * information that belongs to someone else (PO decision 30/11/2026).
 */
export function PersonalHome({ me, role, onOpen }: { me: Schemas['MeOut']; role: Role; onOpen: (view: View) => void }) {
  const shortcuts = menuFor(role, true).filter((view) => view !== 'dashboard')
  return (
    <div className="space-y-5">
      <PageTitle title={`Hola, ${me.display_name}`} sub={ownSummary(me, role)} />
      <Card title="Empieza por aquí">
        <ul className="grid gap-2 sm:grid-cols-2">
          {shortcuts.map((view) => {
            const { label, icon: Icon } = VIEWS[view]
            return (
              <li key={view}>
                <button type="button" onClick={() => onOpen(view)}
                  className="flex h-full w-full cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 text-left hover:bg-mist">
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <b className="block text-sm font-semibold text-ink">{label}</b>
                    <span className="block text-xs text-muted">{PURPOSE[view]}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0" aria-hidden />
                </button>
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}

function ownSummary(me: Schemas['MeOut'], role: Role): string {
  if (role === 'coder') {
    const active = me.enrollments.filter((enrollment) => enrollment.estado === 'activa').length
    return `${ROLES[role]} · ${active === 1 ? '1 matrícula activa' : `${active} matrículas activas`}`
  }
  if (role === 'aspirante') {
    const total = me.application_ids.length
    return `${ROLES[role]} · ${total === 1 ? '1 candidatura' : `${total} candidaturas`}`
  }
  return ROLES[role]
}
