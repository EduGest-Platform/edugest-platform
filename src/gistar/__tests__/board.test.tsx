import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { COLUMNS, NO_FILTERS, filterCards, movesFor, type Card } from '../board'
import { menuFor } from '../config'
import { BoardColumns, BoardFiltersBar } from '../views/api/BoardView'
import { ObservationItems } from '../views/api/ObservationsPanel'

const card = (over: Partial<Card> = {}): Card => ({
  application_id: 'a', codigo: 'IA27A-0001', name: 'Álex Sintético', call_id: 'C1', call_name: 'IA primavera',
  stage: 'enviada', column: 'aspirantes', marks: [], labels: [], next_action_owner: null, next_action_due: null,
  votes: [], quorum: 2, observations: 0, last_observation_at: null, viewers: [], can_edit: true, can_open_dossier: true,
  ...over,
})

describe('board columns', () => {
  it('are the seven of the product decision, in order', () => {
    expect(COLUMNS.map((column) => column.title)).toEqual([
      '1 · Aspirantes', '2 · Entrevistados', '3 · Admitidos', '4 · Lista de espera', '5 · Tal vez', '6 · Esta vez no',
      '7 · Recomendaciones',
    ])
  })
})

describe('filtering the board', () => {
  const maybe = card({ application_id: 'm', column: 'tal_vez', marks: [{ kind: 'tal_vez', detail: 'x' }] })
  const referred = card({
    application_id: 'r', name: 'Bea', column: 'recomendaciones', stage: 'no_admitida', call_id: 'C2',
    marks: [{ kind: 'recomendacion', detail: 'y' }], labels: ['segunda_entrevista'], next_action_owner: 'Laura',
  })
  const all = [card(), maybe, referred]
  const ids = (filters: Partial<typeof NO_FILTERS>) => filterCards(all, { ...NO_FILTERS, ...filters }).map((c) => c.application_id)

  it('answers who is on «maybe» and who was referred to another resource', () => {
    expect(ids({ mark: 'tal_vez' })).toEqual(['m'])
    expect(ids({ mark: 'recomendacion' })).toEqual(['r'])
  })

  it('combines call, column, label and person in charge', () => {
    expect(ids({ callId: 'C2', label: 'segunda_entrevista', owner: 'Laura', column: 'recomendaciones' })).toEqual(['r'])
    expect(ids({ callId: 'C1', column: 'recomendaciones' })).toEqual([])
  })

  it('searches name or code ignoring accents and case', () => {
    expect(ids({ text: 'alex' })).toEqual(['a', 'm'])
    expect(ids({ text: 'ia27a-0001' })).toHaveLength(3)
  })

  it('offers to clear filters only when there are some', () => {
    const bar = (text: string) => renderToStaticMarkup(<BoardFiltersBar cards={all} filters={{ ...NO_FILTERS, text }} onChange={() => {}} />)
    expect(bar('')).not.toContain('Quitar filtros')
    expect(bar('a')).toContain('Quitar filtros')
  })
})

describe('moving a card', () => {
  const labels = (over: Partial<Card>) => movesFor(card(over)).map((move) => move.label)

  it('never moves a card into a column that needs a signed decision', () => {
    for (const column of COLUMNS) {
      const moves = movesFor(card({ column: column.id }))
      expect(moves.filter((move) => move.kind !== 'dossier').every((move) => !/Admit|espera|Esta vez no/.test(move.label))).toBe(true)
    }
  })

  it('sends invitation and voting to the dossier', () => {
    expect(labels({})).toEqual(['Pasar a «Tal vez»', 'Convocar (en la ficha)'])
    expect(labels({ column: 'entrevistados', stage: 'convocada' })).toContain('Votar la decisión (en la ficha)')
  })

  it('offers the referral only after a non-admission', () => {
    expect(labels({ column: 'esta_vez_no', stage: 'no_admitida' })).toEqual(['Recomendar otro recurso'])
  })

  it('offers nothing to somebody who only gives an opinion', () => {
    expect(labels({ can_edit: false, can_open_dossier: false })).toEqual([])
  })
})

describe('board on screen', () => {
  it('shows who is working on a card and the vote count', () => {
    const html = renderToStaticMarkup(
      <BoardColumns cards={[card({ viewers: ['Laura'], votes: [{ actor: 'Ana', decision: 'admitida' }] })]} onlyColumn="" onOpen={() => {}} />,
    )
    expect(html).toContain('Ahora: Laura')
    expect(html).toContain('Votos: 1 de 2')
    expect(html.match(/<section/g)).toHaveLength(7)
  })

  it('shows one column when the column filter is used', () => {
    const html = renderToStaticMarkup(<BoardColumns cards={[]} onlyColumn="tal_vez" onOpen={() => {}} />)
    expect(html.match(/<section/g)).toHaveLength(1)
  })

  it('escapes what people write in an observation', () => {
    const html = renderToStaticMarkup(<ObservationItems items={[{
      id: '1', author: 'Ana', mine: false, body: '<img src=x onerror=alert(1)>', opinion: 'a_favor',
      created_at: '2026-11-30T10:00:00Z',
    }]} />)
    expect(html).not.toContain('<img')
    expect(html).toContain('A favor')
  })

  it('adds candidatures to the coordination menu only with the server', () => {
    expect(menuFor('coordinacion', true)).toContain('candidaturas')
    expect(menuFor('coordinacion', false)).not.toContain('candidaturas')
  })
})
