import { describe, expect, it } from 'vitest'
import { assignmentPayload, madridDeadline } from '../academicOperations'

describe('Madrid assignment deadlines', () => {
  it('uses winter offset independently of the browser zone', () => {
    expect(madridDeadline('2026-12-03T18:00')).toBe('2026-12-03T17:00:00.000Z')
  })
  it('uses summer offset', () => {
    expect(madridDeadline('2027-07-12T18:00')).toBe('2027-07-12T16:00:00.000Z')
  })
  it.each(['2027-03-28T02:30', '2027-10-31T02:30', '2027-02-30T12:00', 'bad-date'])(
    'rejects missing, repeated or invalid wall time %s', value => {
      expect(() => madridDeadline(value)).toThrow()
    },
  )
  it('keeps publication explicit and puts the optional HTTPS link in the existing description', () => {
    expect(assignmentPayload('  Actividad 1  ', 'Descripción', '2026-12-03T18:00', 'https://example.test/task')).toEqual({
      title: 'Actividad 1', description: 'Descripción\n\nEnlace de la actividad: https://example.test/task',
      due_at: '2026-12-03T17:00:00.000Z', status: 'published',
    })
  })
  it.each(['http://example.test', 'javascript:alert(1)', 'https://user:secret@example.test', 'broken'])(
    'rejects unsafe activity links %s', link => {
      expect(() => assignmentPayload('Actividad', '', '2026-12-03T18:00', link)).toThrow()
    },
  )
  it('enforces the description limit after appending the link', () => {
    expect(() => assignmentPayload('Actividad', 'x'.repeat(3990), '2026-12-03T18:00', 'https://example.test')).toThrow()
  })
})
