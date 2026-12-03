import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, errorMessage, type Schemas } from '../../../shared/api/client'
import { assignmentPayload } from '../../academicOperations'
import { Modal } from '../../components/Modal'
import { useLeaveGuard } from '../../useLeaveGuard'
import { Button, Card, Field, Notice, inputCls } from '../../ui'

const dateLabel = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'medium', timeStyle: 'short' })

export function TeacherAssignments({ cohortId, onBlockedChange }: {
  cohortId: string; onBlockedChange: (blocked: boolean) => void
}) {
  const [items, setItems] = useState<Schemas['AssignmentOut'][] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [deadline, setDeadline] = useState('')
  const [link, setLink] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const lock = useRef(false)
  const blocked = busy || uncertain
  const dirty = !!(title || description || deadline || link)
  useLeaveGuard(blocked, dirty ? 'Hay una actividad sin guardar. ¿Quieres salir?' : undefined)
  useEffect(() => { onBlockedChange(open); return () => onBlockedChange(false) }, [open, onBlockedChange])
  useEffect(() => {
    const controller = new AbortController()
    setItems(null); setLoadError('')
    void api.GET('/api/v1/cohorts/{cohort_id}/assignments', {
      params: { path: { cohort_id: cohortId } }, signal: controller.signal,
    }).then(result => {
      if (controller.signal.aborted) return
      if (result.data) setItems(result.data.items)
      else setLoadError(errorMessage(result.error, 'No se pudieron cargar las actividades.'))
    }).catch(() => { if (!controller.signal.aborted) setLoadError('No se pudo conectar. Vuelve a cargar las actividades.') })
    return () => controller.abort()
  }, [cohortId, attempt])

  function clearDraft() {
    setTitle(''); setDescription(''); setDeadline(''); setLink(''); setConfirmed(false)
    setUncertain(false); setError(''); setOpen(false)
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current || uncertain || !confirmed) return
    let body: Schemas['AssignmentWrite']
    try { body = assignmentPayload(title, description, deadline, link) }
    catch (error) { setError((error as Error).message); return }
    lock.current = true; setBusy(true); setError(''); setNotice('')
    try {
      const result = await api.POST('/api/v1/cohorts/{cohort_id}/assignments', {
        params: { path: { cohort_id: cohortId } }, body,
      })
      if (result.data) {
        setNotice(`Actividad publicada: ${result.data.title}. Referencia: ${result.data.id}.`)
        clearDraft(); setAttempt(value => value + 1)
      } else {
        setUncertain(result.response.status >= 500 || result.response.status === 408)
        setError(errorMessage(result.error, 'No se pudo confirmar la creación de la actividad.'))
      }
    } catch { setUncertain(true); setError('Resultado sin confirmar. Revisa las actividades publicadas antes de crear otra.') }
    finally { lock.current = false; setBusy(false) }
  }
  const activityList = <>
    {loadError && <Notice tone="warning" live="assertive">{loadError}</Notice>}
    {!items && !loadError && <p role="status">Cargando actividades…</p>}
    {items && !items.length && <p>No hay actividades publicadas.</p>}
    {!!items?.length && <ul className="grid gap-2">{items.map(item => <li key={item.id} className="rounded-lg border border-line p-3">
      <p className="font-medium">{item.title}</p>
      <p className="text-sm">Plazo: {dateLabel.format(new Date(item.due_at))} · Europe/Madrid</p>
      <p className="whitespace-pre-wrap break-words text-sm text-muted">{item.description}</p>
      <p className="text-xs text-muted">Referencia: {item.id}</p>
    </li>)}</ul>}
  </>
  return <Card tour="teacher-activities" title="Actividades de la cohorte" action={<Button disabled={open} onClick={() => setOpen(true)}>Nueva actividad</Button>}>
    {notice && <Notice live="polite">{notice}</Notice>}
    <Button variant="ghost" disabled={busy} onClick={() => setAttempt(value => value + 1)}>Actualizar actividades</Button>
    {activityList}
    {open && <Modal open onClose={() => { if (!blocked) clearDraft() }} dirty={dirty} closeBlocked={blocked}
      title="Nueva actividad" subtitle={`Cohorte: ${cohortId}`} size="lg">
      {error && <Notice tone="warning" live="assertive">{error}</Notice>}
      <form className="grid gap-3" onSubmit={event => void submit(event)}>
        <Field label="Título" htmlFor="assignment-title"><input id="assignment-title" className={inputCls} required minLength={3} maxLength={160} disabled={blocked} value={title} onChange={event => { setTitle(event.target.value); setConfirmed(false) }} /></Field>
        <Field label="Descripción" htmlFor="assignment-description"><textarea id="assignment-description" className={inputCls} maxLength={4000} disabled={blocked} value={description} onChange={event => { setDescription(event.target.value); setConfirmed(false) }} /></Field>
        <Field label="Fecha límite (hora de Madrid)" htmlFor="assignment-deadline"><input id="assignment-deadline" type="datetime-local" className={inputCls} required disabled={blocked} value={deadline} onChange={event => { setDeadline(event.target.value); setConfirmed(false) }} /></Field>
        <Field label="Enlace opcional HTTPS (sin credenciales)" htmlFor="assignment-link"><input id="assignment-link" type="url" className={inputCls} disabled={blocked} value={link} onChange={event => { setLink(event.target.value); setConfirmed(false) }} /></Field>
        <p className="text-sm">Se publicará para el alumnado de esta cohorte. El enlace se incorpora a la descripción. No se envían correos.</p>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={blocked} onChange={event => setConfirmed(event.target.checked)} />He revisado la cohorte, el contenido y el plazo.</label>
        <Button type="submit" disabled={blocked || !confirmed}>{busy ? 'Publicando…' : 'Publicar actividad'}</Button>
      </form>
      {uncertain && <div className="mt-4 grid gap-3">
        <Notice tone="warning">La solicitud puede haberse guardado. No se reenviará automáticamente. Consulta la lista y, si no puedes identificar el resultado, pide ayuda al equipo.</Notice>
        <Button variant="ghost" onClick={() => setAttempt(value => value + 1)}>Comprobar actividades publicadas</Button>
        {activityList}
        <Button variant="ghost" onClick={() => {
          if (window.confirm('¿Has revisado el resultado? Se descartará este borrador sin volver a publicarlo.')) clearDraft()
        }}>Terminar la comprobación y descartar el borrador</Button>
      </div>}
    </Modal>}
  </Card>
}
