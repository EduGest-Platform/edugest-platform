import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api, errorMessage, type Schemas } from '../../../shared/api/client'
import { useLeaveGuard } from '../../useLeaveGuard'
import { Button, Card, Field, Notice, inputCls } from '../../ui'

type Notification = Schemas['AcademicNotificationIn']
type HistoryItem = Schemas['NotificationHistoryOut']

const statusLabels: Record<string, string> = {
  pending: 'Pendiente', sending: 'En proceso', sent: 'Aceptado por SMTP',
  failed: 'Fallido', uncertain: 'Resultado incierto', cancelled: 'Cancelado',
}

export function pendingEmailKey(accountId: string, cohortId: string) {
  return `edugest.pending-email:${accountId}:${cohortId}`
}

export function readPendingEmail(key: string): Notification | null {
  try {
    const payload = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    return payload && typeof payload.enrollment_id === 'string' && typeof payload.topic === 'string'
      && typeof payload.available_at === 'string' && typeof payload.idempotency_key === 'string' ? payload : null
  } catch {
    return null
  }
}

export function AcademicEmail({ cohortId, storageKey, onBusyChange }: {
  cohortId: string; storageKey: string; onBusyChange: (busy: boolean) => void
}) {
  const [recipients, setRecipients] = useState<Schemas['NotificationRecipientOut'][]>([])
  const [loading, setLoading] = useState(true)
  const [recipient, setRecipient] = useState('')
  const [topic, setTopic] = useState('')
  const [topics, setTopics] = useState<Record<string, string>>()
  const [scheduled, setScheduled] = useState(false)
  const [sendAt, setSendAt] = useState('')
  const [draft, setDraft] = useState(() => readPendingEmail(storageKey))
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(Boolean(draft))
  useLeaveGuard(busy)
  useEffect(() => () => onBusyChange(false), [onBusyChange])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const lock = useRef(false)
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [historyError, setHistoryError] = useState('')
  const [historyLoading, setHistoryLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  const [enteredReference, setReference] = useState<string>()
  const [recovered, setRecovered] = useState<HistoryItem | null>(null)
  const [recoveryError, setRecoveryError] = useState('')
  const [recovering, setRecovering] = useState(false)
  const [emailOff, setEmailOff] = useState(false)
  const reference = enteredReference ?? (emailOff && uncertain ? draft?.idempotency_key : undefined) ?? ''

  async function recover() {
    if (!reference.trim() || recovering) return
    setRecovered(null)
    setRecoveryError('')
    setRecovering(true)
    try {
      const result = await api.POST('/api/v1/cohorts/{cohort_id}/email/notifications/recover', {
        params: { path: { cohort_id: cohortId } }, body: { reference: reference.trim() },
      })
      if (result.data) setRecovered(result.data)
      else setRecoveryError(errorMessage(result.error, 'No se pudo consultar la referencia.'))
    } catch {
      setRecoveryError('No se pudo consultar la referencia. Vuelve a consultar antes de registrar otro aviso.')
    } finally {
      setRecovering(false)
    }
  }
  useEffect(() => {
    const controller = new AbortController()
    setHistoryLoading(true)
    setHistoryError('')
    void api.GET('/api/v1/cohorts/{cohort_id}/email/notifications', {
      params: { path: { cohort_id: cohortId } }, signal: controller.signal,
    }).then(result => {
      if (controller.signal.aborted) return
      if (result.data) setHistory(result.data)
      else { setHistory([]); setHistoryError(errorMessage(result.error)) }
    }).catch(() => {
      if (!controller.signal.aborted) { setHistory([]); setHistoryError('No se pudo consultar el historial.') }
    }).finally(() => {
      if (!controller.signal.aborted) setHistoryLoading(false)
    })
    return () => controller.abort()
  }, [cohortId, revision])
  useEffect(() => {
    const controller = new AbortController()
    const options = { params: { path: { cohort_id: cohortId } }, signal: controller.signal }
    void Promise.all([
      api.GET('/api/v1/cohorts/{cohort_id}/email/recipients', options),
      api.GET('/api/v1/cohorts/{cohort_id}/email/topics', options),
    ]).then(([result, topicResult]) => {
      if (controller.signal.aborted) return
      if (isEmailOff(result.error) || isEmailOff(topicResult.error)) return setEmailOff(true)
      if (result.data) setRecipients(result.data)
      else setError(errorMessage(result.error))
      if (topicResult.data) setTopics(topicResult.data)
      else setError(errorMessage(topicResult.error, 'No se pudo consultar el catálogo de temas.'))
    }).catch(() => {
      if (!controller.signal.aborted) setError('No se pudieron consultar las matrículas.')
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [cohortId])
  const topicOptions = Object.entries(topics ?? {})
  const valid = topics !== undefined && (!topicOptions.length || topicOptions.some(([code]) => code === topic)) && (!scheduled || (Number.isFinite(Date.parse(sendAt)) && Date.parse(sendAt) > Date.now())) && recipients.some(item => item.enrollment_id === recipient) && topic.trim().length > 0 && topic.trim().length <= 120 && !Array.from(topic).some(c => c.charCodeAt(0) < 32)
  const reviewedRecipient = draft ? recipients.find(item => item.enrollment_id === draft.enrollment_id) : undefined
  async function submit() {
    if (!draft || lock.current) return
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(draft))
    } catch {
      setError('No se pudo guardar la referencia para recuperar el aviso. La solicitud no se ha enviado.')
      return
    }
    lock.current = true
    onBusyChange(true)
    setBusy(true)
    setError('')
    try {
      const result = await api.POST('/api/v1/cohorts/{cohort_id}/email/notifications', {
        params: { path: { cohort_id: cohortId } }, body: draft,
      })
      if (result.data) {
        sessionStorage.removeItem(storageKey)
        setMessage('Solicitud aceptada en la cola. No confirma la entrega. Referencia: ' + result.data.message_id)
        setRevision(n => n + 1)
        setDraft(null)
        setUncertain(false)
        setTopic('')
        setRecipient('')
        setScheduled(false)
        setSendAt('')
      } else {
        if (result.response.status >= 500 || result.response.status === 409 || result.response.status === 408 || uncertain) {
          setUncertain(true)
        } else {
          sessionStorage.removeItem(storageKey)
        }
        setError(errorMessage(result.error))
      }
    } catch {
      setUncertain(true)
      setError('No se pudo confirmar la solicitud. Reintenta con la misma referencia para evitar duplicados.')
    } finally {
      lock.current = false
      onBusyChange(false)
      setBusy(false)
    }
  }
  async function cancel(messageId: string) {
    if (lock.current || historyLoading || historyError || !history.some(item => item.message_id === messageId && item.status === 'pending')) return
    if (!window.confirm('¿Cancelar esta notificación pendiente?')) return
    lock.current = true
    onBusyChange(true)
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await api.POST('/api/v1/cohorts/{cohort_id}/email/notifications/{message_id}/cancel', {
        params: { path: { cohort_id: cohortId, message_id: messageId } },
      })
      if (result.data) setMessage('Notificación cancelada.')
      else setError(errorMessage(result.error))
    } catch {
      setError('Cancelación no confirmada. Consulta el historial antes de repetir.')
    } finally {
      setHistoryLoading(true)
      setRevision(n => n + 1)
      lock.current = false
      onBusyChange(false)
      setBusy(false)
    }
  }
  return <Card title="Notificación académica">
    {error && <Notice tone="warning" live="assertive">{error}</Notice>}
    {message && <Notice live="polite">{message}</Notice>}
    <NotificationSections emailOff={emailOff} send={<>
    <p className="text-sm text-muted">Solo matrículas del ámbito autorizado. El servidor verifica que estén activas y que tengas permiso de envío. No introduzcas datos sensibles.</p>
    {loading && <Notice live="polite">Cargando matrículas…</Notice>}
    {!loading && !recipients.length && <Notice>No hay matrículas disponibles para seleccionar.</Notice>}
    <Field label="Matrícula destinataria" htmlFor="email-recipient">
      <select id="email-recipient" className={inputCls} value={recipient} disabled={busy || !!draft} onChange={e => { setRecipient(e.target.value); setMessage('') }}>
        <option value="">Selecciona una matrícula</option>
        {recipients.map(item => <option key={item.enrollment_id} value={item.enrollment_id}>
          {item.display_name} · {item.enrollment_id.slice(-8)}
        </option>)}
      </select>
    </Field>
    <Field label="Tema del aviso" htmlFor="email-topic">
      {topicOptions.length ? (
        <select id="email-topic" className={inputCls} value={topic} disabled={busy || !!draft}
          onChange={e => { setTopic(e.target.value); setMessage('') }}>
          <option value="">Selecciona un tema</option>
          {topicOptions.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      ) : (
        <input id="email-topic" className={inputCls} maxLength={120} value={topic} disabled={busy || !!draft || !topics}
          onChange={e => { setTopic(e.target.value); setMessage('') }} />
      )}
    </Field>
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={scheduled} disabled={busy || !!draft} onChange={e => setScheduled(e.target.checked)} /> Programar envío
    </label>
    {scheduled && <Field label="Fecha y hora de envío (hora local)" htmlFor="email-send-at">
      <input id="email-send-at" type="datetime-local" className={inputCls} value={sendAt} disabled={busy || !!draft} onChange={e => setSendAt(e.target.value)} />
    </Field>}
    {!draft ? <Button disabled={!valid || busy} onClick={() => {
      if (!valid || (scheduled && Date.parse(sendAt) <= Date.now())) return
      setError('')
      setDraft({ enrollment_id: recipient, topic: topic.trim(), available_at: scheduled ? new Date(sendAt).toISOString() : new Date().toISOString(), idempotency_key: crypto.randomUUID() })
    }}>Revisar aviso</Button> : <>
      <div className="grid gap-2 text-sm">
        <p><b>Tema solicitado:</b> {topicOptions.find(([code]) => code === draft.topic)?.[1] ?? draft.topic}</p>
        <p>Destinatario: {reviewedRecipient
          ? `${reviewedRecipient.display_name} · ${reviewedRecipient.enrollment_id.slice(-8)}`
          : 'No se puede verificar en la lista actual.'}</p>
        <p>Referencia: {draft.idempotency_key}</p>
        <p>Disponible para envío: {new Date(draft.available_at).toLocaleString('es-ES', { timeZoneName: 'short' })}</p>
      </div>
      {uncertain && <Notice tone="warning">Resultado no confirmado. Conserva esta referencia y consulta el historial. Si reintentas, se utilizará la misma clave para evitar duplicados.</Notice>}
      <Button disabled={busy || !reviewedRecipient} onClick={() => void submit()}>{uncertain ? 'Reintentar con la misma referencia' : 'Confirmar solicitud de envío'}</Button>
      <Button variant="ghost" disabled={busy || uncertain} onClick={() => { setDraft(null); setError('') }}>Descartar revisión</Button>
    </>}
    </>} history={<section className="mt-6 grid gap-3">
      <h3 className="font-semibold">Mis comunicaciones recientes</h3>
      <form className="grid gap-2" onSubmit={event => { event.preventDefault(); void recover() }}>
        <Field label="Referencia de la solicitud" htmlFor="email-recovery-reference">
          <input id="email-recovery-reference" className={inputCls} maxLength={128} value={reference}
            disabled={recovering} onChange={event => { setReference(event.target.value); setRecovered(null); setRecoveryError('') }} />
        </Field>
        <Button type="submit" variant="ghost" disabled={recovering || !reference.trim()}>Consultar referencia</Button>
        {recoveryError && <Notice tone="warning" live="polite">{recoveryError}</Notice>}
        {recovered && <Notice live="polite">
          Solicitud encontrada. Estado: {statusLabels[recovered.status] ?? recovered.status}. ID del aviso: {recovered.message_id}.
        </Notice>}
      </form>
      <Button variant="ghost" disabled={historyLoading} onClick={() => setRevision(n => n + 1)}>Actualizar historial</Button>
      {historyLoading && <Notice live="polite">Consultando historial…</Notice>}
      {historyError && <Notice tone="warning">{historyError}</Notice>}
      {!historyLoading && !historyError && !history.length && <Notice>No hay solicitudes registradas.</Notice>}
      {!historyLoading && !historyError && history.map(item => <div key={item.message_id} className="grid gap-1 text-sm">
        <b>{statusLabels[item.status] ?? item.status}</b>
        <span>Intentos: {item.attempts} · {new Date(item.created_at).toLocaleString('es-ES')}</span>
        <span>Disponible desde: {new Date(item.available_at).toLocaleString('es-ES')}</span>
        {item.sent_at && <span>Aceptado por SMTP: {new Date(item.sent_at).toLocaleString('es-ES', { timeZoneName: 'short' })}</span>}
        {item.status === 'uncertain' && <p className="text-muted">Entrega no confirmada. No generes otra solicitud sin revisar el resultado.</p>}
        <span className="break-all text-xs">{item.message_id}</span>
        {item.status === 'pending' && <Button variant="ghost" disabled={busy} onClick={() => void cancel(item.message_id)}>Cancelar notificación</Button>}
      </div>)}
    </section>} />
  </Card>
}

/**
 * With email off only new sends stop. History and recovery of earlier notices are authorised by the server on their
 * own, so they always stay available.
 */
export function NotificationSections({ emailOff, send, history }: { emailOff: boolean; send: ReactNode; history: ReactNode }) {
  return <>
    {emailOff ? <Notice>{EMAIL_OFF_TEXT}</Notice> : send}
    {history}
  </>
}

export const EMAIL_OFF_TEXT = 'El envío de avisos por correo no está activado en esta instalación. Puedes consultar el historial y las referencias de avisos anteriores.'

/** The server answers «email_disabled» when the email integration is switched off: a setting, not a failure. */
export function isEmailOff(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'email_disabled'
}
