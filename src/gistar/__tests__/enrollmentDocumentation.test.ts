import { describe, expect, it } from 'vitest'
import { ACTION_TEXT, canManageDocumentation, formalisationText, type EnrollmentSummary } from '../enrollmentDocumentation'

const summary = (patch: Partial<EnrollmentSummary> = {}): EnrollmentSummary => ({
  enrollment_id: '00000000-0000-0000-0000-000000000001', estado: 'activa', documentacion: 'pending', documentacion_version: 1,
  formalizada: false, ...patch,
})

describe('enrollment documentation (KAN-49)', () => {
  it('lets only administration accredit or revoke', () => {
    expect(canManageDocumentation([{ role: 'admin' }])).toBe(true)
    for (const role of ['seleccion', 'coordinacion', 'docente', 'captacion', 'coder']) {
      expect(canManageDocumentation([{ role }])).toBe(false)
    }
  })

  it('says in words whether the enrollment is formalised', () => {
    expect(formalisationText(summary())).toMatch(/sin formalizar.*falta acreditar/)
    expect(formalisationText(summary({ documentacion: 'accredited', formalizada: true }))).toMatch(/^Matrícula formalizada/)
    expect(formalisationText(summary({ estado: 'baja_voluntaria' }))).toMatch(/ya no está activa/)
  })

  it('offers the action that fits the current state', () => {
    expect(ACTION_TEXT.pending.button).toBe('Acreditar documentación')
    expect(ACTION_TEXT.accredited.button).toBe('Revocar acreditación')
  })
})
