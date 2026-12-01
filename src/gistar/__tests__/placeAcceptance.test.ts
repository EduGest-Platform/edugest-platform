import { describe, expect, it } from 'vitest'
import { canOfferLearnerAccount } from '../learnerAccount'
import { PLACE_TEXT, canRecordAcceptance, isOverdue } from '../placeAcceptance'

const as = (role: string) => [{ role }]

describe('place acceptance (KAN-49)', () => {
  it('lets only selection and administration record it, and only while it is pending', () => {
    expect(canRecordAcceptance(as('seleccion'), 'pendiente_aceptacion')).toBe(true)
    expect(canRecordAcceptance(as('admin'), 'pendiente_aceptacion')).toBe(true)
    for (const role of ['coordinacion', 'captacion', 'docente', 'aspirante']) {
      expect(canRecordAcceptance(as(role), 'pendiente_aceptacion')).toBe(false)
    }
    expect(canRecordAcceptance(as('seleccion'), 'aceptada')).toBe(false)
    expect(canRecordAcceptance(as('seleccion'), null)).toBe(false)
  })

  it('never offers coder access before the place is accepted', () => {
    expect(canOfferLearnerAccount(as('admin'), 'admitida', 'pendiente_aceptacion')).toBe(false)
    expect(canOfferLearnerAccount(as('admin'), 'admitida', 'aceptada')).toBe(true)
  })

  it('explains each state in words', () => {
    expect(PLACE_TEXT.pendiente_aceptacion.label).toBe('Pendiente de aceptación')
    expect(PLACE_TEXT.aceptada.label).toBe('Plaza aceptada')
  })

  it('is overdue only once the deadline has passed', () => {
    const now = Date.parse('2026-12-08T10:00:00Z')
    expect(isOverdue('2026-12-08T09:59:00Z', now)).toBe(true)
    expect(isOverdue('2026-12-08T10:01:00Z', now)).toBe(false)
    expect(isOverdue(null, now)).toBe(false)
  })
})
