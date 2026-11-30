import type { Schemas } from '../shared/api/client'

/**
 * KAN-42: rules for the applicant's read-only status page (no dashboard).
 *
 * The private link carries its key in the address fragment (`#clave=…`): browsers never send the fragment to a server,
 * not even in the Referer header, so the key stays on the applicant's device.
 */

export type ApplicationStatus = Schemas['ApplicationStatusOut']
export type StatusStep = ApplicationStatus['pasos'][number]

const KEY_PARAM = 'clave'

export function readStatusKey(hash: string): string | null {
  const key = new URLSearchParams(hash.replace(/^#/, '')).get(KEY_PARAM)?.trim()
  return key && key.length >= 20 ? key : null
}

export function statusKeyHash(key: string): string {
  return `#${new URLSearchParams({ [KEY_PARAM]: key })}`
}

/** Every step state has a word, so colour is never the only signal. */
export const STEP_STATE_TEXT: Record<StatusStep['estado'], string> = {
  hecho: 'Completado',
  ahora: 'En curso',
  pendiente: 'Pendiente',
}

export function formatStatusDate(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))
}

export type LookupErrors = Partial<Record<'st-code' | 'st-email', string>>

export function validateLookup(code: string, email: string): LookupErrors {
  const errors: LookupErrors = {}
  if (code.trim().length < 3) errors['st-code'] = 'Escribe el código que recibiste al enviar la solicitud.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors['st-email'] = 'Escribe el correo con el que enviaste la solicitud.'
  return errors
}
