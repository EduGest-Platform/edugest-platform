import { CalendarCheck, ClipboardCheck, FolderKanban, GraduationCap, Hourglass, Inbox, Layers, MessagesSquare, ShieldAlert, Users, UsersRound } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { api } from '../../../shared/api/client'
import { useApiSession } from '../../../shared/api/session'
import { useLanguage } from '../../components/AppearanceControls'
import { AUDIT_LIMIT, BOARD_LIMIT, callsInScope, intakeStages, adminFigures, selectionFigures, teacherFigures, teamStats } from '../../dashboards'
import { useGistar } from '../../store'
import { Notice } from '../../ui'
import { AttentionList, BarChart, CompetencyChart, Figure, FigureRow, PlacesBar, StackedRows, TeamList } from './DashboardKit'
import { StatsCarousel, type StatsPage } from './StatsCarousel'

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

/** Applications by stage of each intake the person may read (group totals); an intake whose summary fails is left out. */
async function readIntakeStages(calls: { id: string; name: string }[], signal: AbortSignal) {
  const summaries = await Promise.all(calls.map((call) => maybe(api.GET('/api/v1/calls/{call_id}/summary', { params: { path: { call_id: call.id } }, signal }))))
  return calls.flatMap((call, index) => (summaries[index] ? [{ ...call, ...intakeStages(summaries[index]!) }] : []))
}

function intakePages(intakes: Awaited<ReturnType<typeof readIntakeStages>>, english: boolean): StatsPage[] {
  return intakes.map((intake) => {
    const title = `${english ? 'Applications by stage' : 'Candidaturas por etapa'} · ${intake.name}`
    const note = (intake.total === null ? (english ? 'Total hidden.' : 'Total oculto.') : english ? `${intake.total} applications, where each one is now.` : `${intake.total} candidaturas: dónde está ahora cada una.`)
      + (intake.steps.some((step) => step.value === null) ? (english ? ' «hidden»: fewer than 3 people, to protect privacy.' : ' «oculto»: menos de 3 personas, para proteger la privacidad.') : '')
    return { id: `intake-${intake.id}`, title, content: <BarChart english={english} bars={intake.steps} title={title} note={note} /> }
  })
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
      maybe(api.GET('/api/v1/audit-events', { params: { query: { limit: AUDIT_LIMIT } }, signal })),
    ])
    const open = setup.calls.filter((call) => call.estado === 'abierta').map((call) => ({ id: call.id, name: call.nombre }))
    return {
      ...adminFigures(setup, people.people, requests?.total ?? null, audit, new Date()),
      team: teamStats(people.people),
      intakes: await readIntakeStages(open, signal),
    }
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
      <AttentionList items={f.attention} english={english} onOpen={navigate} empty={['Todo en orden: no hay nada pendiente de configurar.', 'All good: nothing left to set up.']} />
      <StatsCarousel english={english} pages={[
        ...(f.activity ? [{ id: 'activity', title: english ? 'Activity in the last 7 days' : 'Actividad de los últimos 7 días',
          content: <BarChart english={english} bars={f.activity.bars} title={english ? 'Activity in the last 7 days' : 'Actividad de los últimos 7 días'}
            note={(english ? 'Actions recorded in the audit log each day.' : 'Acciones registradas en la auditoría cada día.')
              + (f.activity.partial ? (english ? ` Only the latest ${AUDIT_LIMIT} actions were read: earlier days are marked «hidden» instead of shown as quiet.`
                : ` Solo se leyeron las ${AUDIT_LIMIT} acciones más recientes: los días anteriores salen como «oculto», no como días sin actividad.`) : '')} /> }] : []),
        { id: 'team-roles', title: english ? 'Team by role' : 'Equipo por rol',
          content: <BarChart english={english} bars={f.team.byRole} title={english ? 'Team by role' : 'Equipo por rol'}
            note={english ? 'Active people with each role. Someone with two roles counts in both.' : 'Personas activas con cada rol. Quien tiene dos roles cuenta en los dos.'} /> },
        { id: 'team-members', title: english ? 'Team members and roles' : 'Equipo y roles', content: <TeamList english={english} members={f.team.members} /> },
        ...intakePages(f.intakes, english),
      ]} />
    </div>
  )
}

// ─── Selection ──────────────────────────────────────────────────────────────────────────────────────────────────────

export function SelectionDashboard() {
  const english = useLanguage() === 'en'
  const { navigate } = useGistar()
  const { me } = useApiSession()
  const load = useRead(me ? `selection-${me.id}` : null, async (signal) => {
    const [board, calls] = await Promise.all([must(api.GET('/api/v1/board', { signal })), must(api.GET('/api/v1/calls', { signal }))])
    // Every intake of the person's selection scope, not only those with a card on the board (the board has a limit).
    const scopes = (me?.roles ?? []).filter((role) => role.role === 'seleccion')
    const ids = callsInScope(calls, scopes, board.cards.map((card) => card.call_id))
    const overviews = await Promise.all(ids.map((id) => maybe(api.GET('/api/v1/calls/{call_id}/selection-overview', { params: { path: { call_id: id } }, signal }))))
    return selectionFigures(board.cards, overviews, new Date())
  })
  if (load.status !== 'ready') return <Waiting load={load} english={english} />
  const f = load.data
  return (
    <div className="grid gap-4">
      <FigureRow>
        <Figure icon={FolderKanban} value={f.truncated ? `${f.total}+` : f.total} label={english ? 'Applications' : 'Candidaturas'}
          hint={f.truncated ? (english ? `The board shows the latest ${BOARD_LIMIT}` : `El tablero muestra las ${BOARD_LIMIT} más recientes`) : undefined} onOpen={() => navigate('candidaturas')} />
        <Figure icon={MessagesSquare} value={f.interviewing} label={english ? 'Interviewed' : 'Entrevistadas'} onOpen={() => navigate('candidaturas')} />
        <Figure icon={Hourglass} value={f.undecided} label={english ? 'To decide' : 'Por decidir'} hint={english ? 'Interviewed or «Maybe»' : 'Entrevistadas o «Tal vez»'} onOpen={() => navigate('candidaturas')} />
        <Figure icon={Users} value={f.waiting} label={english ? 'Waiting list' : 'Lista de espera'}
          hint={f.unreadIntakes ? (english ? `Not available: ${f.unreadIntakes} intake(s) could not be read` : `No disponible: no se pudo leer ${f.unreadIntakes === 1 ? '1 convocatoria' : `${f.unreadIntakes} convocatorias`}`)
            : (english ? 'Published intakes or with applications' : 'Convocatorias publicadas o con candidaturas')}
          onOpen={() => navigate('candidaturas')} />
      </FigureRow>
      <AttentionList items={f.attention} english={english} onOpen={navigate} empty={['Nada pendiente hoy: no hay acciones vencidas ni votos a medias.', 'Nothing due today: no overdue actions or half-finished votes.']} />
      <StatsCarousel english={english} pages={[
        { id: 'by-stage', title: english ? 'Applications by stage' : 'Candidaturas por etapa',
          content: <BarChart english={english} bars={f.byColumn} title={english ? 'Applications by stage' : 'Candidaturas por etapa'}
            note={(english ? 'Where each application is on the stage board (Applications → Board).' : 'En qué columna del tablero de etapas está cada candidatura (Candidaturas → Tablero).')
              + (f.truncated ? (english ? ` Only the latest ${BOARD_LIMIT} applications.` : ` Solo las ${BOARD_LIMIT} candidaturas más recientes.`) : '')} /> },
        ...(f.places ? [{ id: 'places', title: english ? 'Places' : 'Plazas', content: <PlacesBar english={english} {...f.places} /> }]
          : f.unreadIntakes ? [{ id: 'places', title: english ? 'Places' : 'Plazas', content: <p className="text-sm text-muted">{english
            ? 'Places are not shown: some intakes could not be read, and a partial sum would look like the total.'
            : 'No mostramos las plazas: no se pudieron leer todas las convocatorias y una suma parcial parecería el total.'}</p> }] : []),
      ]} />
    </div>
  )
}

// ─── Teacher ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** `support` (the AI support card with the cohort choice) goes right under the figures, before the statistics. */
export function TeacherDashboard({ cohortId, cohortName, support }: { cohortId: string | null; cohortName?: string; support?: ReactNode }) {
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
  if (!cohortId) return <>{support}</>
  if (load.status !== 'ready') return <div className="grid gap-4"><Waiting load={load} english={english} />{support}</div>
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
      {support}
      {f && <StatsCarousel english={english} pages={[
        ...(f.attendance ? [{ id: 'attendance', title: english ? 'Attendance in detail' : 'Asistencia en detalle',
          content: <BarChart english={english} bars={f.attendance} unit=" d" title={english ? 'Attendance in detail' : 'Asistencia en detalle'}
            note={english ? 'Days of the whole group (full day = 1, half day = 0.5).' : 'Días de todo el grupo (jornada completa = 1, media = 0,5).'} /> }] : []),
        ...(f.submissions.length ? [{ id: 'submissions', title: english ? 'Submissions by activity' : 'Entregas por actividad',
          content: <StackedRows
            title={english ? 'Submissions by activity' : 'Entregas por actividad'}
            note={english ? 'How many people handed in on time, late, not yet after the deadline, or are not due yet.' : 'Cuántas personas entregaron a tiempo, tarde, no han entregado tras el plazo o aún no les toca.'}
            legend={english
              ? [{ label: 'On time', className: 'bg-[#3a2fb8]' }, { label: 'Late', className: 'bg-[#6d78ec]' }, { label: 'Not handed in', className: 'bg-[#c98a1c]' }, { label: 'Not due yet', className: 'bg-line' }]
              : [{ label: 'A tiempo', className: 'bg-[#3a2fb8]' }, { label: 'Tarde', className: 'bg-[#6d78ec]' }, { label: 'Sin entregar', className: 'bg-[#c98a1c]' }, { label: 'Aún no toca', className: 'bg-line' }]}
            rows={f.submissions.map((row) => ({ id: row.id, name: row.title, parts: row.parts,
              hint: english ? `${row.reviewed} marked` : `${row.reviewed} corregidas` }))} /> }] : []),
        ...(f.competencies.length ? [{ id: 'competencies', title: english ? 'Competencies by level' : 'Competencias por nivel',
          content: <CompetencyChart rows={f.competencies} english={english} /> }] : []),
      ]} />}
    </div>
  )
}
