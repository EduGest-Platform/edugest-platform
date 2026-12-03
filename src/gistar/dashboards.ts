// Role dashboards (admin, selection, teacher): figures computed only from what the API returns to the person on screen.
// Nothing is invented: a figure that cannot be read is left out, and risk is always a suggestion to review.
import type { Schemas } from '../shared/api/client'
import { COLUMNS, type Column } from './board'

export type Words = readonly [spanish: string, english: string]
export type Attention = { id: string; text: Words; tone: 'warning' | 'info'; action?: 'programas' | 'accesos' | 'candidaturas' }
export type Bar = { id: string; label: Words; value: number }
/** A bar whose value may be unknown: hidden by the server for a small group, or not covered by a partial read. */
export type MaybeBar = { id: string; label: Words; value: number | null }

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

/** The audit endpoint returns at most this many recent events. */
export const AUDIT_LIMIT = 500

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
    activity: audit ? activityByDay(audit, today, 7, audit.length >= AUDIT_LIMIT) : null,
  }
}

/**
 * Actions recorded on each of the last seven days, oldest first. When the read hit the endpoint's limit, the days at or
 * before the oldest event returned may be incomplete: they are left unknown (null) instead of being shown as quiet days.
 */
export function activityByDay(events: readonly AuditEvent[], today: Date, days = 7, limitReached = false): { bars: MaybeBar[]; partial: boolean } {
  const start = dayStart(today) - (days - 1) * DAY
  const oldest = limitReached && events.length ? Math.min(...events.map((event) => dayStart(new Date(event.at)))) : null
  const counts = new Array<number>(days).fill(0)
  for (const event of events) {
    const at = new Date(event.at)
    const index = Math.round((dayStart(at) - start) / DAY)
    if (index >= 0 && index < days) counts[index] += 1
  }
  const bars = counts.map((value, index) => {
    const day = start + index * DAY
    const date = new Date(day)
    const es = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(date)
    const en = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(date)
    return { id: date.toISOString().slice(0, 10), label: [es, en] as Words, value: oldest !== null && day <= oldest ? null : value }
  })
  return { bars, partial: bars.some((bar) => bar.value === null) }
}

// ─── Selection ──────────────────────────────────────────────────────────────────────────────────────────────────────

type Card = Pick<Schemas['BoardCardOut'], 'application_id' | 'column' | 'name' | 'next_action_due' | 'votes' | 'quorum'>
type Overview = Pick<Schemas['SelectionOverview'], 'plazas' | 'occupied' | 'free_places' | 'waiting' | 'in_selection'>
/** The board returns at most this many cards (the most recent). */
export const BOARD_LIMIT = 500
type Scope = { scope_type: string; scope_id?: string | null }

/**
 * Intakes a selection person works on: the published ones (public catalogue) that match their role scopes, plus any
 * intake that has cards on their board even if it was withdrawn from the catalogue. An intake withdrawn and without
 * cards cannot be seen from here, so the dashboard labels its places as «published intakes or with applications».
 */
export function callsInScope(calls: readonly { id: string; program_id: string }[], scopes: readonly Scope[], boardCallIds: readonly string[] = []): string[] {
  const published = calls.filter((call) => scopes.some((scope) =>
    scope.scope_type === 'global' || (scope.scope_type === 'program' && scope.scope_id === call.program_id)
    || (scope.scope_type === 'call' && scope.scope_id === call.id))).map((call) => call.id)
  return [...new Set([...published, ...boardCallIds])]
}

const COLUMN_NAMES: Record<Column, Words> = {
  aspirantes: ['Aspirantes', 'Applicants'],
  entrevistados: ['Entrevistados', 'Interviewed'],
  admitidos: ['Admitidos', 'Admitted'],
  lista_espera: ['Lista de espera', 'Waiting list'],
  tal_vez: ['Tal vez', 'Maybe'],
  esta_vez_no: ['Esta vez no', 'Not this time'],
  recomendaciones: ['Recomendaciones', 'Referrals'],
}

/**
 * `overviews` has one entry per intake in the person's scope; null means that intake could not be read. Places and the
 * waiting list are only added up when every intake was read: a subtotal is never shown as the total.
 */
export function selectionFigures(cards: readonly Card[], overviews: readonly (Overview | null)[], today: Date) {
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
  const read = overviews.filter((overview): overview is Overview => overview !== null)
  const complete = overviews.length > 0 && read.length === overviews.length
  const sum = (pick: (overview: Overview) => number) => read.reduce((total, overview) => total + pick(overview), 0)
  return {
    total: cards.length,
    /** The board only returns the most recent cards: the counts are then «at least». */
    truncated: cards.length >= BOARD_LIMIT,
    unreadIntakes: overviews.length - read.length,
    interviewing: inColumn('entrevistados'),
    undecided: inColumn('entrevistados') + inColumn('tal_vez'),
    places: complete ? { total: sum((o) => o.plazas), occupied: sum((o) => o.occupied), free: sum((o) => o.free_places) } : null,
    waiting: complete ? sum((o) => o.waiting) : null,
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
    attendance: attendanceBreakdown(totals),
    submissions: progress.submissions.suppressed ? [] : submissionRows(progress.submissions.assignments),
  }
}

// ─── Extra statistics ───────────────────────────────────────────────────────────────────────────────────────────────


const ROLE_NAMES: Record<string, Words> = {
  admin: ['Administración', 'Administration'],
  captacion: ['Captación', 'Recruitment'],
  seleccion: ['Selección', 'Selection'],
  docente: ['Docente', 'Teacher'],
  coordinacion: ['Coordinación', 'Coordination'],
}
type StaffMember = Pick<Schemas['StaffMemberOut'], 'user_id' | 'display_name' | 'is_active' | 'roles'>

/** Active people per role (a person with two roles counts in both) and the team list with their roles. */
export function teamStats(people: readonly StaffMember[]) {
  const active = people.filter((person) => person.is_active)
  const byRole = Object.keys(ROLE_NAMES).map((role) => ({
    id: role, label: ROLE_NAMES[role],
    value: active.filter((person) => person.roles.some((assignment) => assignment.role === role)).length,
  }))
  const members = active.map((person) => ({
    id: person.user_id, name: person.display_name,
    roles: [...new Set(person.roles.map((assignment) => assignment.role))].map((role) => ROLE_NAMES[role] ?? [role, role] as Words),
    scopes: person.roles.length,
  }))
  return { byRole, members, withoutRole: active.filter((person) => !person.roles.length).length }
}

const INTAKE_STAGES: { id: string; label: Words; stages: string[] }[] = [
  { id: 'received', label: ['Recibidas', 'Received'], stages: ['enviada'] },
  { id: 'requirements', label: ['Revisión de requisitos', 'Requirement review'], stages: ['requisitos_en_revision'] },
  { id: 'interview', label: ['Convocadas a selección', 'Invited to selection'], stages: ['convocada', 'evaluacion_en_curso'] },
  { id: 'decision', label: ['Pendientes de decisión', 'Awaiting decision'], stages: ['pendiente_decision_humana'] },
  { id: 'admitted', label: ['Admitidas', 'Admitted'], stages: ['admitida'] },
  { id: 'waiting', label: ['Lista de espera', 'Waiting list'], stages: ['lista_espera'] },
  { id: 'not-admitted', label: ['No admitidas', 'Not admitted'], stages: ['no_admitida'] },
]
type CallSummary = Pick<Schemas['CallSummaryOut'], 'total' | 'suppressed' | 'by_stage'>

/** Applications of one intake by stage, grouped into readable steps (where each one is now, not cumulative). A step with any hidden stage is hidden as a whole. */
export function intakeStages(summary: CallSummary): { total: number | null; steps: MaybeBar[] } {
  const count = new Map(summary.by_stage.map((row) => [row.stage, row.suppressed ? null : row.count ?? 0]))
  return {
    total: summary.suppressed ? null : summary.total ?? null,
    steps: INTAKE_STAGES.map(({ id, label, stages }) => {
      const values = stages.map((stage) => (count.has(stage) ? count.get(stage)! : 0))
      return { id, label, value: values.some((value) => value === null) ? null : values.reduce((a, b) => a! + b!, 0) }
    }),
  }
}

type Totals = Schemas['CohortAttendance']
/** Recorded days of the cohort, split by what happened. */
export function attendanceBreakdown(totals: Totals): MaybeBar[] | null {
  if (totals.suppressed) return null
  const day = (value: number | null | undefined) => (value == null ? null : Math.round(value * 10) / 10)
  return [
    { id: 'attended', label: ['Asistidos', 'Attended'], value: day(totals.attended_days) },
    { id: 'late', label: ['Con retraso', 'Late'], value: day(totals.late_days) },
    { id: 'justified', label: ['Ausencia justificada', 'Justified absence'], value: day(totals.justified_absence_days) },
    { id: 'unjustified', label: ['Ausencia sin justificar', 'Unjustified absence'], value: day(totals.unjustified_absence_days) },
    { id: 'unrecorded', label: ['Sin registrar', 'Not recorded'], value: day(totals.unrecorded_days) },
  ]
}

export type SubmissionRow = { id: string; title: string; dueAt: string; parts: [onTime: number, late: number, overdue: number, pending: number]; reviewed: number }
/** Each activity's submissions: on time, late, not handed in after the deadline, and not due yet. */
export function submissionRows(assignments: readonly Schemas['AssignmentStatus'][]): SubmissionRow[] {
  return assignments.filter((a) => !!a.counts).map((a) => ({
    id: a.assignment_id, title: a.title, dueAt: a.due_at, reviewed: a.counts!.reviewed,
    parts: [a.counts!.on_time, a.counts!.late, a.counts!.overdue, a.counts!.pending],
  }))
}
