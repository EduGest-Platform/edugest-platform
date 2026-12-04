// KAN-49: the demo learner account created from an admitted dossier, and the welcome message staff can copy.
// The platform sends no email. The server decides who may do this and whether the feature is on.
import type { Schemas } from '../shared/api/client'
import { describeApiError, problemText } from '../shared/api/errors'

type Account = Schemas['LearnerAccountOut']

/** The two profiles that can both open a dossier and decide admissions. The API checks the call scope. */
const PROVISIONER_ROLES = new Set(['admin', 'seleccion'])

/** KAN-49: never before the team records that the person accepted the place (the enrollment does not exist yet). */
export function canOfferLearnerAccount(roles: { role: string }[], stage: string, place?: string | null): boolean {
  return stage === 'admitida' && place !== 'pendiente_aceptacion' && roles.some((assignment) => PROVISIONER_ROLES.has(assignment.role))
}

export type AccountOutcome =
  | { kind: 'ready'; account: Account }
  | { kind: 'rejected'; message: string }
  /** No trustworthy answer. Asking again is safe: the server never creates a second account. */
  | { kind: 'uncertain' }

type Answer = { data?: Account; error?: unknown; response: { status: number } }

export async function requestLearnerAccount(request: () => Promise<Answer>): Promise<AccountOutcome> {
  let answer: Answer
  try {
    answer = await request()
  } catch {
    return { kind: 'uncertain' }
  }
  const { status } = answer.response
  if (answer.data) return { kind: 'ready', account: answer.data }
  if (status >= 400 && status < 500 && status !== 408) {
    return { kind: 'rejected', message: problemText(describeApiError(status, answer.error)) }
  }
  return { kind: 'uncertain' }
}

export type WelcomeDraft = { to: string; subject: string; body: string }

/** The name comes from the public form: on one line and without invisible characters, it cannot add text of its own. */
const oneLine = (text: string) => text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ').trim()

export function buildWelcomeDraft(account: Account, webUrl: string): WelcomeDraft {
  return {
    to: account.email,
    subject: 'Tu acceso a EduGest',
    body: [
      `Hola, ${oneLine(account.display_name)}:`,
      '',
      `Tu matrícula está activa en la cohorte ${account.cohort_id}. Estos son tus datos de acceso:`,
      '',
      `Dirección: ${webUrl}`,
      'En «Cuenta de demostración», elige «Otra cuenta sintética…».',
      `Usuario: ${account.email}`,
      `Contraseña provisional: ${account.provisional_password}`,
      '',
      'Es una contraseña provisional y tendrás que cambiarla. En esta demostración el cambio de contraseña todavía no está disponible.',
      '',
      'Mensaje de demostración con datos sintéticos.',
    ].join('\n'),
  }
}

export const draftAsText = (draft: WelcomeDraft) => `Para: ${draft.to}\nAsunto: ${draft.subject}\n\n${draft.body}`
