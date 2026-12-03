// KAN-58: the teacher home shows what is waiting for the teacher's decision in the selected cohort, from real reads.
// Nothing is invented: when a number cannot be read it says so, and every support only proposes.
import type { Schemas } from '../shared/api/client'

export const FEEDBACK_PAGE = 100

/** A count that can be exact, a lower bound (more rows than one page) or unknown (the read failed). */
export type Waiting = { kind: 'count'; count: number; atLeast: boolean } | { kind: 'unknown' }

type Queue = Pick<Schemas['FeedbackQueue'], 'items' | 'total'>

/** Feedback waiting for the teacher: a draft exists and is not approved. «Sin borrador» is not waiting for validation. */
export function feedbackWaiting(queue: Queue): Waiting {
  const drafts = queue.items.filter((item) => item.latest_status === 'draft').length
  return { kind: 'count', count: drafts, atLeast: queue.total > queue.items.length }
}

export function alertsWaiting(list: Pick<Schemas['RiskAlertList'], 'total'>): Waiting {
  return { kind: 'count', count: list.total, atLeast: false }
}

export const UNKNOWN: Waiting = { kind: 'unknown' }

type Language = 'es' | 'en'
type AttendanceTotals = Pick<Schemas['CohortAttendance'], 'attendance_rate' | 'unjustified_absence_days' | 'unrecorded_days' | 'suppressed'>

/**
 * What the teacher can act on in the attendance of the whole cohort. The rate alone says little at a glance, so the home
 * shows the two numbers that ask for something: absences nobody justified and days nobody recorded. «hidden» is the
 * privacy rule for small groups and null is a missing figure: neither is ever shown as 0.
 */
export type AttendanceFacts =
  | { kind: 'facts'; rate: number | null; unjustifiedDays: number | null; unrecordedDays: number | null }
  | { kind: 'hidden' }
  | { kind: 'unknown' }

export function attendanceFacts(totals: AttendanceTotals | undefined): AttendanceFacts {
  if (!totals) return { kind: 'unknown' }
  if (totals.suppressed) return { kind: 'hidden' }
  return {
    kind: 'facts', rate: totals.attendance_rate ?? null,
    unjustifiedDays: totals.unjustified_absence_days ?? null, unrecordedDays: totals.unrecorded_days ?? null,
  }
}

/** A count for a KPI tile: «—» when the read failed, «≥ n» when only the first page was read. */
export function waitingValue(waiting: Waiting): string {
  if (waiting.kind === 'unknown') return '—'
  return `${waiting.atLeast ? '≥ ' : ''}${waiting.count}`
}

/** A number of days: «—» when the read failed, «Oculta» for small groups, «Sin dato» when the server sent none. */
export function daysValue(facts: AttendanceFacts, field: 'unjustifiedDays' | 'unrecordedDays', language: Language): string {
  if (facts.kind === 'unknown') return '—'
  if (facts.kind === 'hidden') return language === 'en' ? 'Hidden' : 'Oculta'
  const days = facts[field]
  return days == null ? (language === 'en' ? 'No data' : 'Sin dato') : new Intl.NumberFormat(language).format(days)
}

/** The rate stays as a small note, with what it is measured on, instead of a headline figure. */
export function rateNote(facts: AttendanceFacts, language: Language): string {
  const base = language === 'en' ? 'Attendance over recorded days' : 'Asistencia sobre días registrados'
  if (facts.kind !== 'facts' || facts.rate == null) return `${base}: ${facts.kind === 'hidden' ? (language === 'en' ? 'hidden' : 'oculta') : '—'}.`
  return `${base}: ${new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 }).format(facts.rate)}.`
}

type Words = readonly [spanish: string, english: string]

export function alertsLine(waiting: Waiting): Words {
  if (waiting.kind === 'unknown') return ['No se pudieron comprobar las alertas.', 'Could not check the alerts.']
  if (waiting.count === 0) return ['Sin alertas pendientes de revisión.', 'No alerts waiting for review.']
  return waiting.count === 1
    ? ['1 alerta pendiente de revisión.', '1 alert waiting for review.']
    : [`${waiting.count} alertas pendientes de revisión.`, `${waiting.count} alerts waiting for review.`]
}

export function feedbackLine(waiting: Waiting): Words {
  if (waiting.kind === 'unknown') return ['No se pudo comprobar el feedback.', 'Could not check the feedback.']
  const [count, more] = [waiting.count, waiting.atLeast]
  if (count === 0) return more
    ? ['Sin borradores en la primera página. Quedan entregas sin comprobar.', 'No drafts on the first page. There are more submissions to check.']
    : ['Sin borradores de feedback por validar.', 'No feedback drafts to validate.']
  const spanish = `${more ? 'Al menos ' : ''}${count} ${count === 1 ? 'entrega' : 'entregas'} con feedback por validar.`
  const english = `${more ? 'At least ' : ''}${count} ${count === 1 ? 'submission' : 'submissions'} with feedback to validate.`
  return [spanish, english]
}

/** The cohort whose numbers are shown: the teacher's current one when still visible, otherwise the first. */
export function pickCohort<T extends { id: string }>(cohorts: T[], current: string): T | undefined {
  return cohorts.find((cohort) => cohort.id === current) ?? cohorts[0]
}
