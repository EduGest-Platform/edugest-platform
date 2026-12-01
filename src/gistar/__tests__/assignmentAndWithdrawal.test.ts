import { describe, expect, it } from 'vitest'
import { assignmentBody, emptyAssignmentForm, localToIso, rubricLines, validateAssignment } from '../assignmentForm'
import { canRecordWithdrawal, reasonProblem, REASON_MAX } from '../admissionWithdrawal'

describe('activity deadline in Madrid time', () => {
  it('uses +01:00 in winter and +02:00 in summer', () => {
    expect(localToIso('2026-12-12T23:59')).toBe('2026-12-12T23:59:00+01:00')
    expect(localToIso('2027-07-01T10:00')).toBe('2027-07-01T10:00:00+02:00')
  })

  it('keeps the right offset on the day the clocks go back', () => {
    expect(localToIso('2027-10-31T12:00')).toBe('2027-10-31T12:00:00+01:00')
  })

  it('follows the cohort time zone when it is not Madrid', () => {
    expect(localToIso('2026-12-12T23:59', 'Atlantic/Canary')).toBe('2026-12-12T23:59:00+00:00')
  })

  it('refuses anything that is not a date and time', () => {
    expect(localToIso('')).toBeNull()
    expect(localToIso('mañana')).toBeNull()
  })
})

describe('new activity form', () => {
  const now = Date.parse('2026-12-01T10:00:00Z')
  const valid = { ...emptyAssignmentForm(), title: 'Proyecto final', due: '2026-12-12T23:59', rubric: 'Funciona\n\n  Tests  \n' }

  it('accepts a complete activity and builds its body', () => {
    expect(validateAssignment(valid, undefined, now)).toEqual({})
    expect(assignmentBody(valid)).toEqual({
      title: 'Proyecto final', description: '', due_at: '2026-12-12T23:59:00+01:00', rubric: ['Funciona', 'Tests'], status: 'published',
    })
  })

  it('explains a short title, a missing or past deadline and too many criteria', () => {
    const errors = validateAssignment({ ...valid, title: 'P', due: '', rubric: Array.from({ length: 21 }, (_, i) => `c${i}`).join('\n') }, undefined, now)
    expect(Object.keys(errors).sort()).toEqual(['act-due', 'act-rubric', 'act-title'])
    expect(validateAssignment({ ...valid, due: '2026-11-30T10:00' }, undefined, now)['act-due']).toMatch(/posterior/)
  })

  it('saves a draft when it is not published', () => {
    expect(assignmentBody({ ...valid, publish: false }).status).toBe('draft')
  })

  it('ignores empty rubric lines', () => {
    expect(rubricLines('\n a \n\nb')).toEqual(['a', 'b'])
  })
})

describe('withdrawal', () => {
  const role = (name: string) => [{ role: name }]

  it('is offered on admitted records to selection, coordination and admin only', () => {
    expect(canRecordWithdrawal(role('seleccion'), 'admitida')).toBe(true)
    expect(canRecordWithdrawal(role('coordinacion'), 'admitida')).toBe(true)
    expect(canRecordWithdrawal(role('admin'), 'admitida')).toBe(true)
    expect(canRecordWithdrawal(role('captacion'), 'admitida')).toBe(false)
    expect(canRecordWithdrawal(role('seleccion'), 'lista_espera')).toBe(false)
  })

  it('needs a reason within the limit', () => {
    expect(reasonProblem('  ')).toMatch(/motivo/)
    expect(reasonProblem('x'.repeat(REASON_MAX + 1))).toMatch(/500/)
    expect(reasonProblem('Ha encontrado trabajo')).toBeNull()
  })
})
