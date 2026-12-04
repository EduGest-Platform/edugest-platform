// Demo only: continue as another synthetic account. The server decides who may do it and issues a real session of the
// chosen account. This file only keeps the session the person started with, so they can always go back or switch again.
import type { Schemas } from './client'
import { API_URL } from './config'
import { describeApiError, detailText, preferredLanguage, problemText } from './errors'

export type DemoAccount = Schemas['DemoAccountOut']
export type Origin = { token: string; name: string }

const ORIGIN_KEY = 'edugest-demo-origin'

export const originStore = {
  get(): Origin | null {
    try {
      return JSON.parse(sessionStorage.getItem(ORIGIN_KEY) ?? 'null') as Origin | null
    } catch {
      return null
    }
  },
  set: (origin: Origin) => sessionStorage.setItem(ORIGIN_KEY, JSON.stringify(origin)),
  clear: () => sessionStorage.removeItem(ORIGIN_KEY),
}

const ROLE_NAMES: Record<string, string> = {
  admin: 'Administración',
  captacion: 'Captación',
  seleccion: 'Selección',
  docente: 'Docente',
  coordinacion: 'Coordinación',
}

/**
 * Short name for the demo account list: the account's name without the «demo» tag («Administración», «Captación IA»,
 * «Alex Sintético»). The program stays when two accounts share a role, so every option is still told apart.
 */
export function accountLabel(account: DemoAccount): string {
  const short = account.display_name.replace(/\s*\(?\bdemo\b\)?\s*$/i, '').trim()
  return short || (account.is_person ? 'Persona' : account.roles.map((role) => ROLE_NAMES[role] ?? role).join(' + '))
}

/**
 * Calls made with the starting session, whoever is on screen. They use plain fetch on purpose: the shared client sends
 * the current token, and a 401 here must not close the session in use.
 */
async function asOrigin(path: string, token: string, init: RequestInit = {}) {
  return fetch(`${API_URL}/api/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
  })
}

export async function loadDemoAccounts(token: string): Promise<DemoAccount[]> {
  try {
    const response = await asOrigin('/auth/demo-accounts', token)
    if (!response.ok) return []
    const body = (await response.json()) as Schemas['DemoAccountList']
    return body.enabled ? body.items : []
  } catch {
    return []
  }
}

export async function openDemoSession(token: string, userId: string): Promise<Schemas['LoginOut'] | string> {
  try {
    const response = await asOrigin('/auth/demo-switch', token, { method: 'POST', body: JSON.stringify({ user_id: userId }) })
    const body: unknown = await response.json()
    if (!response.ok) return detailText(body) ?? (preferredLanguage() === 'en' ? 'Could not switch account.' : 'No se pudo cambiar de cuenta.')
    return body as Schemas['LoginOut']
  } catch {
    return problemText(describeApiError(undefined))
  }
}

export async function closeSession(token: string): Promise<void> {
  try {
    await asOrigin('/auth/logout', token, { method: 'POST' })
  } catch {
    // The session expires on its own.
  }
}
