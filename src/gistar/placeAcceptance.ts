/**
 * KAN-49 (PO 01/12/2026): after «Admitida» the person accepts the place; only then the enrollment and the coder access
 * exist. Selection and administration record it. These rules only decide what the record offers; the server decides.
 */

export type PlaceState = 'pendiente_aceptacion' | 'aceptada'

const ACCEPT_ROLES = new Set(['admin', 'seleccion'])

export function canRecordAcceptance(roles: { role: string }[], place: PlaceState | null | undefined): boolean {
  return place === 'pendiente_aceptacion' && roles.some((assignment) => ACCEPT_ROLES.has(assignment.role))
}

/** The offer is overdue once its deadline has passed; then only the expiry can be recorded, never the acceptance. */
export function isOverdue(deadline: string | null | undefined, now = Date.now()): boolean {
  return !!deadline && Date.parse(deadline) < now
}

const madrid = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Madrid' })
export const formatDeadline = (iso: string) => `${madrid.format(new Date(iso))} (hora de Madrid)`

export const PLACE_TEXT: Record<PlaceState, { label: string; detail: string }> = {
  pendiente_aceptacion: {
    label: 'Pendiente de aceptación',
    detail: 'La persona está admitida, pero todavía no ha confirmado la plaza. Hasta entonces no hay matrícula ni acceso de coder.',
  },
  aceptada: {
    label: 'Plaza aceptada',
    detail: 'La matrícula está creada. Ya se puede dar de alta como coder.',
  },
}
