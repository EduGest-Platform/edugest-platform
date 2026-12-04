import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Role } from '../../gistar/types'
import { api, errorMessage, markSessionOpen, setUnauthorizedHandler, tokenStore, type Schemas } from './client'
import { closeSession, openDemoSession, originStore } from './demoSwitch'
import { API_MODE } from './config'
import { describeApiError, preferredLanguage, problemText, type ApiProblemKind } from './errors'

export type Me = Schemas['MeOut']

/** API roles → prototype views. Aspirant and coder are Person states, not roles. */
const ROLE_TO_UI: Record<string, Role> = {
  admin: 'admin',
  coordinacion: 'coordinacion',
  captacion: 'fundacion',
  seleccion: 'seleccion',
  docente: 'docente',
}
const PRIORITY: Role[] = ['admin', 'coordinacion', 'fundacion', 'seleccion', 'docente', 'coder', 'aspirante']

export function uiRolesFor(me: Me): Role[] {
  const set = new Set<Role>(me.roles.map((r) => ROLE_TO_UI[r.role]).filter(Boolean))
  if (me.enrollments.length) set.add('coder')
  if (!set.size) set.add('aspirante')
  return PRIORITY.filter((r) => set.has(r))
}

interface SessionCtx {
  enabled: boolean
  me: Me | null
  loading: boolean
  apiDown: boolean
  /** Why the session ended by itself (for example, it expired). The login screen writes it in the chosen language. */
  notice: ApiProblemKind | null
  login: (email: string, password: string) => Promise<string | null>
  logout: () => Promise<void>
  /** Demo only. Resolves to an error message, or null once the other account is on screen. */
  switchAccount: (userId: string) => Promise<string | null>
  /** Demo only: back to the account the person signed in with. */
  switchBack: () => Promise<void>
  refresh: () => Promise<void>
}

const Ctx = createContext<SessionCtx>({
  enabled: false,
  me: null,
  loading: false,
  apiDown: false,
  notice: null,
  login: async () => null,
  logout: async () => undefined,
  switchAccount: async () => null,
  switchBack: async () => undefined,
  refresh: async () => undefined,
})

export function ApiSessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(API_MODE)
  const [apiDown, setApiDown] = useState(false)
  const [notice, setNotice] = useState<ApiProblemKind | null>(null)

  const refresh = useCallback(async () => {
    if (!API_MODE) return
    if (!tokenStore.get()) {
      setMe(null)
      return
    }
    const generation = tokenStore.generation()
    try {
      const { data } = await api.GET('/api/v1/auth/me')
      if (generation !== tokenStore.generation()) return
      if (data) markSessionOpen()
      setMe(data ?? null)
      setApiDown(false)
    } catch {
      if (generation === tokenStore.generation()) setApiDown(true)
    }
  }, [])

  useEffect(() => {
    if (!API_MODE) return
    setUnauthorizedHandler(() => {
      // After a demo switch the starting session is still open on the server: forgetting it is not closing it.
      const origin = originStore.get()
      if (origin && origin.token !== tokenStore.get()) void closeSession(origin.token)
      tokenStore.clear()
      originStore.clear()
      setMe(null)
      setNotice('unauthorized')
    })
    refresh().finally(() => setLoading(false))
    return () => setUnauthorizedHandler(null)
  }, [refresh])

  const login = useCallback(async (email: string, password: string) => {
    try {
      const { data, error, response } = await api.POST('/api/v1/auth/login', { body: { email, password } })
      if (error || !data) return loginErrorText(response.status, error)
      tokenStore.set(data.access_token)
      setNotice(null)
      setMe(data.me)
      setApiDown(false)
      return null
    } catch {
      setApiDown(true)
      return problemText(describeApiError(undefined))
    }
  }, [])

  const logout = useCallback(async () => {
    const current = tokenStore.get()
    const origin = originStore.get()
    // End the browser session before waiting for the server, invalidating pending account switches and refreshes.
    originStore.clear()
    tokenStore.clear()
    setMe(null)

    const tokens = new Set([current, origin?.token].filter((token): token is string => Boolean(token)))
    await Promise.all([...tokens].map(closeSession))
  }, [])

  const switchAccount = useCallback(async (userId: string) => {
    const current = tokenStore.get()
    if (!current || !me) return preferredLanguage() === 'en' ? 'The session is not open.' : 'La sesión no está abierta.'
    const origin = originStore.get() ?? { token: current, name: me.display_name }
    const generation = tokenStore.generation()
    const result = await openDemoSession(origin.token, userId)
    if (generation !== tokenStore.generation()) {
      if (typeof result !== 'string') await closeSession(result.access_token)
      return null
    }
    if (typeof result === 'string') return result
    originStore.set(origin)
    if (current !== origin.token) void closeSession(current)
    tokenStore.set(result.access_token)
    setMe(result.me)
    return null
  }, [me])

  const switchBack = useCallback(async () => {
    const origin = originStore.get()
    if (!origin) return
    const current = tokenStore.get()
    if (current && current !== origin.token) void closeSession(current)
    originStore.clear()
    tokenStore.set(origin.token)
    await refresh()
  }, [refresh])

  const value = useMemo(
    () => ({ enabled: API_MODE, me, loading, apiDown, notice, login, logout, switchAccount, switchBack, refresh }),
    [me, loading, apiDown, notice, login, logout, switchAccount, switchBack, refresh],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useApiSession = () => useContext(Ctx)

/**
 * The message for a failed sign-in. The API writes wrong credentials in Spanish (401), so that case uses our own
 * text in the chosen language; too many attempts (429) and the rest use the shared friendly messages.
 */
export function loginErrorText(status: number | undefined, body: unknown): string {
  const english = preferredLanguage() === 'en'
  if (status === 401) return english ? 'Invalid email or password.' : 'Credenciales no válidas.'
  if (status === 400 || status === 422) return errorMessage(body, english ? 'Check the email and password.' : 'Revisa el correo y la contraseña.')
  return problemText(describeApiError(status, body))
}
