// Role dashboards (admin, selection, teacher): figures computed only from what the API returns to the person on screen.
// Nothing is invented: a figure that cannot be read is left out, and risk is always a suggestion to review.
import type { Schemas } from '../shared/api/client'
import { COLUMNS, type Column } from './board'

export type Words = readonly [spanish: string, english: string]
export type Attention = { id: string; text: Words; tone: 'warning' | 'info'; action?: 'programas' | 'accesos' | 'candidaturas' }
export type Bar = { id: string; label: Words; value: number }

const DAY = 86_400_000
const dayStart = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
/** Whole days from today until a calendar date (negative once past). */
export function daysUntil(isoDate: string, today: Date): number {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number)
  return Math.round((Date.UTC(year, month - 1, day) - dayStart(today)) / DAY)
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

// ─── Administration ────────────────────────────────────────────────────────────────────────────────────────────────

type Setup = Pick<Schemas['SetupOut'], 'programs' | 'calls'>
type Person = Pick<Schemas['StaffMemberOut'], 'is_active'>
type AuditEvent = Pick<Schemas['AuditEventOut'], 'at'>

export function adminFigures(setup: Setup, people: readonly Person[], pendingRequests: number | null, audit: readonly AuditEvent[] | null, today: Date) {
  const open = setup.calls.filter((call) => call.estado === 'abierta')
  const cohorts = new Set(setup.calls.flatMap((call) => call.cohorts.map((cohort) => cohort.id)))
  const attention: Attention[] = []
  for (const call of setup.calls) {
    if (!call.published) attention.push({ id: `unpublished-${call.id}`, tone: 'info', action: 'programas',
      text: [`«${call.nombre}» todavía no está publicada.`, `«${call.nombre}» is not published yet.`] })
    if (call.requirements === 0) attention.push({ id: `requirements-${call.id}`, tone: 'warning', action: 'programas',
      text: [`«${call.nombre}» no tiene requisitos definidos.`, `«${call.nombre}» has no requirements.`] })
    if (call.selectors === 0) attention.push({ id: `selectors-${call.id}`, tone: 'warning', action: 'accesos',
      text: [`Nadie puede valorar en «${call.nombre}».`, `Nobody can assess applications for «${call.nombre}».`] })
  }
  for (const call of open) {
    const left = daysUntil(call.closes_on, today)
    if (left >= 0 && left <= 14) attention.push({ id: `closing-${call.id}`, tone: 'info', action: 'programas',
      text: [`«${call.nombre}» cierra en ${plural(left, 'día', 'días')}.`, `«${call.nombre}» closes in ${plural(left, 'day', 'days')}.`] })
  }
  if (pendingRequests) attention.push({ id: 'access-requests', tone: 'info', action: 'accesos',
    text: [`${plural(pendingRequests, 'solicitud de acceso', 'solicitudes de acceso')} por revisar.`,
      `${plural(pendingRequests, 'access request', 'access requests')} to review.`] })
  return {
    programs: setup.programs.length,
    openCalls: open.length,
    cohorts: cohorts.size,
    activeStaff: people.filter((person) => person.is_active).length,
    attention,
    activity: audit ? activityByDay(audit, today) : null,
  }
}

/** Actions recorded on each of the last seven days, oldest first. */
export function activityByDay(events: readonly AuditEvent[], today: Date, days = 7): Bar[] {
  const start = dayStart(today) - (days - 1) * DAY
  const counts = new Array<number>(days).fill(0)
  for (const event of events) {
    const at = new Date(event.at)
    const index = Math.round((dayStart(at) - start) / DAY)
    if (index >= 0 && index < days) counts[index] += 1
  }
  return counts.map((value, index) => {
    const date = new Date(start + index * DAY)
    const es = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(date)
    const en = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(date)
    return { id: date.toISOString().slice(0, 10), label: [es, en], value }
  })
}

// ─── Selection ──────────────────────────────────────────────────────────────────────────────────────────────────────

type Card = Pick<Schemas['BoardCardOut'], 'application_id' | 'column' | 'name' | 'next_action_due' | 'votes' | 'quorum'>
type Overview = Pick<Schemas['SelectionOverview'], 'plazas' | 'occupied' | 'free_places' | 'waiting' | 'in_selection'>

const COLUMN_NAMES: Record<Column, Words> = {
  aspirantes: ['Aspirantes', 'Applicants'],
  entrevistados: ['Entrevistados', 'Interviewed'],
  admitidos: ['Admitidos', 'Admitted'],
  lista_espera: ['Lista de espera', 'Waiting list'],
  tal_vez: ['Tal vez', 'Maybe'],
  esta_vez_no: ['Esta vez no', 'Not this time'],
  recomendaciones: ['Recomendaciones', 'Referrals'],
}

export function selectionFigures(cards: readonly Card[], overviews: readonly Overview[], today: Date) {
  const inColumn = (column: Column) => cards.filter((card) => card.column === column).length
  const attention: Attention[] = []
  const overdue = cards.filter((card) => card.next_action_due && daysUntil(card.next_action_due, today) < 0).length
  const dueToday = cards.filter((card) => card.next_action_due && daysUntil(card.next_action_due, today) === 0).length
  const needVotes = cards.filter((card) => card.votes.length > 0 && card.votes.length < card.quorum).length
  if (overdue) attention.push({ id: 'overdue', tone: 'warning', action: 'candidaturas',
    text: [`${plural(overdue, 'próxima acción vencida', 'próximas acciones vencidas')}.`, `${plural(overdue, 'next action', 'next actions')} overdue.`] })
  if (dueToday) attention.push({ id: 'today', tone: 'info', action: 'candidaturas',
    text: [`${plural(dueToday, 'próxima acción', 'próximas acciones')} para hoy.`, `${plural(dueToday, 'next action', 'next actions')} due today.`] })
  if (needVotes) attention.push({ id: 'votes', tone: 'info', action: 'candidaturas',
    text: [`${plural(needVotes, 'candidatura espera', 'candidaturas esperan')} más votos para decidir.`,
      `${plural(needVotes, 'application needs', 'applications need')} more votes to decide.`] })
  const sum = (pick: (overview: Overview) => number) => overviews.reduce((total, overview) => total + pick(overview), 0)
  return {
    total: cards.length,
    interviewing: inColumn('entrevistados'),
    undecided: inColumn('entrevistados') + inColumn('tal_vez'),
    places: overviews.length ? { total: sum((o) => o.plazas), occupied: sum((o) => o.occupied), free: sum((o) => o.free_places) } : null,
    waiting: overviews.length ? sum((o) => o.waiting) : null,
    attention,
    byColumn: COLUMNS.map(({ id }) => ({ id, label: COLUMN_NAMES[id], value: inColumn(id) })),
  }
}

// ─── Teacher ────────────────────────────────────────────────────────────────────────────────────────────────────────

type Progress = Pick<Schemas['CohortProgressOverview'], 'attendance' | 'submissions' | 'competencies'>
export type CompetencyRow = { id: string; name: string; levels: [number, number, number]; notAssessed: number }

export function teacherFigures(progress: Progress | null) {
  if (!progress) return null
  const totals = progress.attendance.totals
  const counts = progress.submissions.assignments.map((assignment) => assignment.counts).filter((c) => !!c)
  const competencies: CompetencyRow[] = progress.competencies.distribution
    .filter((row) => !!row.counts)
    .map((row) => ({
      id: row.codigo, name: row.nombre, notAssessed: row.counts!.not_assessed,
      levels: [row.counts!.level_1, row.counts!.level_2, row.counts!.level_3],
    }))
  return {
    attendanceRate: totals.suppressed || totals.attendance_rate == null ? null : Math.round(totals.attendance_rate * 100),
    enrollments: totals.suppressed ? null : totals.enrollments,
    toReview: counts.length ? counts.reduce((sum, c) => sum + Math.max(0, c.on_time + c.late - c.reviewed), 0) : null,
    overdue: counts.length ? counts.reduce((sum, c) => sum + c.overdue, 0) : null,
    competencies: progress.competencies.suppressed ? [] : competencies,
  }
}
