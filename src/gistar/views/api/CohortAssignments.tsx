import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import {
  DEFAULT_TIMEZONE, DESCRIPTION_MAX, TITLE_MAX, assignmentBody, emptyAssignmentForm, formatDue, timeZoneLabel, validateAssignment,
  type AssignmentFormState,
} from '../../assignmentForm'
import { Button, Card, Field, Notice, inputCls } from '../../ui'

type Assignment = Schemas['AssignmentOut']

/** KAN-284 #2: the cohort's activities, and a form for the teaching team to add one with a deadline. */
export function CohortAssignments({ cohortId }: { cohortId: string }) {
  const [list, setList] = useState<Schemas['AssignmentList']>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    api.GET('/api/v1/cohorts/{cohort_id}/assignments', { params: { path: { cohort_id: cohortId } }, signal: controller.signal })
      .then(({ data, error: problem, response }) => {
        if (controller.signal.aborted) return
        if (data) setList(data)
        else setError(problemText(describeApiError(response.status, problem)))
      })
      .catch(() => { if (!controller.signal.aborted) setError('No se pudo conectar con el servidor.') })
    return () => controller.abort()
  }, [cohortId, attempt])

  const timeZone = list?.timezone ?? DEFAULT_TIMEZONE

  function added(assignment: Assignment) {
    setCreating(false)
    setCreated(assignment.status === 'published'
      ? `Actividad «${assignment.title}» creada. Las personas de la cohorte ya la ven en sus entregas.`
      : `Borrador «${assignment.title}» guardado. Las personas de la cohorte no lo ven hasta que se publique.`)
    setAttempt((value) => value + 1)
  }

  return (
    <Card title="Actividades de la cohorte" action={!creating && <Button variant="ghost" onClick={() => { setCreating(true); setCreated(null) }}>Nueva actividad</Button>}>
      {created && <Notice live="polite">{created}</Notice>}
      {creating && <AssignmentForm cohortId={cohortId} timeZone={timeZone} onCreated={added} onCancel={() => setCreating(false)} />}
      {error && (
        <div className="grid justify-items-start gap-2">
          <Notice tone="warning" live="assertive">{error}</Notice>
          <Button variant="ghost" onClick={() => setAttempt((value) => value + 1)}>Volver a cargar</Button>
        </div>
      )}
      {!list && !error && <p role="status">Cargando actividades…</p>}
      {list && !list.items.length && <p className="text-sm text-muted">Esta cohorte todavía no tiene actividades publicadas.</p>}
      {list && list.items.length > 0 && (
        <ul className="mt-2 grid gap-2">
          {list.items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
              <div>
                <p className="font-medium">{item.title}</p>
                <p className="text-sm text-muted">Fecha límite: {formatDue(item.due_at, list.timezone)}</p>
              </div>
              {item.status !== 'published' && <span className="text-sm font-semibold text-muted">Borrador</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function AssignmentForm({ cohortId, timeZone, onCreated, onCancel }: {
  cohortId: string
  timeZone: string
  onCreated: (assignment: Assignment) => void
  onCancel: () => void
}) {
  const [f, setF] = useState<AssignmentFormState>(emptyAssignmentForm)
  const [errors, setErrors] = useState<Record<string, string>>({})
  // After the first failed save, messages follow the corrections so fixed fields stop showing an error.
  const [tried, setTried] = useState(false)
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const set = <K extends keyof AssignmentFormState>(key: K, value: AssignmentFormState[K]) => setF((prev) => ({ ...prev, [key]: value }))

  useEffect(() => { document.getElementById('act-title')?.focus() }, [])
  useEffect(() => { if (tried) setErrors(validateAssignment(f, timeZone)) }, [tried, f, timeZone])

  async function submit(event: FormEvent) {
    event.preventDefault()
    const found = validateAssignment(f, timeZone)
    setTried(true)
    setErrors(found)
    setServerError('')
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(first)?.focus()
      return
    }
    if (sending.current) return
    sending.current = true
    setBusy(true)
    try {
      const { data, error, response } = await api.POST('/api/v1/cohorts/{cohort_id}/assignments', {
        params: { path: { cohort_id: cohortId } }, body: assignmentBody(f, timeZone),
      })
      if (data) onCreated(data)
      else setServerError(problemText(describeApiError(response.status, error)))
    } catch {
      setServerError('No se pudo conectar con el servidor. Inténtalo de nuevo.')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  const described = (id: string, hint = false) => ({
    'aria-invalid': errors[id] ? true : undefined,
    'aria-describedby': [hint && `${id}-hint`, errors[id] && `${id}-error`].filter(Boolean).join(' ') || undefined,
  })
  const errorLine = (id: string) => errors[id] && <p id={`${id}-error`} className="text-sm font-semibold text-warning-text">{errors[id]}</p>

  return (
    <form onSubmit={submit} noValidate className="mb-3 grid gap-3 rounded-xl border border-line p-3">
      <Field label="Título (obligatorio)" htmlFor="act-title">
        <input id="act-title" className={inputCls} maxLength={TITLE_MAX} value={f.title} onChange={(e) => set('title', e.target.value)} {...described('act-title')} />
        {errorLine('act-title')}
      </Field>
      <Field label="Descripción (opcional)" htmlFor="act-description">
        <textarea id="act-description" className={`${inputCls} min-h-20`} maxLength={DESCRIPTION_MAX} value={f.description}
          onChange={(e) => set('description', e.target.value)} {...described('act-description')} />
        {errorLine('act-description')}
      </Field>
      <Field label={`Fecha y hora límite, ${timeZoneLabel(timeZone)} (obligatorio)`} htmlFor="act-due">
        <input id="act-due" type="datetime-local" className={inputCls} value={f.due} onChange={(e) => set('due', e.target.value)} {...described('act-due')} />
        {errorLine('act-due')}
      </Field>
      <Field label="Criterios de la rúbrica (opcional)" htmlFor="act-rubric">
        <textarea id="act-rubric" className={`${inputCls} min-h-20`} value={f.rubric} onChange={(e) => set('rubric', e.target.value)} {...described('act-rubric', true)} />
        <p id="act-rubric-hint" className="text-xs text-muted">Uno por línea, como mucho 20.</p>
        {errorLine('act-rubric')}
      </Field>
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-teal" checked={f.publish} onChange={(e) => set('publish', e.target.checked)} />
        Publicar ahora para que la cohorte la vea. Si no la marcas, se guarda como borrador.
      </label>
      {serverError && <Notice tone="warning" live="assertive">{serverError}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Crear actividad'}</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Cancelar</Button>
      </div>
    </form>
  )
}
