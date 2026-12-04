// KAN-164 on the web: staff record a resignation (renuncia) or voluntary withdrawal (baja) of an admitted person.
// The server decides which one it is, frees exactly one place and never promotes anybody. Nobody records their own exit.
import type { Schemas } from '../shared/api/client'
import { describeApiError, problemText } from '../shared/api/errors'

type Recorded = Schemas['AdmissionWithdrawalOut']
type Vacancy = Schemas['VacancyNotice']

/** PO 26/11: selection, coordination and administration record it from the dossier. The API still checks the call scope. */
const RECORDER_ROLES = new Set(['admin', 'seleccion', 'coordinacion'])

export const REASON_LIMIT = 500

export function canRecordWithdrawal(roles: { role: string }[], stage: string): boolean {
  return stage === 'admitida' && roles.some((assignment) => RECORDER_ROLES.has(assignment.role))
}

export function kindLabel(kind: Recorded['kind']): string {
  if (kind === 'vencida') return 'Plazo vencido (no aceptó la plaza a tiempo)'
  return kind === 'renuncia' ? 'Renuncia (la matrícula no llegó a formalizarse)' : 'Baja voluntaria (la documentación se acreditó)'
}

export type WithdrawalOutcome =
  | { kind: 'recorded'; withdrawal: Recorded }
  /** The same exit was already on file; the server returned the first one without changing anything. */
  | { kind: 'already'; withdrawal: Recorded }
  | { kind: 'rejected'; message: string }
  /** No trustworthy answer. Asking again is safe: a repeated request never frees a second place. */
  | { kind: 'uncertain' }

type Answer = { data?: Recorded; error?: unknown; response: { status: number } }

export async function requestWithdrawal(request: () => Promise<Answer>): Promise<WithdrawalOutcome> {
  let answer: Answer
  try {
    answer = await request()
  } catch {
    return { kind: 'uncertain' }
  }
  const { status } = answer.response
  if (answer.data) return { kind: status === 200 ? 'already' : 'recorded', withdrawal: answer.data }
  if (status >= 400 && status < 500 && status !== 408) {
    return { kind: 'rejected', message: problemText(describeApiError(status, answer.error)) }
  }
  return { kind: 'uncertain' }
}

export function canSubmitWithdrawal(reason: string, confirmed: boolean, busy: boolean): boolean {
  return !busy && confirmed && reason.trim().length > 0 && reason.length <= REASON_LIMIT
}

const day = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'Europe/Madrid' })

export function vacancyLine(notice: Vacancy): string {
  const what = notice.kind === 'renuncia' ? 'Renuncia' : notice.kind === 'vencida' ? 'Plazo vencido' : 'Baja'
  return `${notice.codigo} · ${what} · plaza liberada, ocupable hasta ${day.format(new Date(`${notice.reusable_until}T12:00:00Z`))}`
}
