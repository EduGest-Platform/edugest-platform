import { useEffect, useState } from 'react'
import { api, errorMessage, type Schemas } from '../../../shared/api/client'
import { Button, Card, Field, Notice, inputCls } from '../../ui'
import { AdmissionDeparture } from './AdmissionDeparture'

export function TeacherDepartures({ cohortId, onBlockedChange }: {
  cohortId: string; onBlockedChange: (blocked: boolean) => void
}) {
  const [roster, setRoster] = useState<Schemas['CompetencyLearner'][] | null>(null)
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => { onBlockedChange(blocked); return () => onBlockedChange(false) }, [blocked, onBlockedChange])
  useEffect(() => {
    const controller = new AbortController()
    setRoster(null); setError('')
    void api.GET('/api/v1/cohorts/{cohort_id}/competency-roster', {
      params: { path: { cohort_id: cohortId } }, signal: controller.signal,
    }).then(result => {
      if (controller.signal.aborted) return
      if (result.data) setRoster(result.data.items)
      else setError(errorMessage(result.error, 'No se pudo consultar el alumnado autorizado.'))
    }).catch(() => { if (!controller.signal.aborted) setError('No se pudo conectar con el servidor.') })
    return () => controller.abort()
  }, [cohortId, attempt])
  const person = roster?.find(item => item.enrollment_id === selected)
  return <Card title="Renuncias y bajas voluntarias">
    <p className="text-sm text-muted">Solo para una salida comunicada por la persona. No se realiza una exclusión académica ni una promoción automática.</p>
    {notice && <Notice live="polite">{notice}</Notice>}
    {error && <Notice tone="warning" live="assertive">{error}</Notice>}
    {!roster && !error && <p role="status">Cargando matrículas…</p>}
    {roster && !roster.length && <p>No hay alumnado disponible en esta cohorte.</p>}
    <Button variant="ghost" disabled={blocked} onClick={() => setAttempt(value => value + 1)}>Actualizar matrículas</Button>
    {!!roster?.length && <Field label="Persona y matrícula" htmlFor="departure-enrollment">
      <select id="departure-enrollment" className={inputCls} value={selected} disabled={blocked} onChange={event => setSelected(event.target.value)}>
        <option value="">Selecciona la persona</option>
        {roster.map(item => <option key={item.enrollment_id} value={item.enrollment_id}>{item.display_name} · {item.enrollment_id.slice(0, 8)}</option>)}
      </select>
    </Field>}
    {person && <AdmissionDeparture key={person.enrollment_id} target={{ enrollmentId: person.enrollment_id }}
      label={`${person.display_name} · ${cohortId}`} onBlockedChange={setBlocked} onRecorded={() => {
        setNotice('Salida confirmada. La plaza y el historial se gestionan en el servidor; nadie de la lista de espera se promueve automáticamente.')
      }} />}
  </Card>
}
