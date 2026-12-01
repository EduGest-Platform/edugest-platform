import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../../../shared/api/client'
import { useApiSession } from '../../../shared/api/session'
import {
  REASON_LIMIT, canRecordWithdrawal, canSubmitWithdrawal, kindLabel, requestWithdrawal, type WithdrawalOutcome,
} from '../../withdrawal'
import { Button, Field, Notice, inputCls } from '../../ui'

export function ServerWithdrawal({ applicationId, stage, onDirty, onRecorded }: {
  applicationId: string; stage: string; onDirty: (dirty: boolean) => void; onRecorded: () => void
}) {
  const { me } = useApiSession()
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<WithdrawalOutcome | null>(null)
  const sending = useRef(false)
  useEffect(() => { onDirty(!!reason.trim()) }, [reason, onDirty])

  if (!canRecordWithdrawal(me?.roles ?? [], stage)) return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (sending.current || !canSubmitWithdrawal(reason, confirmed, busy)) return
    sending.current = true
    setBusy(true)
    setOutcome(null)
    const result = await requestWithdrawal(() => api.POST('/api/v1/applications/{application_id}/admission-withdrawals', {
      params: { path: { application_id: applicationId } }, body: { reason: reason.trim() },
    }))
    sending.current = false
    setBusy(false)
    setOutcome(result)
    if (result.kind === 'recorded' || result.kind === 'already') {
      setReason('')
      setConfirmed(false)
      onRecorded()
    }
  }

  return (
    <WithdrawalView reason={reason} confirmed={confirmed} busy={busy} outcome={outcome} onSubmit={submit}
      onReason={(value) => { setReason(value); setConfirmed(false) }} onConfirm={setConfirmed} />
  )
}

export function WithdrawalView({ reason, confirmed, busy, outcome, onSubmit, onReason, onConfirm }: {
  reason: string; confirmed: boolean; busy: boolean; outcome: WithdrawalOutcome | null
  onSubmit: (event: FormEvent) => void; onReason: (value: string) => void; onConfirm: (value: boolean) => void
}) {
  return (
    <section className="grid gap-3 rounded-xl border border-line p-3" aria-label="Renuncia o baja">
      <h3 className="font-semibold">Renuncia o baja</h3>
      <p className="text-sm text-muted">
        Registra que esta persona admitida deja la plaza o la formación. El servidor decide si es renuncia o baja, libera una plaza,
        conserva el historial y avisa al equipo. No promociona a nadie. Nadie registra su propia salida.
      </p>
      {(outcome?.kind === 'recorded' || outcome?.kind === 'already') && (
        <Notice live="polite">
          {outcome.kind === 'already' ? 'Esta salida ya estaba registrada. No se ha cambiado nada: ' : 'Salida registrada: '}
          {kindLabel(outcome.withdrawal.kind)}.
        </Notice>
      )}
      {outcome?.kind === 'rejected' && <Notice tone="warning" live="assertive">{outcome.message}</Notice>}
      {outcome?.kind === 'uncertain' && (
        <Notice tone="warning" live="assertive">
          No se pudo confirmar el registro. Puedes volver a enviarlo: no se liberará una segunda plaza.
        </Notice>
      )}
      <form onSubmit={onSubmit} className="grid gap-3">
        <Field label="Motivo operativo, sin datos de salud ni situación personal" htmlFor="withdrawal-reason">
          <textarea id="withdrawal-reason" className={inputCls} value={reason} maxLength={REASON_LIMIT} required disabled={busy}
            onChange={(event) => onReason(event.target.value)} />
        </Field>
        <label className="text-sm">
          <input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => onConfirm(event.target.checked)} />{' '}
          Confirmo que la persona ha comunicado que deja la plaza o la formación.
        </label>
        <Button type="submit" size="sm" className="justify-self-start" disabled={busy || !confirmed || !reason.trim()}>
          {busy ? 'Registrando…' : 'Registrar renuncia o baja'}
        </Button>
      </form>
    </section>
  )
}
