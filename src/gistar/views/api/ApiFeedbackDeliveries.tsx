import { useCallback, useEffect, useState } from 'react'
import { api, errorMessage, type Schemas } from '../../../shared/api/client'
import { useGistar } from '../../store'
import { Button, Card, Field, Notice, PageTitle, inputCls } from '../../ui'
import { useAcademicCohorts } from './ApiCohorts'
import { ApiLearnerDeliveries } from './ApiLearnerDeliveries'
import { describesResults } from './FeedbackCheckResults'
import { FeedbackReviewModal } from './FeedbackReviewModal'
import { TeacherAssignments } from './TeacherAssignments'

const PAGE_SIZE = 25

function feedbackLabel(item: Schemas['FeedbackQueueItem']) {
  if (!item.latest_status) return 'Sin borrador'
  if (item.latest_revision !== item.revision) return 'Feedback de una revisión anterior'
  if (item.latest_results_current === false) return 'Feedback con resultados anteriores'
  return item.latest_status === 'approved' ? 'Feedback publicado' : 'Borrador pendiente'
}

type FeedbackQueueData = Omit<Schemas['FeedbackQueue'], 'items'> & {
  items: (Schemas['FeedbackQueueItem'] & { reviewed: boolean })[]
}

function FeedbackQueue({ cohortId, onBlockedChange }: { cohortId: string; onBlockedChange: (blocked: boolean) => void }) {
  const [data, setData] = useState<FeedbackQueueData>()
  const [offset, setOffset] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<Schemas['FeedbackQueueItem'] | null>(null)

  const updateFeedbackState = useCallback((versions: Schemas['FeedbackDraftList']) => {
    const latest = versions.items.at(-1)
    setData(current => current && {
      ...current,
      items: current.items.map(item => item.submission_id === versions.submission_id ? {
        ...item,
        revision: versions.current_revision,
        reviewed: !versions.results_editable,
        latest_status: latest?.status ?? null,
        latest_revision: latest?.submission_revision ?? null,
        has_check_results: versions.current_check_results != null,
        latest_results_current: latest ? describesResults(latest.check_results, versions.current_check_results) : null,
      } : item),
    })
  }, [])

  useEffect(() => {
    setData(undefined)
    setError('')
    const controller = new AbortController()
    void api.GET('/api/v1/cohorts/{cohort_id}/feedback-queue', {
      params: { path: { cohort_id: cohortId }, query: { offset, limit: PAGE_SIZE } }, signal: controller.signal,
    }).then(result => {
      if (controller.signal.aborted) return
      if (result.data) setData({
        ...result.data,
        items: result.data.items.map(item => ({ ...item, reviewed: item.reviewed_at != null })),
      })
      else setError(errorMessage(result.error, 'No se pudieron consultar las entregas.'))
    }).catch(() => {
      if (!controller.signal.aborted) setError('No se pudo conectar con el servidor.')
    })
    return () => controller.abort()
  }, [cohortId, offset, attempt])

  return (
    <Card title="Entregas para revisar" action={<Button variant="ghost" onClick={() => setAttempt(value => value + 1)}>Actualizar entregas</Button>}>
      {error && <Notice tone="warning" live="assertive">{error}</Notice>}
      {!data && !error && <p role="status">Cargando entregas…</p>}
      {data && <>
        {!data.items.length && <p>No hay entregas en esta página.</p>}
        <ul data-feedback-queue className="grid gap-2">
          {data.items.map(item => <li key={item.submission_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
            <div>
              <p className="font-medium">{item.assignment_title} · {item.learner_name}</p>
              <p className="text-sm text-muted">Revisión {item.revision}{!item.has_check_results && ' · Sin resultados de tests'} · {feedbackLabel(item)}{item.reviewed && ' · Entrega revisada'}</p>
            </div>
            <Button variant="ghost" onClick={() => setSelected(item)}>Revisar feedback</Button>
          </li>)}
        </ul>
        {(offset > 0 || offset + PAGE_SIZE < data.total) && <nav aria-label="Páginas de entregas" className="mt-3 flex gap-2">
          <Button variant="ghost" disabled={offset === 0} onClick={() => setOffset(offset - PAGE_SIZE)}>Anterior</Button>
          <Button variant="ghost" disabled={offset + PAGE_SIZE >= data.total} onClick={() => setOffset(offset + PAGE_SIZE)}>Siguiente</Button>
        </nav>}
      </>}
      {selected && <FeedbackReviewModal item={selected} onVersionsRead={updateFeedbackState} onClose={() => setSelected(null)} onBlockedChange={onBlockedChange} />}
    </Card>
  )
}

function TeacherDeliveryFeedback() {
  const { cohorts, loading, error, retry } = useAcademicCohorts()
  const [selected, setSelected] = useState('')
  const [blocked, setBlocked] = useState(false)
  const [assignmentBlocked, setAssignmentBlocked] = useState(false)
  const cohort = cohorts.find(item => item.id === selected) ?? cohorts[0]
  return (
    <div className="grid gap-4">
      <PageTitle title="Entregas y feedback" sub="Genera, revisa y publica feedback de las entregas de tu cohorte." />
      {loading && <p role="status">Cargando cohortes…</p>}
      {error && <><Notice tone="warning" live="assertive">{error}</Notice><Button onClick={retry}>Volver a cargar</Button></>}
      {!loading && !error && !cohort && <p>No hay cohortes disponibles en tu ámbito.</p>}
      {cohort && <>
        <Card>
          <Field label="Cohorte" htmlFor="feedback-cohort">
            <select id="feedback-cohort" className={inputCls} value={cohort.id} disabled={blocked || assignmentBlocked} onChange={event => setSelected(event.target.value)}>
              {cohorts.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
            </select>
          </Field>
        </Card>
        <TeacherAssignments key={`assignments:${cohort.id}`} cohortId={cohort.id} onBlockedChange={setAssignmentBlocked} />
        <FeedbackQueue key={cohort.id} cohortId={cohort.id} onBlockedChange={setBlocked} />
      </>}
    </div>
  )
}

export function ApiFeedbackDeliveries() {
  const { role } = useGistar()
  return role === 'docente' ? <TeacherDeliveryFeedback /> : <ApiLearnerDeliveries />
}
