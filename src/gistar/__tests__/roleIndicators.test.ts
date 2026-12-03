import { describe, expect, it } from 'vitest'
import type { Schemas } from '../../shared/api/client'
import {
  learnerIndicators, overdueActions, recruitmentIndicators, selectionIndicators,
} from '../roleIndicators'

type Card = Schemas['BoardCardOut']
const NOW = new Date('2026-12-03T10:00:00Z')

const card = (patch: Partial<Card>): Card => ({
  application_id: crypto.randomUUID(), call_id: 'CALL-IA', call_name: 'IA sintética', can_edit: false, can_open_dossier: true,
  codigo: 'A-001', column: 'aspirantes', labels: [], last_observation_at: null, marks: [], name: 'Persona sintética',
  next_action_due: null, next_action_owner: null, observations: 0, quorum: 2, stage: 'enviada', viewers: [], votes: [], ...patch,
})

describe('overdue actions', () => {
  it('counts only dates that have passed, and ignores missing or unreadable ones', () => {
    const cards = [card({ next_action_due: '2026-12-01T09:00:00Z' }), card({ next_action_due: '2026-12-09T09:00:00Z' }),
      card({ next_action_due: null }), card({ next_action_due: 'not a date' })]
    expect(overdueActions(cards, NOW)).toBe(1)
  })
})

describe('overdue actions by calendar day in Madrid', () => {
  const due = (value: string) => [card({ next_action_due: value })]
  it('does not call a task due today late, in winter or summer', () => {
    expect(overdueActions(due('2026-12-03'), new Date('2026-12-03T00:30:00Z'))).toBe(0)
    expect(overdueActions(due('2026-12-03'), new Date('2026-12-03T22:30:00Z'))).toBe(0)
    expect(overdueActions(due('2026-07-03'), new Date('2026-07-03T00:30:00Z'))).toBe(0)
  })
  it('calls yesterday late', () => {
    expect(overdueActions(due('2026-12-02'), new Date('2026-12-03T10:00:00Z'))).toBe(1)
  })
  it('turns over at Madrid midnight, not at UTC midnight', () => {
    expect(overdueActions(due('2026-12-03'), new Date('2026-12-03T22:59:00Z'))).toBe(0)
    expect(overdueActions(due('2026-12-03'), new Date('2026-12-03T23:00:00Z'))).toBe(1)
  })
})

describe('selection indicators', () => {
  it('counts what waits for the human decision, the interviewed, the waiting list and the late actions', () => {
    const cards = [
      card({ stage: 'pendiente_decision_humana', column: 'entrevistados' }), card({ stage: 'evaluacion_en_curso', column: 'entrevistados' }),
      card({ stage: 'lista_espera', column: 'lista_espera', next_action_due: '2026-11-30T09:00:00Z' }), card({}),
    ]
    expect(selectionIndicators(cards, NOW)).toEqual({ pendingDecision: 1, interviewed: 2, waiting: 1, overdue: 1 })
  })

  it('is all zeros for an empty board, because an empty board really has nothing waiting', () => {
    expect(selectionIndicators([], NOW)).toEqual({ pendingDecision: 0, interviewed: 0, waiting: 0, overdue: 0 })
  })
})

describe('recruitment indicators', () => {
  it('counts each label that asks for an action, and a card with several labels counts once in each', () => {
    const cards = [
      card({ labels: ['pendiente_de_llamada', 'documentacion_pendiente'] }), card({ labels: ['pendiente_de_llamada'] }),
      card({ labels: ['revisar_requisitos'] }), card({ labels: ['segunda_entrevista'], next_action_due: '2026-12-02T09:00:00Z' }),
    ]
    expect(recruitmentIndicators(cards, NOW)).toEqual({ toCall: 2, documents: 1, requirements: 1, overdue: 1 })
  })
})

describe('learner indicators', () => {
  it('counts what is still to hand in, what is late, and the earliest pending due date', () => {
    const items = [
      { state: 'pending', due_at: '2026-12-10T10:00:00Z' }, { state: 'pending', due_at: '2026-12-05T10:00:00Z' },
      { state: 'overdue', due_at: '2026-11-28T10:00:00Z' }, { state: 'on_time', due_at: '2026-11-20T10:00:00Z' },
      { state: 'late', due_at: '2026-11-21T10:00:00Z' },
    ] as const
    expect(learnerIndicators(items)).toEqual({ outstanding: 3, overdue: 1, nextDue: '2026-12-05T10:00:00Z' })
  })

  it('has no next date when nothing is pending', () => {
    expect(learnerIndicators([{ state: 'on_time', due_at: '2026-11-20T10:00:00Z' }])).toEqual({ outstanding: 0, overdue: 0, nextDue: null })
  })
})
