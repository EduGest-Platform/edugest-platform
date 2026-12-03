import { CalendarCheck, ClipboardCheck, FolderKanban, GraduationCap, Hourglass, Inbox, Layers, MessagesSquare, ShieldAlert, Users, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../../shared/api/client'
import { useLanguage } from '../../components/AppearanceControls'
import { adminFigures, selectionFigures, teacherFigures } from '../../dashboards'
import { useGistar } from '../../store'
import { Notice } from '../../ui'
import { AttentionList, BarChart, CompetencyChart, DashboardGrid, Figure, FigureRow, PlacesBar } from './DashboardKit'

type Load<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T }

/** Reads once per key; a read that fails leaves the dashboard with a plain message instead of made-up numbers. */
function useRead<T>(key: string | null, read: (signal: AbortSignal) => Promise<T>): Load<T> {
  const [state, setState] = useState<{ key: string | null; load: Load<T> }>({ key: null, load: { status: 'loading' } })
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    read(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ key, load: { status: 'ready', data } }) })
      .catch(() => { if (!controller.signal.aborted) setState({ key, load: { status: 'error' } }) })
    return () => controller.abort()
    // The reader is rebuilt every render; the key says when the data really changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? state.load : { status: 'loading' }
}

async function must<T>(request: Promise<{ data?: T }>): Promise<T> {
  const { data } = await request
  if (data === undefined) throw new Error('unavailable')
  return data
}
async function maybe<T>(request: Promise<{ data?: T }>): Promise<T | null> {
  try { return (await request).data ?? null } catch { return null }
}

function Waiting({ load, english }: { load: Load<unknown>; english: boolean }) {
  if (load.status === 'loading') return <p role="status" className="text-sm text-muted">{english ? 'Loading your dashboard…' : 'Cargando tu panel…'}</p>
  return <Notice tone="warning" live="polite">{english ? 'The dashboard could not be loaded. Try again in a few minutes.' : 'No se pudo cargar el panel. Vuelve a intentarlo en unos minutos.'}</Notice>
}

// ─── Administration ─────────────────────────────────────────────────────────────────────────────────────────────────

export function AdminDashboard() {
  const english = useLanguage() === 'en'
  const { navigate } = useGistar()
  const load = useRead('admin', async (signal) => {
    const [setup, people, requests, audit] = await Promise.all([
      must(api.GET('/api/v1/admin/setup', { signal })),
      must(api.GET('/api/v1/admin/people', { signal })),
      maybe(api.GET('/api/v1/staff/access-requests', { params: { query: { pending_only: true, limit: 1 } }, signal })),
      maybe(api.GET('/api/v1/audit-events', { params: { query: { limit: 500 } }, signal })),
    ])
    return adminFigures(setup, people.people, requests?.total ?? null, audit, new Date())
  })
  if (load.status !== 'ready') return <Waiting load={load} english={english} />
  const f = load.data
  return (
    <div className="grid gap-4">
      <FigureRow>
        <Figure icon={Layers} value={f.programs} label={english ? 'Programmes' : 'Programas'} onOpen={() => navigate('programas')} />
        <Figure icon={Inbox} value={f.openCalls} label={english ? 'Open intakes' : 'Convocatorias abiertas'} onOpen={() => navigate('programas')} />
        <Figure icon={GraduationCap} value={f.cohorts} label={english ? 'Cohorts' : 'Cohortes'} onOpen={() => navigate('programas')} />
        <Figure icon={UsersRound} value={f.activeStaff} label={english ? 'Active staff' : 'Personal activo'} onOpen={() => navigate('accesos')} />
      </FigureRow>
      <DashboardGrid>
        <AttentionList items={f.attention} english={english} onOpen={navigate} empty={['Todo en orden: no hay nada pendiente de configurar.', 'All good: nothing left to set up.']} />
        {f.activity && <BarChart english={english} bars={f.activity} title={english ? 'Activity in the last 7 days' : 'Actividad de los últimos 7 días'}
          note={english ? 'Actions recorded in the audit log each day.' : 'Acciones registradas en la auditoría cada día.'} />}
      </DashboardGrid>
    </div>
  )
}

// ─── Selection ──────────────────────────────────────────────────────────────────────────────────────────────────────

export function SelectionDashboard() {
  const english = useLanguage() === 'en'
  const { navigate } = useGistar()
  const load = useRead('selection', async (signal) => {
    const board = await must(api.GET('/api/v1/board', { signal }))
    const calls = [...new Set(board.cards.map((card) => card.call_id))]
    const overviews = await Promise.all(calls.map((id) => maybe(api.GET('/api/v1/calls/{call_id}/selection-overview', { params: { path: { call_id: id } }, signal }))))
    return selectionFigures(board.cards, overviews.filter((o) => !!o), new Date())
  })
  if (load.status !== 'ready') return <Waiting load={load} english={english} />
  const f = load.data
  return (
    <div className="grid gap-4">
      <FigureRow>
        <Figure icon={FolderKanban} value={f.total} label={english ? 'Applications' : 'Candidaturas'} onOpen={() => navigate('candidaturas')} />
        <Figure icon={MessagesSquare} value={f.interviewing} label={english ? 'Interviewed' : 'Entrevistadas'} onOpen={() => navigate('candidaturas')} />
        <Figure icon={Hourglass} value={f.undecided} label={english ? 'To decide' : 'Por decidir'} hint={english ? 'Interviewed or «Maybe»' : 'Entrevistadas o «Tal vez»'} onOpen={() => navigate('candidaturas')} />
        <Figure icon={Users} value={f.waiting} label={english ? 'Waiting list' : 'Lista de espera'} onOpen={() => navigate('candidaturas')} />
      </FigureRow>
      <DashboardGrid>
        <AttentionList items={f.attention} english={english} onOpen={navigate} empty={['Nada pendiente hoy: no hay acciones vencidas ni votos a medias.', 'Nothing due today: no overdue actions or half-finished votes.']} />
        {f.places && <PlacesBar english={english} {...f.places} />}
      </DashboardGrid>
      <BarChart english={english} bars={f.byColumn} title={english ? 'Applications by stage' : 'Candidaturas por etapa'}
        note={english ? 'Where each application is on the stage board (Applications → Board).' : 'En qué columna del tablero de etapas está cada candidatura (Candidaturas → Tablero).'} />
    </div>
  )
}

// ─── Teacher ────────────────────────────────────────────────────────────────────────────────────────────────────────

export function TeacherDashboard({ cohortId, cohortName }: { cohortId: string | null; cohortName?: string }) {
  const english = useLanguage() === 'en'
  const { navigate } = useGistar()
  const load = useRead(cohortId, async (signal) => {
    const path = { cohort_id: cohortId! }
    const [progress, alerts] = await Promise.all([
      maybe(api.GET('/api/v1/cohorts/{cohort_id}/progress-overview', { params: { path }, signal })),
      maybe(api.GET('/api/v1/cohorts/{cohort_id}/risk-alerts', { params: { path, query: { state: 'pending', limit: 1 } }, signal })),
    ])
    return { figures: teacherFigures(progress), alerts: alerts?.total ?? null }
  })
  if (!cohortId) return null
  if (load.status !== 'ready') return <Waiting load={load} english={english} />
  const { figures: f, alerts } = load.data
  return (
    <div className="grid gap-4">
      {cohortName && <p className="text-sm text-muted">{english ? 'Cohort' : 'Cohorte'}: <b className="font-semibold text-ink">{cohortName}</b></p>}
      <FigureRow>
        <Figure icon={CalendarCheck} value={f?.attendanceRate == null ? null : `${f.attendanceRate}%`} label={english ? 'Attendance' : 'Asistencia'}
          hint={english ? 'Attended / recorded days' : 'Días asistidos / registrados'} onOpen={() => navigate('asistencia')} />
        <Figure icon={UsersRound} value={f?.enrollments ?? null} label={english ? 'Enrolled' : 'Matriculadas'} onOpen={() => navigate('cohortes')} />
        <Figure icon={ClipboardCheck} value={f?.toReview ?? null} label={english ? 'To mark' : 'Por corregir'}
          hint={f?.overdue ? (english ? `${f.overdue} not handed in on time` : `${f.overdue} sin entregar a tiempo`) : undefined} onOpen={() => navigate('entregas')} />
        <Figure icon={ShieldAlert} value={alerts} label={english ? 'Alerts to review' : 'Alertas por revisar'}
          hint={english ? 'Suggestions, you decide' : 'Sugerencias: decides tú'} onOpen={() => navigate('alertas')} />
      </FigureRow>
      {f && f.competencies.length > 0 && <CompetencyChart rows={f.competencies} english={english} />}
    </div>
  )
}
