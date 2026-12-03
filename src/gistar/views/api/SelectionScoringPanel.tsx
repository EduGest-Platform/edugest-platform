import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import {
  DISAGREEMENT_GAP, disagreements, draftFrom, formatAverage, hasUnsavedScores, levelLabel, missing, toWrite, type ApplicationScores, type Draft,
} from '../../selectionScoring'
import { Button, Notice, inputCls } from '../../ui'

/** What the vote needs to know: whether this call asks for scores and whether the evaluator gave them all. */
export type ScoringState = { required: boolean; complete: boolean }

/**
 * Scoring before the vote (KAN-48): each evaluator rates every criterion of the call from 1 to 5, on their own.
 * The team's scores and averages appear only after giving yours, so nobody anchors on someone else's numbers.
 */
export function SelectionScoringPanel({ applicationId, onState, onDirty }: {
  applicationId: string
  onState: (state: ScoringState) => void
  /** Told whenever the evaluator has scores or comments not saved yet, so closing can warn before losing them. */
  onDirty?: (dirty: boolean) => void
}) {
  const [scores, setScores] = useState<ApplicationScores>()
  const [draft, setDraft] = useState<Draft>({})
  const [problem, setProblem] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  function show(data: ApplicationScores) {
    setScores(data)
    setDraft(draftFrom(data))
    onState({ required: data.criteria.length > 0, complete: data.complete })
  }

  // A failed save keeps the draft (and the warning); a successful one replaces it with what the server saved.
  const unsaved = !!scores && hasUnsavedScores(scores, draft)
  useEffect(() => { onDirty?.(unsaved) }, [unsaved, onDirty])
  useEffect(() => () => onDirty?.(false), [onDirty])

  useEffect(() => {
    const controller = new AbortController()
    api.GET('/api/v1/applications/{application_id}/selection-scores', {
      params: { path: { application_id: applicationId } }, signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return
      if (result.data) show(result.data)
      else setProblem(problemText(describeApiError(result.response.status, result.error)))
    }).catch(() => { if (!controller.signal.aborted) setProblem('No se pudieron cargar las puntuaciones.') })
    return () => controller.abort()
    // show() only sets state; reloading on its identity would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId])

  if (problem && !scores) return <Notice tone="warning" live="polite">{problem}</Notice>
  if (!scores) return <p role="status" className="text-sm">Cargando criterios de evaluación…</p>
  if (scores.criteria.length === 0) return null

  const pending = missing(scores.criteria, draft)
  const set = (id: string, change: Partial<Draft[string]>) => {
    setNotice('')
    setDraft((current) => ({ ...current, [id]: { ...current[id], ...change } }))
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!scores || busy) return
    const body = toWrite(scores.criteria, draft)
    if (!body.scores.length) return setProblem('Puntúa al menos un criterio.')
    setBusy(true)
    setProblem('')
    try {
      const result = await api.PUT('/api/v1/applications/{application_id}/selection-scores', {
        params: { path: { application_id: applicationId } }, body,
      })
      if (!result.data) return setProblem(problemText(describeApiError(result.response.status, result.error)))
      show(result.data)
      setNotice(result.data.complete ? 'Puntuaciones guardadas. Ya puedes votar.' : 'Puntuaciones guardadas. Faltan criterios por puntuar.')
    } catch {
      setProblem('No se pudieron guardar las puntuaciones. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="grid gap-3 rounded-xl border border-line p-3" aria-labelledby="scoring-title">
      <div>
        <h5 id="scoring-title" className="font-semibold">Evaluación por criterios</h5>
        <p className="text-xs text-muted">
          Puntúa de 1 a 5 antes de votar. Las puntuaciones ordenan la decisión; decide el voto.
        </p>
      </div>
      {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
      {notice && <Notice live="polite">{notice}</Notice>}
      {scores.can_score ? (
        <form className="grid gap-3" onSubmit={save}>
          {scores.criteria.map((criterion) => (
            <fieldset key={criterion.id} className="grid gap-1.5 rounded-lg bg-mist/60 p-3" disabled={busy}>
              <legend className="font-medium">{criterion.name}</legend>
              {criterion.description && <p className="text-xs text-muted">{criterion.description}</p>}
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Puntuación de ${criterion.name}`}>
                {scores.scale.map((level) => {
                  const chosen = draft[criterion.id]?.value === level.value
                  return (
                    <label key={level.value}
                      className={`flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs ${chosen ? 'border-action-primary bg-white font-semibold' : 'border-line'}`}>
                      <input type="radio" name={`score-${criterion.id}`} value={level.value} checked={chosen}
                        onChange={() => set(criterion.id, { value: level.value })} />
                      <span><b>{level.value}</b> · {level.label}</span>
                    </label>
                  )
                })}
              </div>
              <label className="grid gap-1 text-xs">
                Comentario (opcional, sin datos de salud ni de situación personal)
                <input className={inputCls} maxLength={500} value={draft[criterion.id]?.comment ?? ''}
                  onChange={(event) => set(criterion.id, { comment: event.target.value })} />
              </label>
            </fieldset>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="sm" disabled={busy}>{busy ? 'Guardando…' : 'Guardar puntuaciones'}</Button>
            {pending.length > 0 && <span className="text-xs">Faltan {pending.length} de {scores.criteria.length} criterios.</span>}
          </div>
        </form>
      ) : (
        <p className="text-sm">Tu perfil puede consultar las puntuaciones, pero no puntuar esta candidatura.</p>
      )}
      {scores.revealed ? <TeamScores scores={scores} /> : (
        <p className="text-xs text-muted">Las puntuaciones del equipo aparecen cuando hayas puntuado todos los criterios.</p>
      )}
    </section>
  )
}

function TeamScores({ scores }: { scores: ApplicationScores }) {
  const apart = disagreements(scores)
  return (
    <div className="grid gap-2">
      <h6 className="font-semibold">Puntuaciones del equipo</h6>
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-muted">
          <tr><th className="py-1 font-medium">Criterio</th><th className="font-medium">Tu nota</th><th className="font-medium">Media</th><th className="font-medium">Rango</th></tr>
        </thead>
        <tbody>
          {scores.criteria.map((criterion) => {
            const summary = scores.summary.find((item) => item.criterion_id === criterion.id)
            const mine = scores.mine.find((item) => item.criterion_id === criterion.id)
            return (
              <tr key={criterion.id} className="border-t border-line">
                <td className="py-1.5">{criterion.name}</td>
                <td>{mine ? `${mine.value} · ${levelLabel(scores.scale, mine.value)}` : '—'}</td>
                <td>{formatAverage(summary?.average)}{summary ? ` (${summary.count})` : ''}</td>
                <td>{summary?.lowest ?? '—'}–{summary?.highest ?? '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="text-sm"><b>Media general: {formatAverage(scores.overall)}</b> · orienta el voto, no decide.</p>
      {apart.length > 0 && (
        <Notice>Hay diferencias de {DISAGREEMENT_GAP} puntos o más en: {apart.map((c) => c.name).join(', ')}. Comentadlo antes de votar.</Notice>
      )}
      {scores.others.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm">Ver las puntuaciones y comentarios de cada persona</summary>
          <ul className="mt-2 grid gap-2 text-sm">
            {scores.others.map((person) => (
              <li key={person.evaluator} className="rounded-lg bg-mist/60 p-2">
                <b>{person.evaluator}</b>
                <ul className="mt-1 grid gap-0.5">
                  {scores.criteria.map((criterion) => {
                    const score = person.scores.find((item) => item.criterion_id === criterion.id)
                    return (
                      <li key={criterion.id}>
                        {criterion.name}: {score ? `${score.value} · ${levelLabel(scores.scale, score.value)}` : 'sin puntuar'}
                        {score?.comment && <span className="text-muted"> — {score.comment}</span>}
                      </li>
                    )
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
