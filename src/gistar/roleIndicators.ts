// What each role's home asks of a person, from reads the API already offers. Every figure is a count that points to
// work: nothing here ranks, scores or decides about a person, and a failed read is never turned into a zero.
import type { Schemas } from '../shared/api/client'

type BoardCard = Schemas['BoardCardOut']
type Delivery = Schemas['EnrollmentDelivery']
type ApplicationSelfView = Schemas['ApplicationSelfView']
type ApplicationStatus = { pasos: readonly { estado: string; titulo: string }[] }

/** Cards whose next action date has passed. A missing or unreadable date is not overdue. */
export function overdueActions(cards: readonly Pick<BoardCard, 'next_action_due'>[], now: Date): number {
  return cards.filter(({ next_action_due }) => {
    if (!next_action_due) return false
    const due = new Date(next_action_due)
    return !Number.isNaN(due.getTime()) && due < now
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

/** The application the person is most likely asking about: the one that changed last. */
export function latestApplication<T extends Pick<ApplicationSelfView, 'updated_at'>>(applications: readonly T[]): T | undefined {
  return [...applications].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
}

/** The step of the application that is happening now («ahora»), or nothing when the server marks none. */
export function currentStep(status: ApplicationStatus): string | null {
  return status.pasos.find((step) => step.estado === 'ahora')?.titulo ?? null
}
