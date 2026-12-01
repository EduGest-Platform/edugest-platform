import { useRef, useState } from 'react'
import { api } from '../../../shared/api/client'
import { useApiSession } from '../../../shared/api/session'
import {
  buildWelcomeDraft, canOfferLearnerAccount, draftAsText, requestLearnerAccount,
  type AccountOutcome, type WelcomeDraft,
} from '../../learnerAccount'
import { Button, Field, Notice, inputCls } from '../../ui'

export function LearnerAccountPanel({ applicationId, stage, place }: { applicationId: string; stage: string; place?: string | null }) {
  const { me } = useApiSession()
  const [outcome, setOutcome] = useState<AccountOutcome | null>(null)
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)

  if (!canOfferLearnerAccount(me?.roles ?? [], stage, place)) return null

  async function provision() {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setOutcome(null)
    const result = await requestLearnerAccount(() => api.POST('/api/v1/applications/{application_id}/learner-account', {
      params: { path: { application_id: applicationId } },
    }))
    sending.current = false
    setBusy(false)
    setOutcome(result)
  }

  return (
    <LearnerAccountView busy={busy} outcome={outcome} webUrl={window.location.origin}
      onProvision={provision} onHide={() => setOutcome(null)} />
  )
}

type ViewProps = {
  busy: boolean
  outcome: AccountOutcome | null
  webUrl: string
  onProvision: () => void
  onHide: () => void
}

export function LearnerAccountView({ busy, outcome, webUrl, onProvision, onHide }: ViewProps) {
  return (
    <section className="grid gap-3 rounded-xl border border-line p-3" aria-label="Alta como coder">
      <h3 className="font-semibold">Alta como coder</h3>
      {outcome?.kind === 'ready' ? (
        <>
          <p role="status" className="text-sm">
            {outcome.account.created ? 'Cuenta creada.' : 'La cuenta ya existía y sigue con la contraseña provisional.'}
          </p>
          <WelcomeDraftCard draft={buildWelcomeDraft(outcome.account, webUrl)} />
          <Button type="button" size="sm" variant="ghost" className="justify-self-start" onClick={onHide}>Ocultar datos de acceso</Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            Crea la cuenta de esta persona admitida y prepara el correo con sus datos de acceso. No se envía nada.
          </p>
          {outcome?.kind === 'rejected' && <Notice tone="warning" live="assertive">{outcome.message}</Notice>}
          {outcome?.kind === 'uncertain' && (
            <Notice tone="warning" live="assertive">
              No se pudo confirmar el alta. Puedes volver a pulsar: no se creará una segunda cuenta.
            </Notice>
          )}
          <Button type="button" size="sm" className="justify-self-start" disabled={busy} onClick={onProvision}>
            {busy ? 'Preparando…' : 'Dar de alta y preparar el correo'}
          </Button>
        </>
      )}
    </section>
  )
}

export function WelcomeDraftCard({ draft }: { draft: WelcomeDraft }) {
  const [copy, setCopy] = useState<'copied' | 'failed' | null>(null)

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draftAsText(draft))
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  return (
    <div className="grid gap-2 rounded-lg border border-line p-3">
      <p className="text-sm font-medium">Borrador de correo · no se ha enviado</p>
      <Field label="Para" htmlFor="welcome-draft-to">
        <input id="welcome-draft-to" className={inputCls} readOnly value={draft.to} />
      </Field>
      <Field label="Asunto" htmlFor="welcome-draft-subject">
        <input id="welcome-draft-subject" className={inputCls} readOnly value={draft.subject} />
      </Field>
      <Field label="Mensaje" htmlFor="welcome-draft-body">
        <textarea id="welcome-draft-body" className={`${inputCls} min-h-64`} readOnly value={draft.body} />
      </Field>
      <Button type="button" size="sm" className="justify-self-start" onClick={copyDraft}>Copiar borrador</Button>
      {copy && (
        <p role="status" className="text-sm">
          {copy === 'copied' ? 'Borrador copiado.' : 'No se pudo copiar. Selecciona el texto y cópialo a mano.'}
        </p>
      )}
    </div>
  )
}
