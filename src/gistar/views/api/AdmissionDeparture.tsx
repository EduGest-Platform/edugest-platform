import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, errorMessage, type Schemas } from '../../../shared/api/client'
import { Modal } from '../../components/Modal'
import { useLeaveGuard } from '../../useLeaveGuard'
import { Button, Field, Notice, inputCls } from '../../ui'

export function AdmissionDeparture({ target, label, onRecorded, onBlockedChange }: {
  target: { applicationId: string } | { enrollmentId: string }
  label: string
  onRecorded: () => void
  onBlockedChange?: (blocked: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<Schemas['EnrollmentWithdrawalOut'] | null>(null)
  const lock = useRef(false)
  const blocked = busy || uncertain
  useLeaveGuard(blocked, open && reason.trim() && !receipt ? 'Hay un motivo sin guardar. ¿Quieres salir?' : undefined)
  useEffect(() => { onBlockedChange?.(open); return () => onBlockedChange?.(false) }, [open, onBlockedChange])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current || !confirmed || !reason.trim() || receipt) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const body = { reason: reason.trim() }
      const result = 'applicationId' in target
        ? await api.POST('/api/v1/applications/{application_id}/admission-withdrawals', {
          params: { path: { application_id: target.applicationId } }, body,
        })
        : await api.POST('/api/v1/enrollments/{enrollment_id}/admission-withdrawals', {
          params: { path: { enrollment_id: target.enrollmentId } }, body,
        })
      if (result.data) {
        setReceipt(result.data)
        setUncertain(false)
        onRecorded()
      } else {
        setUncertain(result.response.status >= 500 || result.response.status === 408)
        setError(errorMessage(result.error, 'No se pudo registrar la salida. Actualiza el expediente antes de continuar.'))
      }
    } catch {
      setUncertain(true)
      setError('No se confirmó el resultado. Puedes consultar de nuevo enviando el mismo motivo: se recuperará la primera salida si ya se registró.')
    } finally { lock.current = false; setBusy(false) }
  }

  return <>
    <Button variant="ghost" onClick={() => setOpen(true)}>Registrar renuncia o baja</Button>
    {open && <Modal open onClose={() => { if (!blocked) setOpen(false) }} closeBlocked={blocked}
      dirty={!!reason.trim() && !receipt} title="Registrar renuncia o baja voluntaria" subtitle={label} size="md">
      <div className="grid gap-3">
        <p>Registra únicamente la decisión comunicada por esta persona. El servidor distingue renuncia y baja según la formalización documental.</p>
        <Notice tone="warning">La salida libera una plaza y termina el acceso académico activo. Conserva el historial y no admite a nadie de la lista de espera automáticamente.</Notice>
        {error && <Notice tone="warning" live="assertive">{error}</Notice>}
        {receipt ? <Notice live="polite">Salida confirmada: {receipt.kind === 'renuncia' ? 'Renuncia' : 'Baja voluntaria'}. Referencia: {receipt.id}. Motivo registrado: {receipt.reason}.</Notice> : <form onSubmit={event => void submit(event)} className="grid gap-3">
          <Field label="Motivo operativo (sin datos sensibles)" htmlFor="departure-reason">
            <textarea id="departure-reason" className={inputCls} required maxLength={500} value={reason}
              disabled={blocked} onChange={event => { setReason(event.target.value); setConfirmed(false) }} />
          </Field>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={blocked}
            onChange={event => setConfirmed(event.target.checked)} />He comprobado la persona y confirmo su renuncia o baja voluntaria.</label>
          <Button type="submit" disabled={busy || !confirmed || !reason.trim()}>{busy ? 'Registrando…' : uncertain ? 'Recuperar el resultado con el mismo motivo' : 'Confirmar salida'}</Button>
        </form>}
        {uncertain && <Button variant="ghost" disabled={busy} onClick={() => {
          if (window.confirm('El cambio puede haberse guardado. ¿Salir y consultar el expediente antes de realizar otra operación?')) {
            setUncertain(false); setOpen(false)
          }
        }}>Salir para comprobar el expediente</Button>}
      </div>
    </Modal>}
  </>
}
