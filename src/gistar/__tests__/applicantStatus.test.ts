import { describe, expect, it } from 'vitest'
import { STEP_STATE_TEXT, formatStatusDate, readStatusKey, statusKeyHash, validateLookup } from '../applicantStatus'

const KEY = 'aB3_x-9'.repeat(6)

describe('private status link', () => {
  it('reads back the key it writes', () => {
    expect(readStatusKey(statusKeyHash(KEY))).toBe(KEY)
  })

  it('ignores a missing, empty or too short key', () => {
    expect(readStatusKey('')).toBeNull()
    expect(readStatusKey('#clave=')).toBeNull()
    expect(readStatusKey('#clave=abc')).toBeNull()
    expect(readStatusKey('#otra=' + KEY)).toBeNull()
  })
})

describe('lookup form', () => {
  it('accepts a code and an email', () => {
    expect(validateLookup('ia27a-0042', 'persona@example.test')).toEqual({})
  })

  it('explains each missing field', () => {
    const errors = validateLookup(' ', 'no-es-un-correo')
    expect(Object.keys(errors).sort()).toEqual(['st-code', 'st-email'])
  })
})

describe('wording', () => {
  it('names every step state in words', () => {
    expect(Object.values(STEP_STATE_TEXT).every((text) => text.es.length > 0 && text.en.length > 0)).toBe(true)
  })

  it('writes dates in plain Spanish', () => {
    expect(formatStatusDate('2026-11-30T10:00:00Z')).toBe('30 de noviembre de 2026')
  })

  it('writes dates in English when the page is in English', () => {
    expect(formatStatusDate('2026-11-30T10:00:00Z', 'en')).toBe('30 November 2026')
  })

  it('explains lookup errors in English too', () => {
    const errors = validateLookup('', '', (_es, en) => en)
    expect(errors['st-code']).toMatch(/^Write the code/)
  })
})
