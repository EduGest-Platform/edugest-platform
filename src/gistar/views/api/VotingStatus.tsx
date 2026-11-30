import { Check, Circle } from 'lucide-react'
import type { Schemas } from '../../../shared/api/client'
import { Notice } from '../../ui'

type History = Schemas['SelectionDecisionList']
type Vote = Schemas['SelectionApprovalOut']

export const DECISION_LABELS: Record<Vote['decision'], string> = {
  admitida: 'Admitida',
  lista_espera: 'Lista de espera',
  no_admitida: 'No admitida',
}

/** PO 30/11/2026: coordination should vote; the screen for it is left for a later change. */
export const COORDINATION_VOTE_PENDING =
  'Coordinación también debe poder votar, pero todavía no puede hacerlo desde la web: queda pendiente.'

export type VotingSummary = {
  required: number
  cast: number
  /** Votes still needed for the outcome that is closest to the quorum. */
  missing: number
  disagreement: boolean
  /** People who can vote and have not voted yet. */
  waiting: string[]
  /** True when there are not enough people left to reach the quorum as things stand. */
  stuck: boolean
}

export function summariseVoting(history: History, voters: readonly string[]): VotingSummary {
  const votes = history.pending_votes
  const byOutcome = new Map<string, number>()
  for (const vote of votes) {
    const key = `${vote.decision}:${vote.cohort_id ?? ''}`
    byOutcome.set(key, (byOutcome.get(key) ?? 0) + 1)
  }
  const closest = Math.max(0, ...byOutcome.values())
  // One name leaves the list per vote: two people may share a display name.
  const waiting = [...voters]
  for (const vote of votes) {
    const index = waiting.indexOf(vote.actor ?? '')
    if (index >= 0) waiting.splice(index, 1)
  }
  const missing = Math.max(0, history.quorum - closest)
  return {
    required: history.quorum, cast: votes.length, missing, disagreement: byOutcome.size > 1, waiting,
    stuck: missing > waiting.length,
  }
}

/** The state of the vote in plain words: what is already signed, what is missing and who can add it. */
export function VotingStatus({ history, voters }: { history: History; voters: readonly string[] }) {
  const applied = history.items.at(-1)
  if (!history.pending_votes.length && applied) {
    return (
      <div className="rounded-xl bg-mist px-4 py-3">
        <p className="font-semibold">Decisión aplicada: {DECISION_LABELS[applied.decision]}</p>
        <p className="text-xs text-muted">{applied.cohort_id ? `Cohorte ${applied.cohort_id}` : 'Sin matrícula'}</p>
      </div>
    )
  }
  const summary = summariseVoting(history, voters)
  return (
    <div className="grid gap-3 rounded-xl border-2 border-action-primary/40 p-4" aria-label="Estado de la votación">
      <p className="text-base font-semibold">
        {summary.cast === 0
          ? `Nadie ha votado todavía. Hacen falta ${summary.required} personas que coincidan.`
          : summary.missing === 1 ? 'Falta 1 voto que coincida.' : `Faltan ${summary.missing} votos que coincidan.`}
      </p>
      {summary.disagreement && <p className="text-sm">Hay votos distintos: la decisión no se aplica hasta que coincidan.</p>}
      {history.pending_votes.length > 0 && (
        <ul className="grid gap-1.5">
          {history.pending_votes.map((vote, index) => (
            <li key={index} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span><b>{vote.actor ?? 'Autor no disponible'}</b> votó {DECISION_LABELS[vote.decision]}
                {vote.cohort_id ? ` (${vote.cohort_id})` : ''}: {vote.reason}</span>
            </li>
          ))}
        </ul>
      )}
      {summary.waiting.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Pueden votar todavía</p>
          <ul className="mt-1 grid gap-1">
            {summary.waiting.map((name, index) => (
              <li key={`${name}-${index}`} className="flex gap-2"><Circle className="mt-0.5 size-4 shrink-0" aria-hidden />{name}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted">{COORDINATION_VOTE_PENDING}</p>
      {summary.stuck && (
        <Notice tone="warning" live="polite">
          No quedan suficientes personas con permiso para completar la votación. Administración puede dar el rol de Selección
          de esta convocatoria a otra persona.
        </Notice>
      )}
    </div>
  )
}
