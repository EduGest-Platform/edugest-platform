import { useCallback, useState, type FormEvent } from 'react'
import { api } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { LABEL_TEXT, movesFor, type Card, type Label, type Move } from '../../board'
import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { Modal } from '../../components/Modal'
import { Button, Field, Notice, inputCls } from '../../ui'
import { ObservationsPanel } from './ObservationsPanel'
import { SelectionScoringPanel } from './SelectionScoringPanel'
import { usePolling } from './usePolling'
import { localizedRecord } from '../../i18n'

const HEARTBEAT_MS = 5000
/** The card does not vote, so it has nothing to unlock with the scoring state. */
const noScoringGate = () => {}
/** Stages where the team scores the criteria (1 to 5) before voting; the server decides who may score. */
const SCORING_STAGES = ['convocada', 'evaluacion_en_curso', 'pendiente_decision_humana', 'lista_espera']
type MarkKind = 'tal_vez' | 'recomendacion'
type Answer = { response: Response; error?: unknown }

const MARK_QUESTION: Record<MarkKind, string> = localizedRecord({
  tal_vez: ['¿Qué queda pendiente?', 'What is still pending?'],
  recomendacion: ['¿Qué recurso se recomienda?', 'Which resource is recommended?'],
})

/** One card opened from the board: moves, labels, observations and votes. It tells the others that it is open. */
export function BoardCardPanel({ card, proposed, onClose, onChanged, onOpenDossier }: {
  card: Card
  /** The move a drag asked for: the panel opens on it and waits for the person to confirm. */
  proposed?: Move
  onClose: () => void
  /** Reads the board again. The panel waits for it, so the next change starts from what the server has. */
  onChanged: () => Promise<void>
  onOpenDossier: (applicationId: string) => void
}) {
  const t = useTranslation()
  const language = useLanguage()
  const [problem, setProblem] = useState('')
  const [marking, setMarking] = useState<MarkKind | null>(proposed?.kind === 'mark' ? proposed.mark : null)
  const [unmarking, setUnmarking] = useState(proposed?.kind === 'unmark' ? proposed : undefined)
  const [detail, setDetail] = useState('')
  const [observationDirty, setObservationDirty] = useState(false)
  const [scoringDirty, setScoringDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const path = { application_id: card.application_id }

  const beat = useCallback(async (signal: AbortSignal) => {
    try {
      await api.POST('/api/v1/board/applications/{application_id}/presence', {
        params: { path: { application_id: card.application_id } }, signal,
      })
    } catch {
      // Presence is a courtesy: missing one beat changes nothing.
    }
  }, [card.application_id])
  usePolling(beat, HEARTBEAT_MS)

  async function change(send: () => Promise<Answer>): Promise<boolean> {
    setBusy(true)
    setProblem('')
    try {
      const { response, error } = await send()
      if (!response.ok) {
        setProblem(problemText(describeApiError(response.status, error)))
        return false
      }
      await onChanged()
      return true
    } catch {
      setProblem(t('No se pudo confirmar el cambio. Revisa el tablero antes de repetirlo.', 'The change could not be confirmed. Check the board before trying again.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  const dirty = observationDirty || scoringDirty || detail.trim() !== ''

  function apply(move: Move) {
    if (move.kind === 'dossier') {
      // Leaving the card closes this panel, so it asks the same question as closing it.
      if (dirty && !window.confirm(t('Hay cambios sin guardar. ¿Quieres descartarlos?', 'There are unsaved changes. Discard them?'))) return
      return onOpenDossier(card.application_id)
    }
    if (move.kind === 'mark') {
      setDetail('')
      return setMarking(move.mark)
    }
    void change(() => api.DELETE('/api/v1/board/applications/{application_id}/marks/{kind}', {
      params: { path: { ...path, kind: move.mark } },
    }))
  }

  async function saveMark(event: FormEvent) {
    event.preventDefault()
    if (!marking || !detail.trim()) return
    const saved = await change(() => api.PUT('/api/v1/board/applications/{application_id}/marks/{kind}', {
      params: { path: { ...path, kind: marking } }, body: { detail: detail.trim() },
    }))
    if (saved) setMarking(null)
  }

  function toggleLabel(label: Label) {
    // Only this label travels: a stale card can never remove the labels somebody else just added.
    const params = { path: { ...path, label } }
    void change(() => card.labels.includes(label)
      ? api.DELETE('/api/v1/board/applications/{application_id}/labels/{label}', { params })
      : api.PUT('/api/v1/board/applications/{application_id}/labels/{label}', { params }))
  }

  return (
    <Modal open size="md" placement="end" onClose={onClose} dirty={dirty}
      title={card.name} subtitle={`${card.codigo} · ${card.call_name}`}>
      <div lang={language} className="grid gap-4 text-sm">
        {card.viewers.length > 0 && (
          <p role="status" className="rounded-lg bg-mist px-3 py-2">{t('También la tienen abierta:', 'Also open by:')} {card.viewers.join(', ')}</p>
        )}
        {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
        {card.marks.map((mark) => (
          <p key={mark.kind}>
            <b>{mark.kind === 'tal_vez' ? t('Tal vez', 'Maybe') : t('Recomendación', 'Recommendation')}</b>{mark.detail ? `: ${mark.detail}` : ''}
          </p>
        ))}
        {unmarking && (
          <div className="grid gap-2 rounded-xl border border-warning-line bg-warning-surface p-3 text-warning-text">
            <p>{t('¿Confirmas', 'Confirm')} «{unmarking.label}»?</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => { const move = unmarking; setUnmarking(undefined); apply(move) }}>{t('Confirmar', 'Confirm')}</Button>
              <Button size="sm" variant="ghost" onClick={() => setUnmarking(undefined)}>{t('Cancelar', 'Cancel')}</Button>
            </div>
          </div>
        )}
        {movesFor(card).length > 0 && (
          <div className="flex flex-wrap gap-2" aria-label={t('Mover la tarjeta', 'Move the card')}>
            {movesFor(card).map((move) => (
              <Button key={move.label} size="sm" variant="ghost" disabled={busy} onClick={() => apply(move)}>{move.label}</Button>
            ))}
          </div>
        )}
        {marking && (
          <form className="grid gap-2 rounded-xl bg-mist/60 p-3" onSubmit={saveMark}>
            <Field label={`${MARK_QUESTION[marking]} ${t('Sin datos de salud ni de situación personal', 'No health or personal-situation data')}`} htmlFor="board-mark-detail">
              <textarea id="board-mark-detail" className={inputCls} maxLength={300} required value={detail}
                onChange={(event) => setDetail(event.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" disabled={busy || !detail.trim()}>{t('Guardar', 'Save')}</Button>
              <Button size="sm" variant="ghost" onClick={() => { setMarking(null); setDetail('') }}>{t('Cancelar', 'Cancel')}</Button>
            </div>
          </form>
        )}
        {card.can_edit && (
          <fieldset className="grid gap-1" disabled={busy}>
            <legend className="font-semibold">{t('Etiquetas', 'Labels')}</legend>
            {(Object.keys(LABEL_TEXT) as Label[]).map((label) => (
              <label key={label} className="flex items-center gap-2">
                <input type="checkbox" checked={card.labels.includes(label)} onChange={() => toggleLabel(label)} />
                {LABEL_TEXT[label]}
              </label>
            ))}
          </fieldset>
        )}
        {card.can_open_dossier && SCORING_STAGES.includes(card.stage) && (
          <SelectionScoringPanel applicationId={card.application_id} onState={noScoringGate} onDirty={setScoringDirty} />
        )}
        {card.can_open_dossier && !SCORING_STAGES.includes(card.stage) && card.column === 'aspirantes' && (
          <p className="rounded-lg bg-mist px-3 py-2 text-muted">{t('La evaluación por criterios (1 a 5) se abre cuando la persona pasa a «Entrevistados».', 'Criteria scoring (1 to 5) opens when the person moves to «Interviewed».')}</p>
        )}
        <ObservationsPanel applicationId={card.application_id} onDirty={setObservationDirty} showVotes />
      </div>
    </Modal>
  )
}
