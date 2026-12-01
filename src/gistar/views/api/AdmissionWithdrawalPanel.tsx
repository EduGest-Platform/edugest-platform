import { useId, useRef, useState, type FormEvent } from 'react'
import { api } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { FREED_PLACE_NOTE, KIND_TEXT, REASON_MAX, reasonProblem, type WithdrawalKind } from '../../admissionWithdrawal'
import { Button, Notice, inputCls } from '../../ui'

type Target = { applicationId: string } | { enrollmentId: string }

/** POST to the endpoint of the target: the admission record (selection, coordination, admin) or the enrollment (teachers). */
function send(target: Target, reason: string) {
  const body = { reason: reason.trim() }
  return 'applicationId' in target
    ? api.POST('/api/v1/applications/{application_id}/admission-withdrawals', { params: { path: { application_id: target.applicationId } }, body })
    : api.POST('/api/v1/enrollments/{enrollment_id}/admission-withdrawals', { params: { path: { enrollment_id: target.enrollmentId } }, body })
}

/**
 * Records a «renuncia» or «baja» after a confirmation step. It frees the place and ends academic access; it never
 * promotes anyone from the waiting list.
 */
export function AdmissionWithdrawalPanel({ target, onDone }: { target: Target; onDone?: () => void }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<WithdrawalKind | null>(null)
  const sending = useRef(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const found = reasonProblem(reason)
    setProblem(found)
    if (found) {
      document.getElementById(`${id}-reason`)?.focus()
      return
    }
    if (sending.current) return
    sending.current = true
    setBusy(true)
    try {
      const { data, error, response } = await send(target, reason)
      if (data) {
        setDone(data.kind)
        setOpen(false)
        onDone?.()
      } else {
        setProblem(problemText(describeApiError(response.status, error)))
      }
    } catch {
      setProblem('No se pudo conectar con el servidor. Inténtalo de nuevo.')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  if (done)
    return (
      <section aria-label="Renuncia o baja" className="grid gap-2 rounded-xl border border-line p-3">
        <Notice live="polite">{KIND_TEXT[done]}</Notice>
        <p className="text-sm text-muted">{FREED_PLACE_NOTE}</p>
      </section>
    )

  return (
    <section aria-labelledby={`${id}-title`} className="grid gap-3 rounded-xl border border-line p-3">
      <h3 id={`${id}-title`} className="font-semibold">Renuncia o baja</h3>
      <p className="text-sm text-muted">
        Si la persona deja la plaza, regístralo aquí. Se cierra su acceso a la formación y la plaza queda libre. {FREED_PLACE_NOTE}
      </p>
      {!open ? (
        <div><Button variant="ghost" onClick={() => setOpen(true)}>Registrar renuncia o baja</Button></div>
      ) : (
        <form onSubmit={submit} noValidate className="grid gap-3">
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-reason`} className="text-[13px] font-semibold text-ink">
              Motivo <span className="font-normal text-muted">(obligatorio)</span>
            </label>
            <textarea id={`${id}-reason`} className={`${inputCls} min-h-20`} maxLength={REASON_MAX} value={reason}
              aria-invalid={problem ? true : undefined} aria-describedby={`${id}-hint${problem ? ` ${id}-error` : ''}`}
              onChange={(event) => setReason(event.target.value)} />
            <p id={`${id}-hint`} className="text-xs text-muted">Solo el motivo operativo. No escribas datos de salud ni de su situación personal.</p>
            {problem && <p id={`${id}-error`} role="alert" className="text-sm font-semibold text-warning-text">{problem}</p>}
          </div>
          <p className="text-sm font-semibold">¿Confirmas que esta persona deja su plaza? No se puede deshacer desde la pantalla.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>{busy ? 'Registrando…' : 'Confirmar renuncia o baja'}</Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => { setOpen(false); setProblem(null) }}>Cancelar</Button>
          </div>
        </form>
      )}
    </section>
  )
}
