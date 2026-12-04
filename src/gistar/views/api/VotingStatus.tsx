import { Check, Circle } from 'lucide-react'
import type { Schemas } from '../../../shared/api/client'
import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { localizedRecord, tr } from '../../i18n'
import { Notice } from '../../ui'

type History = Schemas['SelectionDecisionList']
type Vote = Schemas['SelectionApprovalOut']

export const DECISION_LABELS: Record<Vote['decision'], string> = localizedRecord({
  admitida: ['Admitida', 'Admitted'],
  lista_espera: ['Lista de espera', 'Waiting list'],
  no_admitida: ['No admitida', 'Not admitted'],
})

/** PO 30/11/2026: coordination should vote; the screen for it is left for a later change. */
export function coordinationVotePending() {
  return tr('Coordinación también debe poder votar, pero todavía no puede hacerlo desde la web: queda pendiente.',
    'Coordination should also be able to vote, but cannot do it from the web yet: still pending.')
}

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
  const t = useTranslation()
  const language = useLanguage()
  const applied = history.items.at(-1)
  if (!history.pending_votes.length && applied) {
    return (
      <div lang={language} className="rounded-xl bg-mist px-4 py-3">
        <p className="font-semibold">{t('Decisión aplicada:', 'Decision applied:')} {DECISION_LABELS[applied.decision]}</p>
        <p className="text-xs text-muted">{applied.cohort_id ? `${t('Cohorte', 'Cohort')} ${applied.cohort_id}` : t('Sin matrícula', 'No enrolment')}</p>
      </div>
    )
  }
  const summary = summariseVoting(history, voters)
  return (
    <div lang={language} className="grid gap-3 rounded-xl border-2 border-action-primary/40 p-4" aria-label={t('Estado de la votación', 'Voting status')}>
      <p className="text-base font-semibold">
        {summary.cast === 0
          ? t(`Nadie ha votado todavía. Hacen falta ${summary.required} personas que coincidan.`, `Nobody has voted yet. ${summary.required} people need to agree.`)
          : summary.missing === 1 ? t('Falta 1 voto que coincida.', '1 matching vote is missing.') : t(`Faltan ${summary.missing} votos que coincidan.`, `${summary.missing} matching votes are missing.`)}
      </p>
      {summary.disagreement && <p className="text-sm">{t('Hay votos distintos: la decisión no se aplica hasta que coincidan.', 'The votes differ: the decision is not applied until they agree.')}</p>}
      {history.pending_votes.length > 0 && (
        <ul className="grid gap-1.5">
          {history.pending_votes.map((vote, index) => (
            <li key={index} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span><b>{vote.actor ?? t('Autor no disponible', 'Author not available')}</b> {t('votó', 'voted')} {DECISION_LABELS[vote.decision]}
                {vote.cohort_id ? ` (${vote.cohort_id})` : ''}: {vote.reason}</span>
            </li>
          ))}
        </ul>
      )}
      {summary.waiting.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t('Pueden votar todavía', 'Can still vote')}</p>
          <ul className="mt-1 grid gap-1">
            {summary.waiting.map((name, index) => (
              <li key={`${name}-${index}`} className="flex gap-2"><Circle className="mt-0.5 size-4 shrink-0" aria-hidden />{name}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted">{coordinationVotePending()}</p>
      {summary.stuck && (
        <Notice tone="warning" live="polite">
          {t('No quedan suficientes personas con permiso para completar la votación. Administración puede dar el rol de Selección de esta convocatoria a otra persona.',
            'Not enough people with permission are left to complete the vote. Administration can give the Selection role for this intake to someone else.')}
        </Notice>
      )}
    </div>
  )
}
