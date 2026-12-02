import { ChevronDown, CloudOff, LogOut, RotateCcw, Settings2 } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { API_MODE, dataSourceFor } from '../shared/api/config'
import { uiRolesFor, useApiSession } from '../shared/api/session'
import { EN_MENU, EN_ROLES } from './navigationLabels'
import { HONEST_WITHOUT_SERVER, menuFor, ROLES, VIEWS } from './config'
import { useGistar } from './store'
import type { Role, View } from './types'
import { Button, inputCls } from './ui'
import { Dashboard } from './views/Dashboard'
import { Applications } from './views/Applications'
import { Inscription, MyApplication } from './views/Aspirant'
import { StudentList } from './views/Students'
import { Alerts, Attendance } from './views/FollowUp'
import { Deliveries } from './views/Deliveries'
import { CoderProfile } from './views/Profile'
import { CompetencyCatalog } from './views/Catalog'
import { Rubrics } from './views/Rubrics'
import { Calendar } from './views/Calendar'
import { Events } from './views/Events'
import { GroupAnalytics } from './views/GroupAnalytics'
import { Assistant } from './views/Assistant'
import { AuditTrail, Coordination, Programs } from './views/Admin'
import { API_SCREENS } from './apiScreens'
import { AppearanceControls, LanguageContext, useAppearance, type AppearancePreferences } from './components/AppearanceControls'
import { StaffAccessPanel } from './views/api/StaffAccessPanel'
import { DemoAccountSwitcher } from './views/api/DemoAccountSwitcher'

import { AssistantWidget } from './components/AssistantWidget'
import { LoginScreen } from './components/LoginScreen'
import { ApplicationPage } from './components/ApplicationPage'
import { ApplicantStatusPage } from './components/ApplicantStatusPage'
import { statusKeyHash } from './applicantStatus'
import { goToPublicAccess, readPublicAccess } from './components/publicAccessLocation'
import { UserManualLink } from './components/UserManualLink'

const SCREENS: Record<Exclude<View, 'tablero'>, () => ReactElement> = {
  dashboard: Dashboard,
  // Access management exists only with the server; the local prototype shows its home instead.
  accesos: Dashboard,
  analitica: GroupAnalytics,
  calendario: Calendar,
  eventos: Events,
  rubricas: Rubrics,
  ficha: CoderProfile,
  programas: Programs,
  competencias: CompetencyCatalog,
  auditoria: AuditTrail,
  alumnado: StudentList,
  asistencia: Attendance,
  entregas: Deliveries,
  alertas: Alerts,
  asistente: Assistant,
  progreso: CoderProfile,
  inscripcion: Inscription,
  candidatura: MyApplication,
  candidaturas: Applications,
  cohortes: Coordination,
  // KAN-63: assistant documents exist only with the server; the local prototype shows its home instead.
  documentos: Dashboard,
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5 px-3 text-white">
      <span className="flex size-8 items-center justify-center rounded-lg bg-gold text-navy">
        <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
          <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />
        </svg>
      </span>
      <span className="text-[22px] font-extrabold tracking-tight">EduGest</span>
    </div>
  )
}

export function Shell() {
  const appearance = useAppearance()
  return <LanguageContext.Provider value={appearance.language}><ShellContent appearance={appearance} /></LanguageContext.Provider>
}

function ShellContent({ appearance }: { appearance: AppearancePreferences }) {
  const { role, view, setRole, navigate, canLeave, reset, toastMsg } = useGistar()
  const session = useApiSession()
  const en = appearance.language === 'en'
  const roles = en ? EN_ROLES : ROLES
  const [staffPanelUser, setStaffPanelUser] = useState<string | null>(null)
  const allowedRoles = useMemo(() => (API_MODE && session.me ? uiRolesFor(session.me) : null), [session.me])
  const source = dataSourceFor(view, API_MODE, role)
  const Screen = (source === 'api' ? API_SCREENS[view] : view === 'tablero' ? undefined : SCREENS[view]) ?? Dashboard

  // In API mode the role is never free: it comes from the server-side assignments of the session.
  useEffect(() => {
    if (allowedRoles && !allowedRoles.includes(role)) setRole(allowedRoles[0])
  }, [allowedRoles, role, setRole])

  useEffect(() => {
    if (!session.me) setStaffPanelUser(null)
  }, [session.me])

  // The address decides whether the standalone application page is open (Back and Forward included).
  const [publicAccess, setPublicAccess] = useState(() => readPublicAccess(window.location.search))
  useEffect(() => {
    const follow = () => setPublicAccess(readPublicAccess(window.location.search))
    window.addEventListener('popstate', follow)
    return () => window.removeEventListener('popstate', follow)
  }, [])

  if (API_MODE && session.loading) return <p className="p-10 text-sm text-muted">{en ? 'Connecting to the API…' : 'Conectando con la API…'}</p>
  // KAN-42: the application form is its own page, signed in or not; it is never drawn inside the dashboard.
  if (API_MODE && publicAccess.view === 'inscripcion')
    return (
      <ApplicationPage
        appearance={appearance}
        callId={publicAccess.callId}
        signedIn={!!session.me}
        onPanel={() => goToPublicAccess({ view: 'login' })}
        onCheckStatus={(statusKey) => {
          goToPublicAccess({ view: 'estado' })
          if (statusKey) window.location.hash = statusKeyHash(statusKey)
        }}
      />
    )
  // KAN-42: applicants never get the dashboard. Their only page is the read-only status, signed in or by private link.
  const onlyApplicant = API_MODE && allowedRoles?.length === 1 && allowedRoles[0] === 'aspirante'
  if (API_MODE && (onlyApplicant || publicAccess.view === 'estado'))
    return (
      <ApplicantStatusPage
        key={onlyApplicant ? session.me?.id : 'link'}
        appearance={appearance}
        signedIn={onlyApplicant}
        displayName={session.me?.display_name}
        onApply={() => goToPublicAccess({ view: 'inscripcion' })}
        onSignOut={() => { void session.logout(); goToPublicAccess({ view: 'login' }) }}
      />
    )
  if (API_MODE && !session.me) return <LoginScreen appearance={appearance} />

  return (
    <div className="min-h-screen md:flex">
      <aside className="bg-navy md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:py-6">
        <div className="flex items-center justify-between px-2 py-3 md:block md:px-3 md:py-0">
          <Logo />
          <nav aria-label={en ? 'Help' : 'Ayuda'} lang={appearance.language} className="md:mt-3">
            <UserManualLink className="text-white hover:bg-white/10" />
          </nav>
        </div>
        <p className="mt-8 hidden px-6 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d2caff] md:block"><span lang={appearance.language}>{en ? "Menu" : "Menú"} · {roles[role]}</span></p>
        <nav lang={appearance.language} aria-label={en ? "Main navigation" : "Navegación principal"} className="flex gap-1 overflow-x-auto px-3 pb-3 md:mt-3 md:grid md:overflow-visible md:pb-0">
          {menuFor(role, API_MODE).map((v) => {
            const { label, icon: Icon } = VIEWS[v]
            const active = v === view
            return (
              <button
                key={v}
                type="button"
                onClick={() => navigate(v)}
                aria-current={active ? 'page' : undefined}
                className={`flex shrink-0 cursor-pointer items-center gap-3 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-left text-sm font-medium motion-safe:transition-colors motion-safe:duration-200 ${
                  active ? 'bg-white/12 text-white ring-1 ring-inset ring-gold/70' : 'text-[#e9e5ff] hover:bg-white/6 hover:text-white'
                }`}
              >
                <Icon className={`size-4 ${active ? 'text-gold' : 'text-[#d2caff]'}`} aria-hidden />
                <span lang={en ? 'en' : 'es'}>{en ? EN_MENU[v] : label}</span>
              </button>
            )
          })}
        </nav>
        <footer lang={appearance.language} className="mt-auto hidden px-6 text-xs leading-relaxed text-[#8fb0c6] md:block">
          EduGest v1 · {en ? 'Synthetic data' : 'Datos ficticios'}
          <br />
          {en ? 'Project 2' : 'Proyecto 2'} · Somos F5
        </footer>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-line bg-white/90 px-4 py-2 backdrop-blur md:px-8">
          <details className="group" id="header-controls" lang={appearance.language}>
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-action-primary [&::-webkit-details-marker]:hidden">
              <span className="shrink-0 whitespace-nowrap rounded-md bg-[#d2caff] px-2 py-0.5 text-[11px] font-bold tracking-wide text-[#09152b]">{en ? "DEMO · Synthetic data" : "DEMO · Datos sintéticos"}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink" title={roles[role]}>{roles[role]}</span>
              <span className="flex shrink-0 items-center gap-1.5 rounded-lg bg-action-quiet px-2.5 py-2 text-xs font-semibold text-action-quiet-text">
                <Settings2 className="size-4" aria-hidden />
                {en ? 'Settings' : 'Ajustes'}
                <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
              </span>
            </summary>
            <div className="mt-2 grid gap-3 border-t border-line py-3">
              <p className="text-sm text-muted">{en ? "Supporting every learning journey" : "Acompañamos cada trayectoria de aprendizaje"}</p>
              <AppearanceControls {...appearance} />
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {allowedRoles && session.me && (
                  <span className="w-full min-w-0 break-words text-xs leading-relaxed text-muted">
                    <b className="block text-sm font-semibold text-ink">{session.me.display_name}</b>
                    {session.me.roles.map((r) => `${r.role}${r.scope_id ? ` · ${r.scope_id}` : ''}`).join(' | ') || (en ? 'Person (no staff role)' : 'Persona (sin rol interno)')}
                  </span>
                )}
                {API_MODE && session.me && <DemoAccountSwitcher key={session.me.id} english={en} canLeave={canLeave} />}
                <label htmlFor="role" lang={en ? "en" : "es"} className="whitespace-nowrap text-sm text-muted">
                  {en ? (allowedRoles ? 'Act as' : 'View as') : (allowedRoles ? 'Actuar como' : 'Ver como')}
                </label>
                <select id="role" className={`${inputCls} min-w-0 w-auto max-w-full py-2`} value={role} disabled={!!allowedRoles && allowedRoles.length < 2} onChange={(e) => setRole(e.target.value as Role)}>
                  {(allowedRoles ?? (Object.keys(ROLES) as Role[])).map((k) => (
                    <option key={k} value={k}>
                      {roles[k]}
                    </option>
                  ))}
                </select>
                {API_MODE && session.me?.person_id === null && (
                  <Button variant="ghost" aria-haspopup="dialog" onClick={() => setStaffPanelUser(session.me?.id ?? null)}>{en ? 'Staff' : 'Personal'}</Button>
                )}
                {allowedRoles && (
                  <Button variant="ghost" onClick={() => {
                    if (!canLeave()) return
                    // Back to the sign-in, not the landing: whoever signs out is most likely signing in again.
                    void session.logout()
                    goToPublicAccess({ view: 'login' })
                  }} lang={appearance.language} aria-label={en ? "Sign out" : "Cerrar sesión"}>
                    <LogOut className="size-4" aria-hidden />
                    <span className="hidden sm:inline">{en ? "Sign out" : "Salir"}</span>
                  </Button>
                )}
                <Button variant="ghost" onClick={reset} lang={appearance.language} aria-label={en ? "Reset demo" : "Restablecer demo"}>
                  <RotateCcw className="size-4" aria-hidden />
                  <span className="hidden sm:inline">{en ? "Reset" : "Restablecer"}</span>
                </Button>
              </div>
            </div>
          </details>
        </header>
        <main key={`${session.me?.id ?? 'local'}-${role}-${view}`} className="motion-safe:animate-[view-enter_180ms_ease-out] mx-auto max-w-[1400px] px-5 pt-8 pb-24 md:px-8 md:pb-8">
          {API_MODE && source === 'local' && !HONEST_WITHOUT_SERVER.includes(view) && (
            <p lang={appearance.language} className="mb-5 flex items-center gap-2 rounded-xl border border-dashed border-line bg-white px-4 py-2.5 text-xs text-muted">
              <CloudOff className="size-3.5 shrink-0" aria-hidden />
              {en ? 'This screen uses local demo data. It will connect to the API in a future update.'
                : 'Esta vista todavía usa los datos locales de demostración del navegador. Se conectará a la API en un incremento posterior.'}
            </p>
          )}
          <Screen />
          <p lang={appearance.language} className="mt-10 border-t border-line pt-5 text-xs text-muted">
            {API_MODE
              ? (en ? 'Server mode. The API handles sign-in, scoped permissions, applications, records, audits and document queries. Synthetic data. The assistant cites sources and makes no automatic decisions.' : 'Modo servidor: autenticación, permisos por rol y ámbito, inscripción, expedientes, auditoría y consultas documentales los gestiona la API. Datos sintéticos; el asistente responde con sus fuentes citadas, sin decisiones automáticas.')
              : (en ? 'Prototype with synthetic data. Permissions apply to the interface only. No authentication, AI, email or external services.' : 'Prototipo funcional con datos sintéticos. Los permisos son solo de interfaz; no hay autenticación, IA, correo ni servicios externos.')}
          </p>
        </main>
      </div>

      {API_MODE && session.me?.person_id === null && staffPanelUser === session.me.id && (
        <StaffAccessPanel key={session.me.id} me={session.me} onClose={() => setStaffPanelUser(null)} />
      )}

      {/* KAN-63: every role sees the assistant; the API decides which documents each one can read. */}
      {API_MODE && session.me && allowedRoles?.includes(role) && (
        <AssistantWidget role={role} key={JSON.stringify([session.me.id, role, session.me.roles.map(r => JSON.stringify([r.role, r.scope_id])).sort(), session.me.enrollments.map(e => JSON.stringify(e)).sort()])} />
      )}

      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-24 right-6 z-50 rounded-xl bg-navy px-5 py-3.5 text-sm text-white shadow-[0_12px_32px_rgba(24,45,66,0.3)] motion-safe:transition-[opacity,transform] motion-safe:duration-200 ${
          toastMsg ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'
        }`}
      >
        {toastMsg}
      </div>
    </div>
  )
}
