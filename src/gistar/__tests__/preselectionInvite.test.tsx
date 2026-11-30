import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { INVITE_REASON_MAX, canOfferInvitation, sendInvitation, type InviteOutcome } from '../preselectionInvite'
import { PreselectionInviteForm } from '../views/api/ServerPreselectionInvite'

const as = (...roles: string[]) => roles.map((role) => ({ role }))

describe('who is offered the invitation', () => {
  it.each(['admin', 'captacion', 'seleccion'])('offers it to %s while pre-selection is open', (role) => {
    expect(canOfferInvitation(as(role), 'enviada')).toBe(true)
    expect(canOfferInvitation(as(role), 'requisitos_en_revision')).toBe(true)
  })

  it.each(['convocada', 'evaluacion_en_curso', 'pendiente_decision_humana', 'admitida', 'lista_espera', 'no_admitida', 'retirada'])(
    'hides it once the application is %s',
    (stage) => expect(canOfferInvitation(as('admin'), stage)).toBe(false),
  )

  it('hides it from profiles that cannot open a dossier, and from people without a staff role', () => {
    expect(canOfferInvitation(as('coordinacion', 'docente'), 'enviada')).toBe(false)
    expect(canOfferInvitation([], 'enviada')).toBe(false)
  })
})

describe('sending the invitation', () => {
  const answer = (status: number, data?: unknown, error?: unknown) => async () => ({ data, error, response: { status } })

  it('reports success only when the server returns the saved decision', async () => {
    expect(await sendInvitation(answer(201, { id: 'synthetic' }))).toEqual({ kind: 'invited' })
  })

  it('keeps the server explanation for a conflict and asks to read the dossier again', async () => {
    const result = await sendInvitation(answer(409, undefined, { detail: 'La preselección ya terminó' }))
    expect(result).toMatchObject({ kind: 'rejected', stale: true, message: expect.stringContaining('La preselección ya terminó') })
  })

  it.each([401, 403, 404, 422])('treats %i as a refusal that does not change the dossier', async (status) => {
    expect(await sendInvitation(answer(status))).toMatchObject({ kind: 'rejected', stale: false })
  })

  it.each([408, 500, 502, 504])('does not call a %i a refusal, because the decision may have been saved', async (status) => {
    expect(await sendInvitation(answer(status))).toEqual({ kind: 'uncertain' })
  })

  it('reports a lost connection as uncertain', async () => {
    expect(await sendInvitation(async () => { throw new TypeError('network') })).toEqual({ kind: 'uncertain' })
  })
})

describe('invitation form', () => {
  const render = (over: {
    reason?: string; confirmed?: boolean; busy?: boolean; blockedByDraft?: boolean; outcome?: InviteOutcome | null
  } = {}) =>
    renderToStaticMarkup(
      <PreselectionInviteForm
        reason={over.reason ?? 'Motivo sintético'} confirmed={over.confirmed ?? true} busy={over.busy ?? false}
        outcome={over.outcome ?? null} blockedByDraft={over.blockedByDraft ?? false} onReason={() => {}} onConfirmed={() => {}} onSubmit={() => {}} onReload={() => {}}
      />,
    )
  const submitDisabled = (html: string) => /<button[^>]*type="submit"[^>]*disabled=""|<button[^>]*disabled=""[^>]*type="submit"/.test(html)

  it('enables sending only with a reason and an explicit confirmation', () => {
    expect(submitDisabled(render())).toBe(false)
    expect(submitDisabled(render({ confirmed: false }))).toBe(true)
    expect(submitDisabled(render({ reason: '   ' }))).toBe(true)
  })

  it('will not send while another panel has unsaved text that the refresh would discard', () => {
    const html = render({ blockedByDraft: true })
    expect(submitDisabled(html)).toBe(true)
    expect(html).toContain('Deliberación humana')
  })

  it('warns against sensitive data, limits the reason and does not suggest a notice is sent', () => {
    const html = render()
    expect(html).toContain('sin datos de salud ni de situación personal')
    expect(html).toContain(`maxLength="${INVITE_REASON_MAX}"`)
    expect(html).toContain('no envía ningún aviso')
  })

  it('locks the form while the request is pending', () => {
    const html = render({ busy: true })
    expect(html).toContain('<fieldset class="grid min-w-0 gap-3" disabled="">')
    expect(html).toContain('Convocando…')
    expect(submitDisabled(html)).toBe(true)
  })

  it('keeps the written reason after a refusal and announces it', () => {
    const html = render({ outcome: { kind: 'rejected', message: 'No tienes permiso', stale: false } })
    expect(html).toContain('role="alert"')
    expect(html).toContain('No tienes permiso')
    expect(html).toContain('Motivo sintético')
  })

  it('blocks a second send until the dossier is read again when the result is unknown', () => {
    const html = render({ outcome: { kind: 'uncertain' } })
    expect(submitDisabled(html)).toBe(true)
    expect(html).toContain('Actualizar ficha')
  })
})
