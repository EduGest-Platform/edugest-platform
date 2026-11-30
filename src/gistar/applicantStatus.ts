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

type Translate = (es: string, en: string) => string
const spanish: Translate = (es) => es

/** Every step state has a word, so colour is never the only signal. */
export const STEP_STATE_TEXT: Record<StatusStep['estado'], { es: string; en: string }> = {
  hecho: { es: 'Completado', en: 'Done' },
  ahora: { es: 'En curso', en: 'In progress' },
  pendiente: { es: 'Pendiente', en: 'Pending' },
}

/** English names of the five public steps; the Spanish ones come from the server. */
export const STEP_TITLE_EN: Record<StatusStep['id'], string> = {
  enviada: 'Application sent',
  requisitos: 'Requirements review',
  jornada: 'Selection day',
  valoracion: 'Team assessment',
  decision: 'Team decision',
}

export function formatStatusDate(iso: string, language: 'es' | 'en' = 'es'): string {
  const locale = language === 'en' ? 'en-GB' : 'es-ES'
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))
}

export type LookupErrors = Partial<Record<'st-code' | 'st-email', string>>

export function validateLookup(code: string, email: string, t: Translate = spanish): LookupErrors {
  const errors: LookupErrors = {}
  if (code.trim().length < 3) errors['st-code'] = t('Escribe el código que recibiste al enviar la solicitud.', 'Write the code you got when you sent the application.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors['st-email'] = t('Escribe el correo con el que enviaste la solicitud.', 'Write the email you used to send the application.')
  return errors
}
