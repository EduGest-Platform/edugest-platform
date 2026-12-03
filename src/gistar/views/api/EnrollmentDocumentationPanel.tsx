import { useRef, useState } from 'react'
import { CircleCheck, CircleDashed } from 'lucide-react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { useApiSession } from '../../../shared/api/session'
import { ACTION_TEXT, DOCUMENTATION_TEXT, canManageDocumentation, formalisationText, type EnrollmentSummary } from '../../enrollmentDocumentation'
import { Button, Notice } from '../../ui'

const dateTime = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Madrid' })

/**
 * KAN-49: the enrollment behind an accepted place and its documentation. Everyone who can read the record sees the
 * state in words; only administration accredits or revokes, with the version it read so nothing is overwritten.
 */
export function EnrollmentDocumentationPanel({ summary, onChanged }: { summary: EnrollmentSummary; onChanged: () => void }) {
  const { me } = useApiSession()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState('')
  const [history, setHistory] = useState<Schemas['DocumentationHistory'] | null>(null)
  const [historyError, setHistoryError] = useState('')
  const sending = useRef(false)
  const canManage = canManageDocumentation(me?.roles ?? []) && summary.estado === 'activa'
  const action = ACTION_TEXT[summary.documentacion]
  const params = { params: { path: { enrollment_id: summary.enrollment_id } } }

  async function change() {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setProblem('')
    try {
      const body = { expected_version: summary.documentacion_version }
      const { data, error, response } = summary.documentacion === 'pending'
        ? await api.POST('/api/v1/enrollments/{enrollment_id}/documentation/accredit', { ...params, body })
        : await api.POST('/api/v1/enrollments/{enrollment_id}/documentation/revoke', { ...params, body })
      if (data) {
        setDone(action.done)
        setConfirming(false)
        setHistory(null)
        onChanged()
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

  async function loadHistory() {
    setHistoryError('')
    try {
      const { data, error, response } = await api.GET('/api/v1/enrollments/{enrollment_id}/documentation/history', params)
      if (data) setHistory(data)
      else setHistoryError(problemText(describeApiError(response.status, error)))
    } catch {
      setHistoryError('No se pudo cargar el historial. Inténtalo de nuevo.')
    }
  }

  const Icon = summary.formalizada ? CircleCheck : CircleDashed
  return (
    <section data-tour="enrollment-docs" aria-labelledby={`docs-${summary.enrollment_id}`} className="grid gap-2 rounded-xl border border-line p-3">
      <h3 id={`docs-${summary.enrollment_id}`} className="flex items-center gap-2 font-semibold">
        <Icon className={summary.formalizada ? 'size-4 text-teal-700' : 'size-4 text-muted'} aria-hidden />
        {summary.formalizada ? 'Matrícula formalizada' : 'Matrícula sin formalizar'}
      </h3>
      <ul className="grid gap-1 text-sm">
        <li>Plaza aceptada</li>
        <li>{DOCUMENTATION_TEXT[summary.documentacion]} <span className="text-muted">(versión {summary.documentacion_version})</span></li>
      </ul>
      <p className="text-sm text-muted">{formalisationText(summary)}</p>
      {done && <Notice live="polite">{done}</Notice>}
      {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
      {canManage && !confirming && (
        <div><Button data-tour="docs-accredit" variant={summary.documentacion === 'pending' ? 'primary' : 'ghost'} onClick={() => { setConfirming(true); setDone('') }}>{action.button}</Button></div>
      )}
      {canManage && confirming && (
        <div className="grid gap-2">
          <p className="text-sm font-semibold">{action.confirm}</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void change()}>{busy ? 'Guardando…' : `Sí, ${action.button.toLowerCase()}`}</Button>
            <Button variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>Cancelar</Button>
          </div>
        </div>
      )}
      {!canManage && summary.estado === 'activa' && !summary.formalizada && (
        <p className="text-xs text-muted">Solo Administración puede acreditar la documentación.</p>
      )}
      <div>
        {history === null
          ? <Button data-tour="docs-history" variant="ghost" onClick={() => void loadHistory()}>Ver historial de la documentación</Button>
          : history.items.length === 0
            ? <p className="text-sm text-muted">Todavía no hay cambios en la documentación.</p>
            : (
              <ol aria-label="Historial de la documentación" className="grid gap-1 text-sm">
                {history.items.map((item) => (
                  <li key={item.version}>Versión {item.version}: {DOCUMENTATION_TEXT[item.state]} · {dateTime.format(new Date(item.recorded_at))}</li>
                ))}
              </ol>
            )}
        {historyError && <Notice tone="warning" live="assertive">{historyError}</Notice>}
      </div>
    </section>
  )
}
