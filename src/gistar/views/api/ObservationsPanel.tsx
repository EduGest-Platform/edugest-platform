import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { OPINION_TEXT, type Opinion } from '../../board'
import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { Button, Field, Notice, inputCls } from '../../ui'
import { DECISION_LABELS } from './VotingStatus'
import { usePolling } from './usePolling'

const REFRESH_MS = 4000

type Props = {
  applicationId: string
  onDirty: (dirty: boolean) => void
  /** The dossier already shows the vote; the board does not. */
  showVotes?: boolean
}

/** What the team is seeing, refreshed while it is open, so several people can write during the same interview. */
export function ObservationsPanel({ applicationId, onDirty, showVotes = false }: Props) {
  const t = useTranslation()
  const language = useLanguage()
  const [data, setData] = useState<Schemas['ObservationList']>()
  const [problem, setProblem] = useState('')
  const [body, setBody] = useState('')
  const [opinion, setOpinion] = useState<Opinion>('sin_opinion')
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await api.GET('/api/v1/board/applications/{application_id}/observations', {
        params: { path: { application_id: applicationId } }, signal,
      })
      if (signal?.aborted) return
      if (result.data) {
        setData(result.data)
        setProblem('')
      } else setProblem(problemText(describeApiError(result.response.status, result.error)))
    } catch {
      if (!signal?.aborted) setProblem(t('No se pudo actualizar. Se volverá a intentar.', 'Could not refresh. It will try again.'))
    }
  }, [applicationId, t])
  usePolling(refresh, REFRESH_MS)

  const dirty = body.trim() !== ''
  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (sending.current || !body.trim()) return
    sending.current = true
    setBusy(true)
    try {
      const result = await api.POST('/api/v1/board/applications/{application_id}/observations', {
        params: { path: { application_id: applicationId } }, body: { body: body.trim(), opinion },
      })
      if (result.response.ok) {
        setBody('')
        setOpinion('sin_opinion')
        await refresh()
      } else setProblem(problemText(describeApiError(result.response.status, result.error)))
    } catch {
      setProblem(t('No se pudo confirmar. Comprueba la lista antes de volver a enviarla.', 'Could not confirm. Check the list before sending it again.'))
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  return (
    <div lang={language} className="grid gap-3 text-sm">
      <h4 className="font-semibold">{t('Observaciones del equipo', 'Team observations')}</h4>
      {problem && <Notice tone="warning" live="polite">{problem}</Notice>}
      {showVotes && data && <PendingVotes data={data} />}
      <ObservationItems items={data?.items} />
      {data?.can_write && (
        <form className="grid gap-2 rounded-xl bg-mist/60 p-3" onSubmit={submit}>
          <Field label={t('Lo que observas, sin datos de salud ni de situación personal', 'What you observe, with no health or personal-situation data')} htmlFor={`observation-${applicationId}`}>
            <textarea id={`observation-${applicationId}`} className={`${inputCls} min-h-20`} maxLength={1000} value={body}
              disabled={busy} onChange={(event) => setBody(event.target.value)} />
          </Field>
          <Field label={t('Tu opinión (orienta; no cuenta como voto)', 'Your opinion (guidance only; not a vote)')} htmlFor={`opinion-${applicationId}`}>
            <select id={`opinion-${applicationId}`} className={inputCls} value={opinion} disabled={busy}
              onChange={(event) => setOpinion(event.target.value as Opinion)}>
              {Object.entries(OPINION_TEXT).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </Field>
          <Button type="submit" size="sm" className="justify-self-start" disabled={busy || !body.trim()}>
            {busy ? t('Guardando…', 'Saving…') : t('Añadir observación', 'Add observation')}
          </Button>
        </form>
      )}
      {data && !data.can_write && <p className="text-muted">{t('La candidatura ya tiene decisión: no admite observaciones nuevas.', 'This application already has a decision: no new observations.')}</p>}
    </div>
  )
}

/** The votes still waiting for agreement. Once there is a decision there is nothing left to count. */
export function PendingVotes({ data }: { data: Pick<Schemas['ObservationList'], 'votes' | 'quorum' | 'can_write'> }) {
  const t = useTranslation()
  const decided = !data.can_write && data.votes.length === 0
  return (
    <div className="rounded-xl bg-mist px-3 py-2">
      <p className="font-medium">{decided ? t('Votación cerrada', 'Voting closed') : t(`Votos (${data.votes.length} de ${data.quorum} necesarios)`, `Votes (${data.votes.length} of ${data.quorum} needed)`)}</p>
      {decided && <p className="text-muted">{t('La candidatura ya tiene decisión.', 'This application already has a decision.')}</p>}
      {!decided && data.votes.length === 0 && <p className="text-muted">{t('Todavía no ha votado nadie.', 'Nobody has voted yet.')}</p>}
      <ul>{data.votes.map((vote, index) => (
        <li key={index}>{vote.actor ?? t('Autor no disponible', 'Author not available')}: {DECISION_LABELS[vote.decision]}</li>
      ))}</ul>
    </div>
  )
}

const timeFormat = (language: 'es' | 'en') =>
  new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'es-ES', { dateStyle: 'short', timeStyle: 'short' })

export function ObservationItems({ items }: { items: Schemas['ObservationOut'][] | undefined }) {
  const t = useTranslation()
  const language = useLanguage()
  if (!items) return <p role="status">{t('Cargando observaciones…', 'Loading observations…')}</p>
  if (!items.length) return <p className="text-muted">{t('Todavía no hay observaciones.', 'No observations yet.')}</p>
  return (
    <ol className="grid gap-2" aria-live="polite">
      {items.map((item) => (
        <li key={item.id} className="rounded-lg border border-line px-3 py-2">
          <p className="text-xs text-muted">
            <b className="font-semibold text-ink">{item.mine ? t('Tú', 'You') : item.author}</b> · {timeFormat(language).format(new Date(item.created_at))}
            {item.opinion !== 'sin_opinion' && ` · ${OPINION_TEXT[item.opinion]}`}
          </p>
          <p className="mt-0.5 whitespace-pre-wrap break-words">{item.body}</p>
        </li>
      ))}
    </ol>
  )
}
