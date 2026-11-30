import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, type Schemas } from '../../../shared/api/client'
import { useApiSession } from '../../../shared/api/session'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { Button, Field, Notice, inputCls } from '../../ui'

type Definition = Schemas['CallRequirementOut']
type Review = Schemas['RequirementReviewOut']
type Result = Schemas['RequirementReviewWrite']['result']

export const RESULT_LABELS: Record<Review['result'], string> = {
  pending: 'Sin revisar',
  met: 'Cumple',
  not_met: 'No cumple',
  exception_under_review: 'Excepción en revisión',
  exception_approved: 'Excepción aprobada',
}
const RESULTS: Result[] = ['met', 'not_met', 'exception_under_review', 'exception_approved']

/** Profiles that review requirements from a dossier. The server checks the permission and the allowed changes. */
const REVIEWER_ROLES = new Set(['admin', 'captacion', 'seleccion'])

export function reviewOf(definition: Definition, reviews: readonly Review[]): Review | undefined {
  return reviews.find((review) => review.requirement_ref === definition.ref && review.requirement_definition_id === definition.id)
}

type Props = {
  applicationId: string
  definitions: readonly Definition[]
  reviews: readonly Review[]
  onSaved: () => void
  onDirty: (dirty: boolean) => void
}

/** One requirement at a time: what it says, what was decided, and a short form to review it. */
export function RequirementReviewList({ applicationId, definitions, reviews, onSaved, onDirty }: Props) {
  const { me } = useApiSession()
  const canReview = !!me?.roles.some((role) => REVIEWER_ROLES.has(role.role))
  const [editing, setEditing] = useState<string | null>(null)
  // If the list leaves the screen, its draft is gone: the dossier must stop saying there are unsaved changes.
  useEffect(() => () => onDirty(false), [onDirty])

  function select(ref: string | null) {
    setEditing(ref)
    onDirty(false)
  }

  return (
    <ul className="grid gap-2">
      {definitions.map((definition) => {
        const review = reviewOf(definition, reviews)
        return (
          <li key={definition.id} className="grid gap-2 rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium">{definition.label}</p>
                <p className="text-xs text-muted">
                  {definition.kind === 'required' ? 'Obligatorio' : 'Recomendado'} · versión {definition.version}
                </p>
              </div>
              <span className="rounded-md border border-line px-2 py-0.5 text-xs font-bold">
                {RESULT_LABELS[review?.result ?? 'pending']}
              </span>
            </div>
            {review?.reason && <p className="text-xs text-muted">{review.reviewer ?? 'Sin autor'}: {review.reason}</p>}
            {canReview && editing !== definition.ref && (
              <Button size="sm" variant="ghost" className="justify-self-start" disabled={editing !== null}
                onClick={() => select(definition.ref)}>
                {review ? 'Cambiar revisión' : 'Revisar'}
              </Button>
            )}
            {editing === definition.ref && (
              <RequirementForm applicationId={applicationId} definition={definition} review={review} onDirty={onDirty}
                onCancel={() => select(null)} onSaved={() => { select(null); onSaved() }} />
            )}
          </li>
        )
      })}
    </ul>
  )
}

function RequirementForm({ applicationId, definition, review, onSaved, onCancel, onDirty }: {
  applicationId: string
  definition: Definition
  review: Review | undefined
  onSaved: () => void
  onCancel: () => void
  onDirty: (dirty: boolean) => void
}) {
  const [result, setResult] = useState<Result | ''>('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const sending = useRef(false)
  const id = `requirement-${definition.ref}`

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (sending.current || !result || !reason.trim()) return
    sending.current = true
    setBusy(true)
    setProblem('')
    try {
      const answer = await api.PUT('/api/v1/applications/{application_id}/requirement-reviews/{requirement_ref}', {
        params: { path: { application_id: applicationId, requirement_ref: definition.ref } },
        body: { result, reason: reason.trim(), expected_version: review?.version ?? null },
      })
      if (answer.data) onSaved()
      else setProblem(problemText(describeApiError(answer.response.status, answer.error)))
    } catch {
      setProblem('No se pudo confirmar la revisión. Actualiza los requisitos antes de repetirla.')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  return (
    <form className="grid gap-2 rounded-lg bg-mist/60 p-3" onSubmit={submit}>
      {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
      <Field label="Resultado" htmlFor={`${id}-result`}>
        <select id={`${id}-result`} className={inputCls} value={result} disabled={busy} required
          onChange={(event) => { setResult(event.target.value as Result | ''); onDirty(true) }}>
          <option value="">Elige un resultado</option>
          {RESULTS.map((value) => <option key={value} value={value}>{RESULT_LABELS[value]}</option>)}
        </select>
      </Field>
      <Field label="Motivo, sin datos de salud ni de situación personal" htmlFor={`${id}-reason`}>
        <textarea id={`${id}-reason`} className={inputCls} maxLength={500} required value={reason} disabled={busy}
          onChange={(event) => { setReason(event.target.value); onDirty(true) }} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={busy || !result || !reason.trim()}>
          {busy ? 'Guardando…' : 'Guardar revisión'}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>Cancelar</Button>
      </div>
    </form>
  )
}
