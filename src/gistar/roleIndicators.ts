// What each role's home asks of a person, from reads the API already offers. Every figure is a count that points to
// work: nothing here ranks, scores or decides about a person, and a failed read is never turned into a zero.
import type { Schemas } from '../shared/api/client'

type BoardCard = Schemas['BoardCardOut']
type Delivery = Schemas['EnrollmentDelivery']

const MADRID_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' })

/** Calendar day (YYYY-MM-DD) in Madrid. A date-only value is already a day and is never shifted by a time zone. */
function madridDay(value: string | Date): string | null {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : MADRID_DAY.format(date)
}

/** Cards whose next action day is before today (Madrid). A task due today is not late yet; a missing or unreadable date is not overdue. */
export function overdueActions(cards: readonly Pick<BoardCard, 'next_action_due'>[], now: Date): number {
  const today = madridDay(now)
  return cards.filter(({ next_action_due }) => {
    const due = next_action_due ? madridDay(next_action_due) : null
    return due !== null && today !== null && due < today
  }).length
}

export type SelectionIndicators = { pendingDecision: number; interviewed: number; waiting: number; overdue: number }

/** For selection: what is waiting for the team's human decision and what is still open after the interview. */
export function selectionIndicators(cards: readonly BoardCard[], now: Date): SelectionIndicators {
  return {
    pendingDecision: cards.filter((card) => card.stage === 'pendiente_decision_humana').length,
    interviewed: cards.filter((card) => card.column === 'entrevistados').length,
    waiting: cards.filter((card) => card.column === 'lista_espera').length,
    overdue: overdueActions(cards, now),
  }
}

export type RecruitmentIndicators = { toCall: number; documents: number; requirements: number; overdue: number }

/** For recruitment: who to call, whose papers are missing, which requirements nobody has reviewed, what is late. */
export function recruitmentIndicators(cards: readonly BoardCard[], now: Date): RecruitmentIndicators {
  const labelled = (label: BoardCard['labels'][number]) => cards.filter((card) => card.labels.includes(label)).length
  return {
    toCall: labelled('pendiente_de_llamada'),
    documents: labelled('documentacion_pendiente'),
    requirements: labelled('revisar_requisitos'),
    overdue: overdueActions(cards, now),
  }
}

export type LearnerIndicators = { outstanding: number; overdue: number; nextDue: string | null }

/** For a learner: what is still to hand in, what is already late, and when the next one is due. */
export function learnerIndicators(deliveries: readonly Pick<Delivery, 'state' | 'due_at'>[]): LearnerIndicators {
  const pending = deliveries.filter((delivery) => delivery.state === 'pending')
  const overdue = deliveries.filter((delivery) => delivery.state === 'overdue')
  const nextDue = pending.map((delivery) => delivery.due_at).sort()[0] ?? null
  return { outstanding: pending.length + overdue.length, overdue: overdue.length, nextDue }
}
