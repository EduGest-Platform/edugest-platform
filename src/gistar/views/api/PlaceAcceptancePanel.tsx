import { useRef, useState } from 'react'
import { api } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { useApiSession } from '../../../shared/api/session'
import { PLACE_TEXT, canRecordAcceptance, formatDeadline, isOverdue, type PlaceState } from '../../placeAcceptance'
import { Button, Notice } from '../../ui'

/**
 * KAN-49: shows whether the admitted person has accepted the place and, for selection and administration, records it
 * after a confirmation step. The server creates the enrollment once; this panel never creates anything by itself.
 */
export function PlaceAcceptancePanel({ applicationId, place, deadline, onAccepted }: {
  applicationId: string
  place: PlaceState
  deadline?: string | null
  onAccepted: () => void
}) {
  const { me } = useApiSession()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState<'accepted' | 'expired' | null>(null)
  const sending = useRef(false)
  const canRecord = canRecordAcceptance(me?.roles ?? [], place)
  const overdue = place === 'pendiente_aceptacion' && isOverdue(deadline)
  const text = PLACE_TEXT[done === 'accepted' ? 'aceptada' : place]

  async function record(action: 'accept' | 'expire') {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setProblem('')
    try {
      const params = { params: { path: { application_id: applicationId } } }
      const { data, error, response } = action === 'accept'
        ? await api.POST('/api/v1/applications/{application_id}/place-acceptance', params)
        : await api.POST('/api/v1/applications/{application_id}/place-acceptance-expiry', params)
      if (data) {
        setDone(action === 'accept' ? 'accepted' : 'expired')
        setConfirming(false)
        onAccepted()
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

  return (
    <section data-tour="place-acceptance" aria-labelledby={`place-${applicationId}`} className="grid gap-2 rounded-xl border border-line p-3">
      <h3 id={`place-${applicationId}`} className="font-semibold">
        Aceptación de plaza: {done === 'expired' ? 'Plazo vencido' : overdue ? 'Plazo vencido sin respuesta' : text.label}
      </h3>
      {!done && <p className="text-sm text-muted">{text.detail}</p>}
      {place === 'pendiente_aceptacion' && deadline && !done && (
        <p className="text-sm"><b className="font-semibold">{overdue ? 'El plazo venció el' : 'Plazo para aceptar:'}</b> {formatDeadline(deadline)}</p>
      )}
      {done === 'accepted' && <Notice live="polite">Plaza aceptada y matrícula creada.</Notice>}
      {done === 'expired' && <Notice live="polite">Vencimiento registrado: la plaza queda libre. Nadie de la lista de espera pasa a admitido solo; lo decide una persona.</Notice>}
      {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
      {canRecord && !done && !confirming && (
        <div>
          {overdue
            ? <Button data-tour="place-record" onClick={() => setConfirming(true)}>Registrar plazo vencido</Button>
            : <Button data-tour="place-record" onClick={() => setConfirming(true)}>Registrar plaza aceptada</Button>}
        </div>
      )}
      {canRecord && !done && confirming && (
        <div className="grid gap-2">
          <p className="text-sm font-semibold">
            {overdue
              ? '¿Confirmas que la persona no respondió a tiempo? Se libera la plaza y el expediente se conserva.'
              : '¿La persona ha confirmado que acepta la plaza? Se creará su matrícula en la cohorte asignada.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void record(overdue ? 'expire' : 'accept')}>
              {busy ? 'Registrando…' : overdue ? 'Sí, registrar plazo vencido' : 'Sí, registrar plaza aceptada'}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>Cancelar</Button>
          </div>
          <p className="text-xs text-muted">Si no la acepta, registra la renuncia con su motivo más abajo.</p>
        </div>
      )}
    </section>
  )
}
