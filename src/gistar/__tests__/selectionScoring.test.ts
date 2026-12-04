import { describe, expect, it } from 'vitest'
import { disagreements, draftFrom, formatAverage, hasUnsavedScores, levelLabel, missing, toWrite, type ApplicationScores } from '../selectionScoring'

const scale = [1, 2, 3, 4, 5].map((value, i) => ({ value, label: ['Muy bajo', 'Bajo', 'Adecuado', 'Bueno', 'Excelente'][i] }))
const criteria = [
  { id: 'm', name: 'Motivación', description: '' },
  { id: 'd', name: 'Disponibilidad', description: '' },
]
const scores = (over: Partial<ApplicationScores> = {}): ApplicationScores => ({
  criteria, scale, mine: [], complete: false, can_score: true, revealed: false, others: [], summary: [], overall: null, ...over,
})

describe('selection scoring', () => {
  it('starts from what the evaluator already scored', () => {
    const draft = draftFrom(scores({ mine: [{ criterion_id: 'm', value: 4, comment: 'Clara' }] }))
    expect(draft).toEqual({ m: { value: 4, comment: 'Clara' }, d: { value: null, comment: '' } })
    expect(missing(criteria, draft).map((c) => c.name)).toEqual(['Disponibilidad'])
  })

  it('knows when the draft holds scores or comments not saved yet', () => {
    const saved = scores({ mine: [{ criterion_id: 'm', value: 4, comment: 'Clara' }] })
    const draft = draftFrom(saved)
    expect(hasUnsavedScores(saved, draft)).toBe(false)
    expect(hasUnsavedScores(saved, { ...draft, d: { value: 3, comment: '' } })).toBe(true)
    expect(hasUnsavedScores(saved, { ...draft, m: { value: 4, comment: 'Clara y concreta' } })).toBe(true)
    expect(hasUnsavedScores(saved, { ...draft, m: { value: 4, comment: 'Clara  ' } })).toBe(false)
  })

  it('sends only scored criteria, without empty comments', () => {
    expect(toWrite(criteria, { m: { value: 3, comment: '  ' }, d: { value: null, comment: 'x' } }))
      .toEqual({ scores: [{ criterion_id: 'm', value: 3, comment: null }] })
  })

  it('names each level and shows averages the Spanish way', () => {
    expect(levelLabel(scale, 5)).toBe('Excelente')
    expect(levelLabel(scale, null)).toBe('Sin puntuar')
    expect(formatAverage(3.25)).toBe('3,3')
    expect(formatAverage(null)).toBe('—')
  })

  it('flags the criteria where the team is two points or more apart', () => {
    const summary = [
      { criterion_id: 'm', average: 3, lowest: 2, highest: 4, count: 2 },
      { criterion_id: 'd', average: 4.5, lowest: 4, highest: 5, count: 2 },
    ]
    expect(disagreements(scores({ summary })).map((c) => c.name)).toEqual(['Motivación'])
    expect(disagreements(scores({ summary: [{ criterion_id: 'm', average: 1, lowest: 1, highest: 5, count: 1 }] }))).toEqual([])
  })
})
