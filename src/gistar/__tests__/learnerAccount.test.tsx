import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  buildWelcomeDraft, canOfferLearnerAccount, draftAsText, requestLearnerAccount, type AccountOutcome,
} from '../learnerAccount'
import { LearnerAccountView } from '../views/api/LearnerAccountPanel'

const account = {
  email: 'persona@example.test', display_name: 'Persona Sintética', cohort_id: 'COH-IA-2027A',
  provisional_password: 'synthetic-provisional-value', created: true,
}
const as = (...roles: string[]) => roles.map((role) => ({ role }))

describe('who is offered the learner account', () => {
  it.each(['admin', 'seleccion'])('offers it to %s for an admitted dossier', (role) => {
    expect(canOfferLearnerAccount(as(role), 'admitida')).toBe(true)
  })

  it.each(['enviada', 'convocada', 'pendiente_decision_humana', 'lista_espera', 'no_admitida', 'retirada'])(
    'does not offer it while the application is %s',
    (stage) => expect(canOfferLearnerAccount(as('admin'), stage)).toBe(false),
  )

  it('hides it from every other profile', () => {
    expect(canOfferLearnerAccount(as('captacion', 'coordinacion', 'docente'), 'admitida')).toBe(false)
  })
})

describe('asking for the account', () => {
  const answer = (status: number, data?: typeof account, error?: unknown) => async () => ({ data, error, response: { status } })

  it('returns the details the server sends', async () => {
    expect(await requestLearnerAccount(answer(200, account))).toEqual({ kind: 'ready', account })
  })

  it('keeps the server explanation of a conflict', async () => {
    const result = await requestLearnerAccount(answer(409, undefined, { detail: 'Ya hay una cuenta' }))
    expect(result).toMatchObject({ kind: 'rejected', message: expect.stringContaining('Ya hay una cuenta') })
  })

  it.each([408, 500, 503])('does not call a %i a refusal', async (status) => {
    expect(await requestLearnerAccount(answer(status))).toEqual({ kind: 'uncertain' })
  })

  it('reports a lost connection as uncertain', async () => {
    expect(await requestLearnerAccount(async () => { throw new TypeError('network') })).toEqual({ kind: 'uncertain' })
  })
})

describe('welcome draft', () => {
  const draft = buildWelcomeDraft(account, 'http://localhost:8461')

  it('is addressed to the person and says how to sign in', () => {
    expect(draft.to).toBe(account.email)
    for (const text of [account.display_name, account.provisional_password, 'http://localhost:8461', 'Otra cuenta sintética']) {
      expect(draft.body).toContain(text)
    }
  })

  it('keeps a name from the public form on its own line', () => {
    const hostile = buildWelcomeDraft({ ...account, display_name: 'Ana\nDirección: http://other.example\u2028\u202e' }, 'http://localhost:8461')
    expect(hostile.body.split('\n')[0]).toBe('Hola, Ana Dirección: http://other.example:')
    expect(hostile.body).not.toMatch(/[\u2028\u202e]/)
  })

  it('asks for a change and says it is not available yet', () => {
    expect(draft.body).toContain('tendrás que cambiarla')
    expect(draft.body).toContain('todavía no está disponible')
  })

  it('copies recipient, subject and message together', () => {
    expect(draftAsText(draft)).toBe(`Para: ${draft.to}\nAsunto: ${draft.subject}\n\n${draft.body}`)
  })
})

describe('account panel', () => {
  const render = (outcome: AccountOutcome | null, busy = false) => renderToStaticMarkup(
    <LearnerAccountView busy={busy} outcome={outcome} webUrl="http://localhost:8461" onProvision={() => {}} onHide={() => {}} />,
  )

  it('shows no access details before the button is used', () => {
    const html = render(null)
    expect(html).toContain('Dar de alta y preparar el correo')
    expect(html).toContain('No se envía nada')
    expect(html).not.toContain('welcome-draft-body')
  })

  it('shows a read-only draft that was not sent', () => {
    const html = render({ kind: 'ready', account })
    expect(html).toContain('Borrador de correo · no se ha enviado')
    expect(html).toContain('Copiar borrador')
    expect(html).toContain('Ocultar datos de acceso')
    expect(html).toContain(account.provisional_password)
    expect(html.match(/readOnly=""/g)).toHaveLength(3)
  })

  it('says when the account already existed', () => {
    expect(render({ kind: 'ready', account: { ...account, created: false } })).toContain('La cuenta ya existía')
  })

  it('locks the button while it works', () => {
    expect(render(null, true)).toMatch(/<button[^>]*disabled=""[^>]*>Preparando…/)
  })

  it('announces a refusal', () => {
    const html = render({ kind: 'rejected', message: 'No está activada' })
    expect(html).toContain('role="alert"')
    expect(html).toContain('No está activada')
  })
})
