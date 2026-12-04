// KAN-44: closing pre-selection by inviting a person to selection. The server decides who may do it and in which stage.
import { describeApiError, problemText } from '../shared/api/errors'

export const INVITE_REASON_MAX = 500

/** Roles that can both open a dossier and record this decision. The API still checks the scope of each call. */
const INVITER_ROLES = new Set(['admin', 'captacion', 'seleccion'])
const PRESELECTION_STAGES = new Set(['enviada', 'requisitos_en_revision'])

export function canOfferInvitation(roles: { role: string }[], stage: string): boolean {
  return PRESELECTION_STAGES.has(stage) && roles.some((assignment) => INVITER_ROLES.has(assignment.role))
}

export type InviteOutcome =
  | { kind: 'invited' }
  /** The server answered no, so nothing was saved. `stale` means the dossier changed and has to be read again. */
  | { kind: 'rejected'; message: string; stale: boolean }
  /** No trustworthy answer: the decision may or may not have been saved. */
  | { kind: 'uncertain' }

type Answer = { data?: unknown; error?: unknown; response: { status: number } }

export async function sendInvitation(request: () => Promise<Answer>): Promise<InviteOutcome> {
  let answer: Answer
  try {
    answer = await request()
  } catch {
    return { kind: 'uncertain' }
  }
  const { status } = answer.response
  if (answer.data) return { kind: 'invited' }
  if (status >= 400 && status < 500 && status !== 408) {
    return { kind: 'rejected', message: problemText(describeApiError(status, answer.error)), stale: status === 409 }
  }
  return { kind: 'uncertain' }
}
