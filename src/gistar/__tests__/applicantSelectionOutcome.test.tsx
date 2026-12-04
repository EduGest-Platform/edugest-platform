import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Schemas } from '../../shared/api/client'
import { canOpen, menuFor } from '../config'
import { AppliedSelectionDecision } from '../views/api/ApplicantSelectionOutcome'

const pending: Schemas['OwnSelectionOutcome'] = {
  application_id: 'synthetic-application',
  stage: 'pendiente_decision_humana',
  outcome: null,
  decided_at: null,
  enrollment: null,
  communication: null,
}

describe('applicant selection outcome', () => {
  it('does not infer a decision from the stage alone', () => {
    const html = renderToStaticMarkup(<AppliedSelectionDecision outcome={{ ...pending, stage: 'admitida' }} />)
    expect(html).toContain('Todavía no hay una decisión')
    expect(html).not.toContain('Admitida')
  })

  it('shows the applied waitlist result and date without enrollment', () => {
    const html = renderToStaticMarkup(<AppliedSelectionDecision outcome={{
      ...pending, stage: 'lista_espera', outcome: 'lista_espera', decided_at: '2026-11-26T08:00:00Z',
      communication: { code: 'waiting_list', message: 'Mensaje de lista de espera del servidor.', support_recommendation: null },
    }} />)
    expect(html).toContain('Mensaje de lista de espera del servidor.')
    expect(html).toContain('2026-11-26T08:00:00Z')
    expect(html).not.toContain('Estado de matrícula')
  })

  it('shows the generic non-admission message and recommendation sent by the server', () => {
    const html = renderToStaticMarkup(<AppliedSelectionDecision outcome={{
      ...pending, stage: 'no_admitida', outcome: 'no_admitida', decided_at: '2026-11-26T08:00:00Z',
      communication: {
        code: 'not_admitted', message: 'Mensaje genérico del servidor.', support_recommendation: 'Recomendación genérica del servidor.',
      },
    }} />)
    expect(html).toContain('Mensaje genérico del servidor.')
    expect(html).toContain('Recomendación genérica del servidor.')
  })

  it('shows the verified enrollment without exposing its identifier', () => {
    const html = renderToStaticMarkup(<AppliedSelectionDecision outcome={{
      ...pending, stage: 'admitida', outcome: 'admitida',
      enrollment: { cohort_id: 'COH-SYN', enrollment_id: 'SYNTHETIC-ENROLLMENT-ID', status: 'activa' },
    }} />)
    expect(html).toContain('Estado de matrícula')
    expect(html).toContain('COH-SYN')
    expect(html).not.toContain('SYNTHETIC-ENROLLMENT-ID')
  })

  it.each(['retirada', 'admitida'] as const)('says the admission ended after leaving (stage %s)', (stage) => {
    const html = renderToStaticMarkup(<AppliedSelectionDecision outcome={{
      ...pending, stage, outcome: 'admitida',
      enrollment: { cohort_id: 'COH-SYN', enrollment_id: 'SYNTHETIC-ENROLLMENT-ID', status: 'baja_voluntaria' },
    }} />)
    expect(html).toContain('Tu admisión ha terminado')
    expect(html).not.toContain('Estado de matrícula')
    expect(html).not.toContain('Admitida')
  })

  it('does not offer «Mi candidatura» to coders, with or without the server', () => {
    expect(menuFor('coder', true)).not.toContain('candidatura')
    expect(canOpen('coder', 'candidatura', true)).toBe(false)
    expect(canOpen('coder', 'candidatura')).toBe(false)
  })
})
