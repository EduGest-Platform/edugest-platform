import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../../../shared/api/client'
import { useApiSession } from '../../../shared/api/session'
import { INVITE_REASON_MAX, canOfferInvitation, sendInvitation, type InviteOutcome } from '../../preselectionInvite'
import { Button, Field, Notice, inputCls } from '../../ui'

type Props = {
  applicationId: string
  stage: string
  onDirty: (dirty: boolean) => void
  /** True while the deliberation panel has unsaved text: inviting refreshes that panel and would discard it. */
  blockedByDraft: boolean
  /** Called once the server has saved the invitation. */
  onInvited: () => void
  /** Reads the dossier again, when it changed or when we do not know what was saved. Resolves true if it was read. */
  onReload: () => Promise<boolean>
}

export function ServerPreselectionInvite({ applicationId, stage, onDirty, blockedByDraft, onInvited, onReload }: Props) {
  const { me } = useApiSession()
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<InviteOutcome | null>(null)
  const sending = useRef(false)
  const allowed = canOfferInvitation(me?.roles ?? [], stage)

  const dirty = allowed && reason.trim() !== ''
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  if (!allowed) {
    // After a conflict the dossier has usually moved on. The explanation stays, even though the form is gone.
    return outcome?.kind === 'rejected' ? <Notice tone="warning" live="assertive">{outcome.message}</Notice> : null
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (sending.current || blockedByDraft || !confirmed || !reason.trim()) return
    sending.current = true
    setBusy(true)
    setOutcome(null)
    const result = await sendInvitation(() => api.POST('/api/v1/applications/{application_id}/preselection-decisions', {
      params: { path: { application_id: applicationId } },
      body: { decision: 'convocada', reason: reason.trim() },
    }))
    sending.current = false
    setBusy(false)
    setConfirmed(false)
    if (result.kind === 'invited') {
      setReason('')
      onInvited()
      return
    }
    setOutcome(result)
    if (result.kind === 'rejected' && result.stale) void onReload()
  }

  async function reloadAfterUnknownResult() {
    // Sending stays locked until the dossier has really been read again.
    if (await onReload()) setOutcome(null)
  }

  return (
    <PreselectionInviteForm
      reason={reason}
      confirmed={confirmed}
      busy={busy}
      outcome={outcome}
      blockedByDraft={blockedByDraft}
      onReason={(value) => { setReason(value); setConfirmed(false) }}
      onConfirmed={setConfirmed}
      onSubmit={submit}
      onReload={() => { void reloadAfterUnknownResult() }}
    />
  )
}

type FormProps = {
  reason: string
  confirmed: boolean
  busy: boolean
  outcome: InviteOutcome | null
  blockedByDraft: boolean
  onReason: (value: string) => void
  onConfirmed: (value: boolean) => void
  onSubmit: (event: FormEvent) => void
  onReload: () => void
}

export function PreselectionInviteForm({
  reason, confirmed, busy, outcome, blockedByDraft, onReason, onConfirmed, onSubmit, onReload,
}: FormProps) {
  const uncertain = outcome?.kind === 'uncertain'
  return (
    <section className="grid gap-3 rounded-xl border border-line p-3" aria-label="Fin de la preselección">
      <h3 className="font-semibold">Fin de la preselección</h3>
      <p className="text-muted">
        Convocar pasa la candidatura a selección. No es una admisión y no envía ningún aviso a la persona.
      </p>
      {outcome?.kind === 'rejected' && <Notice tone="warning" live="assertive">{outcome.message}</Notice>}
      {uncertain && (
        <>
          <Notice tone="warning" live="assertive">
            No se pudo confirmar si la convocatoria quedó guardada. Actualiza la ficha antes de volver a intentarlo.
          </Notice>
          <Button type="button" size="sm" variant="ghost" className="justify-self-start" onClick={onReload}>Actualizar ficha</Button>
        </>
      )}
      <form className="grid gap-3" onSubmit={onSubmit} aria-busy={busy}>
        <fieldset className="grid min-w-0 gap-3" disabled={busy}>
          <Field label="Motivo operativo, sin datos de salud ni de situación personal" htmlFor="preselection-invite-reason">
            <textarea id="preselection-invite-reason" className={inputCls} required maxLength={INVITE_REASON_MAX}
              value={reason} onChange={(event) => onReason(event.target.value)} />
          </Field>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={confirmed} onChange={(event) => onConfirmed(event.target.checked)} />
            Confirmo que he revisado el expediente y quiero convocar a esta persona.
          </label>
        </fieldset>
        {blockedByDraft && (
          <p role="status" className="text-sm">Registra o borra el texto de «Deliberación humana» antes de convocar.</p>
        )}
        <Button type="submit" size="sm" className="justify-self-start"
          disabled={busy || uncertain || blockedByDraft || !confirmed || !reason.trim()}>
          {busy ? 'Convocando…' : 'Convocar a selección'}
        </Button>
      </form>
    </section>
  )
}
