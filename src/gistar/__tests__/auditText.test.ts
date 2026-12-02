import { describe, expect, it } from 'vitest'
import { actionText, detailsText, targetId, targetText } from '../auditText'

describe('audit log in plain words', () => {
  it('says what happened and about what, and keeps unknown codes as they are', () => {
    expect(actionText('enrollment.documentation_accredited')).toBe('Documentación acreditada')
    expect(actionText('auth.login')).toBe('Inicio de sesión')
    expect(actionText('something.new')).toBe('something.new')
    expect(targetText('enrollment')).toBe('Matrícula')
    expect(targetText('other')).toBe('other')
  })

  it('shows codes people use whole and shortens internal identifiers', () => {
    expect(targetId('CONV-IA-2027A')).toBe('CONV-IA-2027A')
    expect(targetId('1e45499b-0000-4000-8000-000000000000')).toBe('1e45499b')
    expect(targetId(null)).toBe('')
  })

  it('turns details into short «label: value» text', () => {
    expect(detailsText({})).toBe('')
    expect(detailsText({ state: 'accredited', version: 2 })).toBe('estado: acreditada · versión: 2')
    expect(detailsText({ cohort_id: null, out_of_waiting_order: false })).toBe('cohorte: — · fuera del orden de espera: no')
    expect(detailsText({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 })).toBe('a: 1 · b: 2 · c: 3 · d: 4 · y 2 más')
  })
})
