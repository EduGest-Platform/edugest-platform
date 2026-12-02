import { describe, expect, it } from 'vitest'
import { describeRules, rulesToSend } from '../selectionRules'

describe('selection rules', () => {
  it('explains the rules in words, with the 7-day default', () => {
    expect(describeRules({ selection_quorum: 2, acceptance_days: null }))
      .toBe('2 personas distintas deben coincidir en la decisión. Quien es admitida tiene 7 días para aceptar la plaza.')
    expect(describeRules({ selection_quorum: 1, acceptance_days: 1 })).toContain('1 persona decide')
    expect(describeRules({ selection_quorum: 1, acceptance_days: 1 })).toContain('1 día para')
  })

  it('sends only values the server accepts', () => {
    expect(rulesToSend('2', '10')).toEqual({ body: { selection_quorum: 2, acceptance_days: 10 } })
    expect(rulesToSend('0', '10')).toHaveProperty('problem')
    expect(rulesToSend('6', '10')).toHaveProperty('problem')
    expect(rulesToSend('2', '91')).toHaveProperty('problem')
    expect(rulesToSend('2', '1.5')).toHaveProperty('problem')
    expect(rulesToSend('2', '')).toHaveProperty('problem')
  })
})
