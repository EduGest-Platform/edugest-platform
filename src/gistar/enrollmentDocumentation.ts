import type { Schemas } from '../shared/api/client'

/**
 * KAN-49 (PO 01/12/2026): the enrollment is formalised only when the place was accepted AND the documentation is
 * accredited. Only administration accredits or revokes (backend: enrollment.documentation.manage).
 */

export type EnrollmentSummary = Schemas['EnrollmentSummary']
export type DocumentationState = EnrollmentSummary['documentacion']

export function canManageDocumentation(roles: { role: string }[]): boolean {
  return roles.some((assignment) => assignment.role === 'admin')
}

export const DOCUMENTATION_TEXT: Record<DocumentationState, string> = {
  pending: 'Documentación pendiente',
  accredited: 'Documentación acreditada',
}

/** Plain-language summary of where the enrollment stands, for the record and the screen reader. */
export function formalisationText(summary: EnrollmentSummary): string {
  if (summary.estado !== 'activa') return 'La matrícula ya no está activa.'
  return summary.formalizada
    ? 'Matrícula formalizada: plaza aceptada y documentación acreditada.'
    : 'Matrícula sin formalizar: la plaza está aceptada, falta acreditar la documentación.'
}

export const ACTION_TEXT: Record<DocumentationState, { button: string; confirm: string; done: string }> = {
  pending: {
    button: 'Acreditar documentación',
    confirm: '¿Has comprobado la documentación de esta persona? Quedará registrado quién la acredita y cuándo.',
    done: 'Documentación acreditada. La matrícula queda formalizada.',
  },
  accredited: {
    button: 'Revocar acreditación',
    confirm: '¿Seguro que quieres revocar la acreditación? La matrícula volverá a quedar sin formalizar.',
    done: 'Acreditación revocada. La matrícula vuelve a estar sin formalizar.',
  },
}
