import type { Schemas } from '../shared/api/client'

/**
 * KAN-284 #1 (backend KAN-164): record that an admitted person gives up their place or leaves the course.
 * The server decides whether it is a «renuncia» (documentation never accredited) or a «baja», frees the place and never
 * promotes anyone from the waiting list: a person decides that. These rules only decide what the screen offers.
 */

export type WithdrawalKind = Schemas['AdmissionWithdrawalOut']['kind']

/** Profiles with the permission on the admission record (PO 26/11/2026). Teachers record it from the enrollment. */
const RECORD_ROLES = new Set(['admin', 'seleccion', 'coordinacion'])

export const REASON_MAX = 500

export function canRecordWithdrawal(roles: { role: string }[], stage: string): boolean {
  return stage === 'admitida' && roles.some((assignment) => RECORD_ROLES.has(assignment.role))
}

/** A message in plain Spanish, or null when the reason can be sent. */
export function reasonProblem(reason: string): string | null {
  const text = reason.trim()
  if (!text) return 'Escribe el motivo. Solo el motivo operativo: sin datos de salud ni de su situación personal.'
  if (text.length > REASON_MAX) return `El motivo puede tener como mucho ${REASON_MAX} caracteres.`
  return null
}

export const KIND_TEXT: Record<WithdrawalKind, string> = {
  renuncia: 'Renuncia registrada: la persona no llegó a formalizar la matrícula y su plaza queda libre.',
  baja: 'Baja voluntaria registrada: la matrícula termina y su plaza queda libre.',
}

export const FREED_PLACE_NOTE =
  'Nadie de la lista de espera pasa a admitido solo: lo decide una persona del equipo de selección.'
