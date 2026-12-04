// KAN-48 scoring: what the evaluator still has to score, what is sent, and where the team disagrees.
// The scores order the discussion before the vote; they never decide. The server checks every rule again.
import { tr } from './i18n'
import type { Schemas } from '../shared/api/client'

export type ApplicationScores = Schemas['ApplicationScores']
export type Criterion = Schemas['CriterionOut']
export type Draft = Record<string, { value: number | null; comment: string }>

/** A gap this wide on one criterion is worth talking about before voting. */
export const DISAGREEMENT_GAP = 2

/** Whether the draft differs from what the server has saved for this evaluator (a score or a comment changed). */
export function hasUnsavedScores(scores: ApplicationScores, draft: Draft): boolean {
  const saved = draftFrom(scores)
  return scores.criteria.some((criterion) => {
    const now = draft[criterion.id] ?? { value: null, comment: '' }
    const before = saved[criterion.id]
    return now.value !== before.value || now.comment.trim() !== before.comment.trim()
  })
}

export function draftFrom(scores: ApplicationScores): Draft {
  const draft: Draft = {}
  for (const criterion of scores.criteria) {
    const mine = scores.mine.find((score) => score.criterion_id === criterion.id)
    draft[criterion.id] = { value: mine?.value ?? null, comment: mine?.comment ?? '' }
  }
  return draft
}

export function missing(criteria: readonly Criterion[], draft: Draft): Criterion[] {
  return criteria.filter((criterion) => !draft[criterion.id]?.value)
}

export function toWrite(criteria: readonly Criterion[], draft: Draft): Schemas['ScoresWrite'] {
  return {
    scores: criteria.flatMap((criterion) => {
      const item = draft[criterion.id]
      return item?.value ? [{ criterion_id: criterion.id, value: item.value, comment: item.comment.trim() || null }] : []
    }),
  }
}

export function levelLabel(scale: readonly Schemas['ScaleLevel'][], value: number | null | undefined): string {
  return scale.find((level) => level.value === value)?.label ?? tr('Sin puntuar', 'Not scored')
}

/** Criteria where the team's scores are far apart: the vote is easier once those are discussed. */
export function disagreements(scores: ApplicationScores): Criterion[] {
  return scores.criteria.filter((criterion) => {
    const summary = scores.summary.find((item) => item.criterion_id === criterion.id)
    return !!summary && summary.count > 1 && summary.highest !== null && summary.lowest !== null
      && summary.highest - summary.lowest >= DISAGREEMENT_GAP
  })
}

export const formatAverage = (value: number | null | undefined) =>
  value === null || value === undefined ? '—' : value.toLocaleString(tr('es-ES', 'en-GB'), { maximumFractionDigits: 1 })
