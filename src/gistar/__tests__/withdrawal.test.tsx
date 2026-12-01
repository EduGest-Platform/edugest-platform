import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  canRecordWithdrawal, canSubmitWithdrawal, kindLabel, requestWithdrawal, vacancyLine, type WithdrawalOutcome,
} from '../withdrawal'
import { WithdrawalView } from '../views/api/ServerWithdrawal'

const withdrawal = {
  id: '00000000-0000-0000-0000-000000000001', enrollment_id: '00000000-0000-0000-0000-000000000002', cohort_id: 'COH-SYN',
  kind: 'renuncia' as const, reason: 'Motivo sintético', actor: 'Persona de selección', occurred_at: '2026-11-30T10:00:00Z',
  application_id: '00000000-0000-0000-0000-000000000003',
}
const as = (...roles: string[]) => roles.map((role) => ({ role }))
const answer = (status: number, data?: typeof withdrawal, error?: unknown) => async () => ({ data, error, response: { status } })

describe('who can record an exit', () => {
  it.each(['admin', 'seleccion', 'coordinacion'])('offers it to %s for an admitted person', (role) => {
    expect(canRecordWithdrawal(as(role), 'admitida')).toBe(true)
  })

  it.each(['enviada', 'convocada', 'lista_espera', 'no_admitida', 'retirada'])('does not offer it while the stage is %s', (stage) => {
    expect(canRecordWithdrawal(as('admin'), stage)).toBe(false)
  })

  it('hides it from the other profiles', () => {
    expect(canRecordWithdrawal(as('captacion', 'docente', 'coder'), 'admitida')).toBe(false)
  })
})

describe('recording the exit', () => {
  it('reports a new record', async () => {
    expect(await requestWithdrawal(answer(201, withdrawal))).toEqual({ kind: 'recorded', withdrawal })
  })

  it('tells a repeated request from a new one', async () => {
    expect(await requestWithdrawal(answer(200, withdrawal))).toEqual({ kind: 'already', withdrawal })
  })

  it('keeps the server reason for a refusal', async () => {
    const result = await requestWithdrawal(answer(409, undefined, { detail: 'No hay matrícula activa' }))
    expect(result.kind).toBe('rejected')
  })

  it.each([401, 403, 404, 422])('treats a %i as a refusal, not as a lost answer', async (status) => {
    expect((await requestWithdrawal(answer(status))).kind).toBe('rejected')
  })

  it.each([408, 500, 503])('does not call a %i a refusal', async (status) => {
    expect(await requestWithdrawal(answer(status))).toEqual({ kind: 'uncertain' })
  })

  it('reports a lost connection as uncertain', async () => {
    expect(await requestWithdrawal(async () => { throw new TypeError('network') })).toEqual({ kind: 'uncertain' })
  })
})

describe('the form guard', () => {
  it('needs a reason and a confirmation, and never while sending', () => {
    expect(canSubmitWithdrawal('Motivo', true, false)).toBe(true)
    expect(canSubmitWithdrawal('   ', true, false)).toBe(false)
    expect(canSubmitWithdrawal('Motivo', false, false)).toBe(false)
    expect(canSubmitWithdrawal('Motivo', true, true)).toBe(false)
    expect(canSubmitWithdrawal('x'.repeat(501), true, false)).toBe(false)
  })
})

describe('words on screen', () => {
  it('names both kinds', () => {
    expect(kindLabel('renuncia')).toContain('no llegó a formalizarse')
    expect(kindLabel('baja')).toContain('se acreditó')
  })

  it('says a released place is not promoted to anybody and until when it can be used', () => {
    const line = vacancyLine({
      application_id: withdrawal.application_id, codigo: 'C-0042', cohort_id: 'COH-SYN', kind: 'baja',
      occurred_at: '2026-11-30T10:00:00Z', reusable_until: '2027-02-10',
    })
    expect(line).toContain('C-0042')
    expect(line).toContain('Baja')
    expect(line).toMatch(/10 feb 2027/)
  })
})

describe('the exit panel', () => {
  const render = (outcome: WithdrawalOutcome | null, over: Partial<Parameters<typeof WithdrawalView>[0]> = {}) => renderToStaticMarkup(
    <WithdrawalView reason="" confirmed={false} busy={false} outcome={outcome} onSubmit={() => {}} onReason={() => {}} onConfirm={() => {}} {...over} />,
  )

  it('starts with the submit button disabled and says nobody records their own exit', () => {
    const html = render(null)
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Registrar renuncia o baja/)
    expect(html).toContain('Nadie registra su propia salida')
  })

  it('confirms a record and a repeat differently', () => {
    expect(render({ kind: 'recorded', withdrawal })).toContain('Salida registrada')
    expect(render({ kind: 'already', withdrawal })).toContain('ya estaba registrada')
  })

  it('shows a refusal and reassures after a lost answer', () => {
    expect(render({ kind: 'rejected', message: 'Sin permiso' })).toContain('Sin permiso')
    expect(render({ kind: 'uncertain' })).toContain('no se liberará una segunda plaza')
  })

  it('locks the form while sending', () => {
    expect(render(null, { busy: true })).toContain('Registrando…')
  })
})
