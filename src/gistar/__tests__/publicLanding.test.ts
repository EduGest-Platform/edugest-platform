import { describe, expect, it } from 'vitest'
import type { PublicCourse } from '../../shared/api/publicCatalog'
import { daysUntil, deadlineText, landingSummary } from '../publicLanding'

const course = (over: Partial<PublicCourse>): PublicCourse => ({
  id: 'C', name: 'Curso', program_id: 'P-IA', program_name: 'IA', opens_on: '2026-10-01', closes_on: '2026-12-15',
  admission_state: 'abierta', capacity: 20, ...over,
})

describe('public landing figures', () => {
  it('counts only open courses, their places and programmes, and points at the first deadline', () => {
    const summary = landingSummary([
      course({ id: 'A', closes_on: '2026-12-20', capacity: 25 }),
      course({ id: 'B', closes_on: '2026-12-10', program_id: 'P-DATA', capacity: 15 }),
      course({ id: 'X', admission_state: 'cerrada', capacity: 99 }),
    ])
    expect(summary.open.map((c) => c.id)).toEqual(['B', 'A'])
    expect(summary.places).toBe(40)
    expect(summary.programs).toBe(2)
    expect(summary.next?.id).toBe('B')
  })

  it('has nothing to point at when no course is open', () => {
    expect(landingSummary([course({ admission_state: 'cerrada' })])).toEqual({ open: [], places: 0, programs: 0, next: null })
  })

  it('says how long is left in plain words', () => {
    const today = new Date(2026, 11, 3)
    expect(daysUntil('2026-12-15', today)).toBe(12)
    expect(deadlineText('2026-12-15', false, today)).toBe('Quedan 12 días para solicitar')
    expect(deadlineText('2026-12-04', false, today)).toBe('Queda 1 día para solicitar')
    expect(deadlineText('2026-12-03', true, today)).toBe('Last day to apply')
    expect(deadlineText('2026-12-01', false, today)).toBe('Plazo cerrado')
  })
})
