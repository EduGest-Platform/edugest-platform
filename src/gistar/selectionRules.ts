// Per-call selection rules: how many people must agree, and how many days an admitted person has to accept the place.
// The server validates and audits every change; these helpers only explain the rules in words and check the form.
import type { Schemas } from '../shared/api/client'

export type SelectionRules = Schemas['SelectionPolicy']

export const QUORUM_LIMITS = { min: 1, max: 5 } as const
export const ACCEPTANCE_DAYS_LIMITS = { min: 1, max: 90 } as const
export const DEFAULT_ACCEPTANCE_DAYS = 7

export function describeRules(rules: SelectionRules): string {
  const days = rules.acceptance_days ?? DEFAULT_ACCEPTANCE_DAYS
  const people = rules.selection_quorum === 1 ? '1 persona decide' : `${rules.selection_quorum} personas distintas deben coincidir`
  return `${people} en la decisión. Quien es admitida tiene ${days} ${days === 1 ? 'día' : 'días'} para aceptar la plaza.`
}

function inRange(text: string, limits: { min: number; max: number }): number | null {
  if (!/^\d+$/.test(text.trim())) return null
  const value = Number(text)
  return value >= limits.min && value <= limits.max ? value : null
}

/** The body to send, or the problem in plain words. */
export function rulesToSend(quorum: string, days: string): { body: SelectionRules } | { problem: string } {
  const selection_quorum = inRange(quorum, QUORUM_LIMITS)
  if (selection_quorum === null) return { problem: `Indica cuántas personas deben coincidir: de ${QUORUM_LIMITS.min} a ${QUORUM_LIMITS.max}.` }
  const acceptance_days = inRange(days, ACCEPTANCE_DAYS_LIMITS)
  if (acceptance_days === null) return { problem: `Indica los días para aceptar la plaza: de ${ACCEPTANCE_DAYS_LIMITS.min} a ${ACCEPTANCE_DAYS_LIMITS.max}.` }
  return { body: { selection_quorum, acceptance_days } }
}
