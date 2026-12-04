import { describe, expect, it, vi } from 'vitest'
import { describeApiError, describeProblem, detailText, problemKindFor, problemText } from '../errors'

describe('problemKindFor', () => {
  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [409, 'conflict'],
    [400, 'invalid'],
    [422, 'invalid'],
    [429, 'rate_limited'],
    [500, 'server'],
    [503, 'server'],
    [0, 'network'],
    [undefined, 'network'],
    [418, 'unknown'],
  ] as const)('status %s → %s', (status, kind) => {
    expect(problemKindFor(status)).toBe(kind)
  })
})

describe('describeApiError', () => {
  it('uses our own text for 403 and never leaks the server detail', () => {
    const p = describeApiError(403, { detail: 'role seleccion lacks scope call:IA-2027A' })
    expect(p.kind).toBe('forbidden')
    expect(problemText(p)).not.toContain('scope')
    expect(p.title).toMatch(/permiso/)
  })

  it('tells the person to sign in again on 401', () => {
    const p = describeApiError(401, { detail: 'Invalid token' })
    expect(p.hint).toMatch(/iniciar sesión/)
    expect(problemText(p)).not.toContain('Invalid token')
  })

  it('keeps the field names from a 422 so the person knows what to fix', () => {
    const p = describeApiError(422, { detail: [{ loc: ['body', 'email'], msg: 'value is not a valid email' }] })
    expect(p.kind).toBe('invalid')
    expect(p.hint).toBe('email: value is not a valid email')
  })

  it('does not talk about editing at the same time when the 409 is a duplicate application', () => {
    const p = describeApiError(409, { detail: 'Ya existe una candidatura para esta persona en la convocatoria' })
    expect(p.kind).toBe('conflict')
    expect(problemText(p)).not.toMatch(/editabas|mientras/)
    expect(p.hint).toBe('Ya existe una candidatura para esta persona en la convocatoria')
  })

  it('falls back to a friendly hint when the server sends no detail', () => {
    expect(describeApiError(500).hint).toMatch(/minutos/)
    expect(describeApiError(undefined).kind).toBe('network')
  })
})

describe('detailText', () => {
  it('returns null for empty or missing detail', () => {
    expect(detailText(undefined)).toBeNull()
    expect(detailText({ detail: '' })).toBeNull()
    expect(detailText({ detail: [] })).toBeNull()
  })
})

describe('messages follow the ES/EN switch', () => {
  it('writes the same problem in English when asked', () => {
    expect(describeApiError(401, undefined, 'en').title).toBe('Your session has expired or was closed.')
    expect(describeApiError(401, undefined, 'es').title).toBe('Tu sesión ha caducado o se ha cerrado.')
  })

  it('every problem has an English text with a hint', () => {
    for (const status of [401, 403, 404, 409, 422, 429, 500, 0, 418]) {
      const english = describeApiError(status, undefined, 'en')
      expect(english.title).not.toBe(describeApiError(status, undefined, 'es').title)
      expect(english.hint.length).toBeGreaterThan(0)
    }
  })

  it('uses the saved language when none is given', () => {
    // Node has no localStorage, so the test gives it one with only the saved language.
    let saved = 'en'
    vi.stubGlobal('localStorage', { getItem: () => saved })
    expect(describeProblem('network').title).toBe('Unable to connect to the server.')
    saved = 'es'
    expect(describeProblem('network').title).toBe('No se puede conectar con el servidor.')
    vi.unstubAllGlobals()
  })

  it('falls back to Spanish when no language is saved', () => {
    expect(describeProblem('network').title).toBe('No se puede conectar con el servidor.')
  })
})
