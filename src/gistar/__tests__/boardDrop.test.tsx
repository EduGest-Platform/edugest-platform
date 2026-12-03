import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { dropMove, type Card } from '../board'
import { BoardColumns } from '../views/api/BoardView'

const card = (over: Partial<Card> = {}): Card => ({
  application_id: 'a', codigo: 'IA27A-0001', name: 'Álex Sintético', call_id: 'C1', call_name: 'IA primavera',
  stage: 'enviada', column: 'aspirantes', marks: [], labels: [], next_action_owner: null, next_action_due: null,
  votes: [], quorum: 2, observations: 0, last_observation_at: null, viewers: [], can_edit: true, can_open_dossier: true,
  ...over,
})

const interviewed = card({ stage: 'convocada', column: 'entrevistados' })
const kind = (move: ReturnType<typeof dropMove>) => move?.kind

describe('dropping a card on another column', () => {
  it('does nothing when the card stays in its column', () => {
    expect(dropMove(card(), 'aspirantes')).toBeNull()
  })

  it('invites to selection or opens the vote in the dossier, where the decision is recorded', () => {
    expect(dropMove(card(), 'entrevistados')).toEqual({ kind: 'dossier', label: 'Convocar a selección (en la ficha)' })
    for (const target of ['admitidos', 'lista_espera', 'esta_vez_no'] as const) {
      expect(dropMove(interviewed, target), target).toEqual({ kind: 'dossier', label: 'Votar la decisión (en la ficha)' })
    }
    expect(kind(dropMove(card({ stage: 'lista_espera', column: 'lista_espera' }), 'admitidos'))).toBe('dossier')
  })

  it('sets and removes the marks, which need their note or a confirmation', () => {
    expect(dropMove(interviewed, 'tal_vez')).toEqual({ kind: 'mark', mark: 'tal_vez', label: 'Pasar a «Tal vez»' })
    const maybe = card({ stage: 'convocada', column: 'tal_vez' })
    expect(kind(dropMove(maybe, 'entrevistados'))).toBe('unmark')
    expect(dropMove(maybe, 'aspirantes')).toMatchObject({ kind: 'blocked' })
    const notNow = card({ stage: 'no_admitida', column: 'esta_vez_no' })
    expect(dropMove(notNow, 'recomendaciones')).toEqual({ kind: 'mark', mark: 'recomendacion', label: 'Recomendar otro recurso' })
    expect(kind(dropMove(card({ stage: 'no_admitida', column: 'recomendaciones' }), 'esta_vez_no'))).toBe('unmark')
  })

  it('never moves a card backwards or skips a step', () => {
    const admitted = card({ stage: 'admitida', column: 'admitidos' })
    for (const target of ['aspirantes', 'entrevistados', 'lista_espera', 'esta_vez_no'] as const) {
      expect(dropMove(admitted, target), target).toMatchObject({ kind: 'blocked' })
    }
    expect(dropMove(interviewed, 'aspirantes')).toMatchObject({ kind: 'blocked' })
    expect(dropMove(card(), 'admitidos')).toMatchObject({ kind: 'blocked' })
    expect(dropMove(card({ stage: 'lista_espera', column: 'lista_espera' }), 'esta_vez_no')).toMatchObject({ kind: 'blocked' })
  })

  it('respects what the profile may do', () => {
    expect(dropMove(card({ can_edit: false }), 'tal_vez')).toEqual({ kind: 'blocked', reason: 'Tu perfil no puede mover esta tarjeta.' })
    expect(dropMove(card({ can_open_dossier: false }), 'entrevistados')).toMatchObject({ kind: 'blocked' })
  })
})

describe('dragging on the board', () => {
  it('makes cards draggable only when the board accepts drops and the profile can act', () => {
    const html = (onDrop?: () => void, over: Partial<Card> = {}) =>
      renderToStaticMarkup(<BoardColumns cards={[card(over)]} onlyColumn="" onOpen={() => {}} onDrop={onDrop} />)
    expect(html(() => {})).toContain('draggable="true"')
    expect(html()).not.toContain('draggable="true"')
    expect(html(() => {}, { can_edit: false, can_open_dossier: false })).not.toContain('draggable="true"')
  })
})
