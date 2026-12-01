import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { useLeaveGuard } from '../../useLeaveGuard'
import { Modal } from '../../components/Modal'
import { Button, Field, Notice, inputCls } from '../../ui'
import { FeedbackCheckResults, describesResults, emptyResultsDraft, hasTypedResults } from './FeedbackCheckResults'

type QueueItem = Schemas['FeedbackQueueItem']
type Draft = Schemas['FeedbackDraftOut']
type ResponseData = { data?: unknown; error?: unknown; response: Response }

function FeedbackVersionEvidence({ draft }: { draft: Draft }) {
  const { passed, total } = draft.check_results
  return (
    <details className="mt-3 rounded-lg border border-line p-3 text-sm">
      <summary className="cursor-pointer font-medium">Evidencia de la versión {draft.version}</summary>
      <p className="mt-2">Revisión de la entrega: {draft.submission_revision}.</p>
      {typeof passed === 'number' && typeof total === 'number' ? (
        <p>Pruebas superadas: {passed} de {total}.</p>
      ) : <p>No hay un recuento de pruebas en esta versión.</p>}
      {draft.rubric.length > 0 ? (
        <>
          <p className="mt-2 font-medium">Criterios de la rúbrica</p>
          <ul className="list-disc pl-5">{draft.rubric.map((criterion, index) =>
            <li key={index} className="wrap-anywhere">{criterion}</li>)}</ul>
        </>
      ) : <p>Esta versión no contiene criterios de rúbrica.</p>}
    </details>
  )
}

export function FeedbackReviewModal({ item, onClose, onBlockedChange, onVersionsRead }: {
  item: QueueItem; onClose: () => void; onBlockedChange: (blocked: boolean) => void
  onVersionsRead: (versions: Schemas['FeedbackDraftList']) => void
}) {
  const [versions, setVersions] = useState<Schemas['FeedbackDraftList']>()
  const [attempt, setAttempt] = useState(0)
  const [edit, setEdit] = useState<{ id: string; version: number; body: string } | null>(null)
  const [confirmedVersion, setConfirmedVersion] = useState<string | null>(null)
  const [resultsDraft, setResultsDraft] = useState(emptyResultsDraft)
  // The delivery revision the teacher was looking at when they typed the numbers.
  const [resultsRevision, setResultsRevision] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const pending = useRef<AbortController | null>(null)
  const editInput = useRef<HTMLTextAreaElement>(null)
  const reviewContent = useRef<HTMLDivElement>(null)
  const restoreEditFocus = useRef(false)
  const editing = edit !== null

  useEffect(() => {
    if (editing) {
      editInput.current?.focus()
    } else if (restoreEditFocus.current) {
      restoreEditFocus.current = false
      const target = reviewContent.current?.querySelector<HTMLButtonElement>(
        '[data-feedback-edit]:not([disabled])',
      ) ?? reviewContent.current?.querySelector<HTMLButtonElement>('[data-feedback-refresh]')
      target?.focus()
    }
  }, [editing])

  const blocked = busy || uncertain
  useLeaveGuard(blocked)
  useEffect(() => { onBlockedChange(blocked) }, [blocked, onBlockedChange])
  useEffect(() => () => {
    pending.current?.abort()
    onBlockedChange(false)
  }, [onBlockedChange])
  useEffect(() => {
    const controller = new AbortController()
    void api.GET('/api/v1/submissions/{submission_id}/feedback-drafts', {
      params: { path: { submission_id: item.submission_id } }, signal: controller.signal,
    }).then(result => {
      if (controller.signal.aborted) return
      if (result.data) {
        setVersions(result.data)
        onVersionsRead(result.data)
        setUncertain(false)
      }
      else setError(problemText(describeApiError(result.response.status, result.error)))
    }).catch(() => {
      if (!controller.signal.aborted) setError('No se pudieron cargar las versiones del feedback.')
    })
    return () => controller.abort()
  }, [item.submission_id, attempt, onVersionsRead])

  function reload() {
    setVersions(undefined)
    setError('')
    setConfirmedVersion(null)
    setAttempt(value => value + 1)
  }

  async function write(send: (signal: AbortSignal) => Promise<ResponseData>, message: string, onSaved?: () => void) {
    if (pending.current || uncertain || !versions) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const result = await send(controller.signal)
      if (controller.signal.aborted) return
      if (result.data) {
        setEdit(null)
        onSaved?.()
        setNotice(message)
        reload()
      } else {
        if (result.response.status === 409) {
          reload()
        } else if (result.response.status >= 500 || result.response.status === 408) {
          setUncertain(true)
          setConfirmedVersion(null)
        }
        setError(problemText(describeApiError(result.response.status, result.error)))
      }
    } catch {
      if (!controller.signal.aborted) {
        setUncertain(true)
        setConfirmedVersion(null)
        setError('No se pudo confirmar el cambio. Actualiza las versiones antes de reintentar.')
      }
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  const latest = versions?.items.at(-1)
  const sameDelivery = latest?.submission_revision === versions?.current_revision
  const sameResults = !latest || describesResults(latest.check_results, versions?.current_check_results)
  const current = sameDelivery && sameResults
  const typedResults = hasTypedResults(resultsDraft)
  // Publishing waits while a correction is typed but not saved: it would publish the results about to be replaced.
  const publishable = latest?.status === 'draft' && current && !edit && !typedResults
  const outdatedResults = typedResults && resultsRevision !== versions?.current_revision

  function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!edit || latest?.id !== edit.id || !current || !edit.body.trim()) return
    void write(signal => api.PUT('/api/v1/feedback-drafts/{draft_id}', {
      params: { path: { draft_id: edit.id } }, body: { body: edit.body, expected_version: edit.version }, signal,
    }), 'Se guardó una nueva versión del borrador.')
  }

  return (
    <Modal open onClose={() => { if (!pending.current && !uncertain) onClose() }}
      closeBlocked={blocked} dirty={Boolean(edit || confirmedVersion || typedResults)}
      title="Revisar feedback"
      subtitle={`${item.assignment_title} · ${item.learner_name}`} placement="end">
      <div ref={reviewContent} className="grid gap-4">
        {busy && <p role="status">Guardando el cambio…</p>}
        {notice && <Notice live="polite">{notice}</Notice>}
        {error && <Notice tone="warning" live="assertive">{error}</Notice>}
        {uncertain && <>
          <Notice tone="warning">
            Actualiza las versiones para comprobar si se guardó el cambio. Si sales, comprueba el historial al volver.
          </Notice>
          <Button variant="ghost" className="justify-self-start" disabled={busy} onClick={() => {
            if (pending.current) return
            if (edit && !window.confirm('El cambio puede haberse guardado. ¿Quieres salir y perder el texto pendiente?')) return
            onClose()
          }}>Salir sin confirmar el resultado</Button>
        </>}
        <Button data-feedback-refresh variant="ghost" className="justify-self-start" onClick={reload} disabled={busy}>Actualizar versiones</Button>
        {!versions && !error && <p role="status">Cargando versiones…</p>}
        {versions && <>
          <p className="text-sm text-muted">Revisión actual de la entrega: {versions.current_revision}.</p>
          {versions.results_editable ? <div className="grid gap-2 rounded-xl border border-line p-3">
            <p className="text-sm">Cerrar la revisión impide nuevas reentregas y cambios de resultados. Publicar feedback es una operación distinta.</p>
            <Button variant="ghost" disabled={blocked || !!edit || typedResults} onClick={() => {
              if (!window.confirm(`¿Marcar como revisada la versión ${versions.current_revision} de ${item.learner_name}? No se admitirán reentregas.`)) return
              void write(signal => api.POST('/api/v1/submissions/{submission_id}/review', {
                params: { path: { submission_id: item.submission_id } },
                body: { expected_revision: versions.current_revision }, signal,
              }), 'Entrega marcada como revisada. El alumnado verá el estado actualizado.')
            }}>Marcar entrega como revisada</Button>
          </div> : <Notice>Entrega revisada: las reentregas y los cambios de resultados están cerrados.</Notice>}
          <FeedbackCheckResults current={versions.current_check_results} draft={resultsDraft}
            disabled={busy || uncertain || Boolean(edit)} editable={versions.results_editable} outdated={outdatedResults}
            onDiscard={() => setResultsDraft(emptyResultsDraft)}
            onChange={draft => {
              if (!typedResults) setResultsRevision(versions.current_revision)
              setConfirmedVersion(null)
              setResultsDraft(draft)
            }}
            onSave={results => void write(signal => api.PUT('/api/v1/submissions/{submission_id}/check-results', {
              params: { path: { submission_id: item.submission_id } },
              body: { ...results, expected_revision: versions.current_revision }, signal,
            }), 'Resultados guardados.', () => setResultsDraft(emptyResultsDraft))} />
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || uncertain || Boolean(edit)} onClick={() => void write(signal =>
              api.POST('/api/v1/submissions/{submission_id}/feedback-drafts', {
                params: { path: { submission_id: item.submission_id } }, signal,
              }), 'Borrador generado.')}>Generar borrador</Button>
            {latest?.status === 'draft' && current && !edit && (
              <Button data-feedback-edit variant="ghost" disabled={blocked} onClick={() => {
                setConfirmedVersion(null)
                setEdit({ id: latest.id, version: latest.version, body: latest.body })
              }}>Editar borrador</Button>
            )}
          </div>
          {latest && <>
            <article className="rounded-xl border border-line p-3">
              <h3 className="font-semibold">Versión {latest.version} · {latest.status === 'approved' ? 'Publicada' : 'Borrador'}</h3>
              <p className="text-sm text-muted">{latest.label}</p>
              {!sameDelivery && <p className="text-sm">Corresponde a la revisión {latest.submission_revision}. Genera un borrador de la revisión actual para publicar.</p>}
              {sameDelivery && !sameResults && <p className="text-sm">
                {latest.status === 'approved'
                  ? 'Los resultados cambiaron después de publicar esta versión.'
                  : 'Los resultados han cambiado desde este borrador. Genera uno nuevo para publicar.'}
              </p>}
              <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-sm">{latest.body}</p>
              <FeedbackVersionEvidence draft={latest} />
            </article>
            {latest.status === 'draft' && current && !edit && typedResults &&
              <p role="status" className="text-sm">Guarda o descarta los resultados escritos antes de publicar.</p>}
            {publishable && <div className="grid gap-2 rounded-xl bg-mist p-3">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" disabled={busy || uncertain} checked={confirmedVersion === latest.id}
                  onChange={event => setConfirmedVersion(event.target.checked ? latest.id : null)} />
                He revisado la versión {latest.version} y autorizo que el alumno vea este feedback.
              </label>
              <Button className="justify-self-start" disabled={busy || uncertain || confirmedVersion !== latest.id} onClick={() =>
                void write(signal => api.POST('/api/v1/feedback-drafts/{draft_id}/approve', {
                  params: { path: { draft_id: latest.id } },
                  body: { expected_revision: versions.current_revision }, signal,
                }), 'Feedback publicado para el alumno.')}>Aprobar y publicar</Button>
            </div>}
            {versions.items.length > 1 && <details className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer font-medium">Versiones anteriores</summary>
              <ol className="mt-2 grid gap-2">
                {versions.items.slice(0, -1).reverse().map(draft => <li key={draft.id} className="border-b border-line py-2 text-sm">
                  <p className="font-medium">Versión {draft.version} · Entrega {draft.submission_revision} · {draft.status === 'approved' ? 'Publicada' : 'Borrador'}</p>
                  <p className="whitespace-pre-wrap wrap-anywhere">{draft.body}</p>
                  <FeedbackVersionEvidence draft={draft} />
                </li>)}
              </ol>
            </details>}
          </>}
          {!latest && <p className="text-sm text-muted">Todavía no hay borradores para esta entrega.</p>}
        </>}
        {edit && <form className="grid gap-2" onSubmit={saveEdit}>
          <Field label="Texto revisado" htmlFor="feedback-edit-body">
            <textarea ref={editInput} id="feedback-edit-body" className={inputCls} value={edit.body} required maxLength={4000} rows={7}
              readOnly={busy} onChange={event => setEdit({ ...edit, body: event.target.value })} />
          </Field>
          {versions && (edit.id !== latest?.id || !current) && <Notice tone="warning">
            La versión disponible cambió. Puedes copiar tu texto; vuelve a abrir el borrador actual antes de editarlo.
          </Notice>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || uncertain || edit.id !== latest?.id || !current || !edit.body.trim()}>Guardar versión</Button>
            <Button variant="ghost" disabled={busy} onClick={() => {
              restoreEditFocus.current = true
              setEdit(null)
            }}>Descartar edición</Button>
          </div>
        </form>}
      </div>
    </Modal>
  )
}
