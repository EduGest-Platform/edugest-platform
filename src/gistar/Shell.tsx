import { ChevronDown, CloudOff, Compass, LogOut, Plug, RotateCcw, Settings2, UserRound, UsersRound } from 'lucide-react'
import { ConnectorsPanel } from './components/ConnectorsPanel'
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { API_MODE, dataSourceFor } from '../shared/api/config'
import { uiRolesFor, useApiSession } from '../shared/api/session'
import { EN_MENU, EN_ROLES } from './navigationLabels'
import { HONEST_WITHOUT_SERVER, menuFor, ROLES, VIEWS } from './config'
import { useGistar } from './store'
import type { Role, View } from './types'
import { Button, SyntheticBadge, inputCls } from './ui'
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
import { OnboardingTour } from './components/OnboardingTour'
import { ProfilePanel } from './components/ProfilePanel'
import { FLOW_GUIDES, SECTION_TOURS, rememberTourSeen, shouldOfferTour, tourSteps } from './onboarding'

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
  const [profileOpen, setProfileOpen] = useState(false)
  const [connectorsOpen, setConnectorsOpen] = useState(false)
  const [linkedConnectors, setLinkedConnectors] = useState<string[]>([])
  /** The guide on screen: 'main' for the first-sign-in tour, or the section whose short guide is open. */
  const [guide, setGuide] = useState<string | null>(null)
  const tourTrigger = useRef<HTMLElement | null>(null)
  const mainContent = useRef<HTMLElement | null>(null)
  const settings = useRef<HTMLDetailsElement | null>(null)

  // «Ajustes» is a dropdown now: a click outside it or Escape closes it, like any menu.
  useEffect(() => {
    const closeOutside = (event: MouseEvent) => {
      if (settings.current?.open && !settings.current.contains(event.target as Node)) settings.current.open = false
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !settings.current?.open) return
      settings.current.open = false
      settings.current.querySelector('summary')?.focus()
    }
    document.addEventListener('mousedown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => { document.removeEventListener('mousedown', closeOutside); document.removeEventListener('keydown', closeOnEscape) }
  }, [])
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

  // First sign-in (per person and role): show the guided tour once the dashboard is on screen.
  const tourPerson = API_MODE ? session.me?.id : 'local'
  const tourReady = !!tourPerson && (!allowedRoles || allowedRoles.includes(role))
  useEffect(() => {
    if (guide || !tourReady || !tourPerson || !shouldOfferTour(safeStorage(), tourPerson, role)) return
    const timer = window.setTimeout(() => {
      tourTrigger.current = null
      setGuide('main')
    }, 600)
    return () => window.clearTimeout(timer)
  }, [guide, tourReady, tourPerson, role])

  // First visit to a section (after the main tour): its short guide, once its parts have loaded on screen.
  useEffect(() => {
    const steps = SECTION_TOURS[view]
    if (guide || !steps || !tourReady || !tourPerson) return
    const storage = safeStorage()
    if (shouldOfferTour(storage, tourPerson, role) || !shouldOfferTour(storage, tourPerson, role, view)) return
    let tries = 0
    const timer = window.setInterval(() => {
      const onScreen = steps.filter((item) => item.target && document.querySelector(item.target)).length
      if (onScreen >= Math.min(2, steps.length)) {
        window.clearInterval(timer)
        tourTrigger.current = null
        setGuide(view)
      } else if (++tries > 15) window.clearInterval(timer)
    }, 400)
    return () => window.clearInterval(timer)
  }, [view, guide, tourReady, tourPerson, role])

  // The admission steps inside the application file (vote, place acceptance, accreditation): each guide starts the
  // first time its panel is on screen, after the main tour.
  useEffect(() => {
    if (guide || !tourReady || !tourPerson) return
    const storage = safeStorage()
    if (shouldOfferTour(storage, tourPerson, role)) return
    const pending = FLOW_GUIDES.filter((flow) => shouldOfferTour(storage, tourPerson, role, flow.id))
    if (!pending.length) return
    const timer = window.setInterval(() => {
      const ready = pending.find((flow) => {
        const panel = document.querySelector<HTMLElement>(flow.trigger)
        return !!panel && panel.getClientRects().length > 0
      })
      if (ready) {
        window.clearInterval(timer)
        // Inside the file, closing the guide returns focus to where the person was, not to the page behind it.
        tourTrigger.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
        setGuide(ready.id)
      }
    }, 800)
    return () => window.clearInterval(timer)
  }, [guide, tourReady, tourPerson, role])

  /** «Ver la guía» opens the guide of the section on screen, or the main tour where a section has none. */
  const openTour = (trigger: HTMLButtonElement) => {
    tourTrigger.current = trigger
    setGuide(SECTION_TOURS[view] ? view : 'main')
  }
  const closeTour = () => {
    if (tourPerson && guide) rememberTourSeen(safeStorage(), tourPerson, role, guide)
    setGuide(null)
    const trigger = tourTrigger.current
    const focusTarget = trigger?.isConnected && trigger.getClientRects().length ? trigger : mainContent.current
    focusTarget?.focus({ preventScroll: true })
  }

  // The address decides whether the standalone application page is open (Back and Forward included).
  const [publicAccess, setPublicAccess] = useState(() => readPublicAccess(window.location.search))
  useEffect(() => {
    const follow = () => setPublicAccess(readPublicAccess(window.location.search))
    window.addEventListener('popstate', follow)
    return () => window.removeEventListener('popstate', follow)
  }, [])

  const menu = menuFor(role, API_MODE)

  if (API_MODE && session.loading) return <p className="p-10 text-sm text-muted">{en ? 'Connecting…' : 'Conectando…'}</p>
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
      <aside className="relative flex flex-wrap items-center bg-navy md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:flex-col md:flex-nowrap md:items-stretch md:py-6">
        <div className="order-1 flex min-w-0 flex-1 items-center justify-between px-2 py-3 md:order-none md:block md:flex-none md:px-3 md:py-0">
          <Logo />
          <nav aria-label={en ? 'Help' : 'Ayuda'} data-tour="help" lang={appearance.language} className="flex items-center gap-1 md:hidden">
            <UserManualLink look="icon" className="text-white hover:bg-white/10" />
            <TourButton english={en} compact onClick={openTour} className="rounded-lg p-2 text-white hover:bg-white/10" />
          </nav>
        </div>
        <p className="order-3 mt-8 hidden px-6 md:order-none text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d2caff] md:block"><span lang={appearance.language}>{en ? "Menu" : "Menú"} · {roles[role]}</span></p>
        {/* Desktop: menu, account actions and help scroll together in one area, so Salir is always reachable. */}
        <div data-testid="sidebar-scroll" className="contents md:flex md:min-h-0 md:flex-1 md:flex-col md:overflow-y-auto md:overflow-x-hidden sidebar-scroll">
        <nav lang={appearance.language} aria-label={en ? "Main navigation" : "Navegación principal"} className="sidebar-scroll order-3 flex w-full gap-1 md:order-none overflow-x-auto px-3 pb-3 md:mt-3 md:grid md:content-start md:overflow-visible md:pb-2 md:pt-1.5">
          {menu.map((v) => {
            const { label, icon: Icon } = VIEWS[v]
            const active = v === view
            return (
              <button
                key={v}
                type="button"
                onClick={() => navigate(v)}
                data-tour={`nav-${v}`}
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
        {/* Account actions at the very end of the sidebar: staff, settings and sign out (on phones, icons next to the logo). */}
        <div lang={appearance.language} aria-label={en ? 'Account' : 'Cuenta'} role="group"
          className="order-2 flex shrink-0 items-center gap-1 pr-2 md:order-none md:mt-3 md:grid md:gap-1 md:border-t md:border-white/10 md:px-3 md:pt-3 md:pr-3">
            {API_MODE && session.me?.person_id === null && (
              <button type="button" aria-haspopup="dialog" onClick={() => setStaffPanelUser(session.me?.id ?? null)} className={sideAction}>
                <UsersRound className="size-4 text-[#d2caff]" aria-hidden />
                <span className="sr-only md:not-sr-only">{en ? 'Staff' : 'Personal'}</span>
              </button>
            )}
            {/* Staff only: learners and applicants have nothing to connect. */}
            {(!API_MODE || session.me?.person_id === null) && (
              <button type="button" aria-haspopup="dialog" data-tour="connectors" onClick={() => setConnectorsOpen(true)} className={sideAction}>
                <Plug className="size-4 text-[#d2caff]" aria-hidden />
                <span className="sr-only md:not-sr-only">{en ? 'Connectors' : 'Conectores'}</span>
              </button>
            )}
            {connectorsOpen && (
              <ConnectorsPanel english={en} linked={linkedConnectors} onClose={() => setConnectorsOpen(false)}
                onLink={(id) => setLinkedConnectors((current) => current.includes(id) ? current : [...current, id])} />
            )}
            <details ref={settings} className="group md:relative" id="header-controls" lang={appearance.language}>
              <summary data-tour="settings" className={`${sideAction} list-none [&::-webkit-details-marker]:hidden`}>
                <Settings2 className="size-4 text-[#d2caff]" aria-hidden />
                <span className="sr-only md:not-sr-only md:flex-1">{en ? 'Settings' : 'Ajustes'}</span>
                <ChevronDown className="hidden size-4 -rotate-90 group-open:rotate-90 md:block" aria-hidden />
              </summary>
              <div className="absolute inset-x-3 top-full z-40 mt-2 hidden text-ink md:fixed md:inset-x-auto md:bottom-6 md:left-[16.75rem] md:top-auto md:mt-0 md:max-h-[calc(100vh-3rem)] md:w-[26rem] md:overflow-y-auto group-open:grid gap-4 rounded-2xl border border-line bg-white p-4 shadow-xl">
                <div className="flex"><AppearanceControls {...appearance} /></div>
                {allowedRoles && session.me && (
                  <p className="min-w-0 break-words text-xs leading-relaxed text-muted">
                    <b className="block text-sm font-semibold text-ink">{session.me.display_name}</b>
                    {session.me.roles.map((r) => `${r.role}${r.scope_id ? ` · ${r.scope_id}` : ''}`).join(' | ') || (en ? 'Person (no staff role)' : 'Persona (sin rol interno)')}
                  </p>
                )}
                {API_MODE && session.me && <DemoAccountSwitcher key={session.me.id} english={en} canLeave={canLeave} />}
                <div className="grid gap-1.5">
                  <label htmlFor="role" lang={en ? "en" : "es"} className="text-xs font-semibold text-muted">
                    {en ? (allowedRoles ? 'Act as' : 'View as') : (allowedRoles ? 'Actuar como' : 'Ver como')}
                  </label>
                  <select id="role" className={`${inputCls} w-full py-2`} value={role} disabled={!!allowedRoles && allowedRoles.length < 2} onChange={(e) => setRole(e.target.value as Role)}>
                    {(allowedRoles ?? (Object.keys(ROLES) as Role[])).map((k) => (
                      <option key={k} value={k}>
                        {roles[k]}
                      </option>
                    ))}
                  </select>
                  {!!allowedRoles && allowedRoles.length < 2 && (
                    <p className="text-xs text-muted">{en ? 'This account has one role. Switch account to see another one.' : 'Esta cuenta tiene un solo rol. Cambia de cuenta para ver otro.'}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {API_MODE && session.me && (
                    <Button variant="ghost" onClick={() => { if (settings.current) settings.current.open = false; setProfileOpen(true) }}>
                      <UserRound className="size-4" aria-hidden />
                      <span>{en ? 'Profile and security' : 'Perfil y seguridad'}</span>
                    </Button>
                  )}
                  <Button variant="ghost" onClick={reset} aria-label={en ? "Reset demo" : "Restablecer demo"}>
                    <RotateCcw className="size-4" aria-hidden />
                    <span>{en ? "Reset" : "Restablecer"}</span>
                  </Button>
                </div>
              </div>
            </details>
            {allowedRoles && (
              <button type="button" onClick={() => {
                if (!canLeave()) return
                // Back to the sign-in, not the landing: whoever signs out is most likely signing in again.
                void session.logout()
                goToPublicAccess({ view: 'login' })
              }} aria-label={en ? "Sign out" : "Cerrar sesión"}
                className={`${sideAction} sign-out-navy`}>
                <LogOut className="size-4" aria-hidden />
                <span className="sr-only md:not-sr-only">{en ? "Sign out" : "Salir"}</span>
              </button>
            )}
        </div>
        <footer lang={appearance.language} className="hidden shrink-0 px-6 pt-4 pb-2 text-xs leading-relaxed text-[#8fb0c6] md:block">
          <nav aria-label={en ? 'Help' : 'Ayuda'} data-tour="help" className="mb-3 grid justify-items-start gap-1">
            <UserManualLink look="quiet" className="text-[#8fb0c6] hover:text-white" />
            <TourButton english={en} onClick={openTour} className="text-[#8fb0c6] hover:text-white" />
          </nav>
          EduGest v1 · {en ? 'Synthetic data' : 'Datos ficticios'}
          <br />
          {en ? 'Project 2' : 'Proyecto 2'} · Somos F5
        </footer>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-line bg-white/90 px-4 py-2 backdrop-blur md:px-8" lang={appearance.language}>
          <div className="flex min-h-10 items-center gap-2">
            <span className="shrink-0 whitespace-nowrap"><SyntheticBadge label={en ? "DEMO · Synthetic data" : "DEMO · Datos sintéticos"} /></span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink" title={roles[role]}>{roles[role]}</span>
          </div>
        </header>
        <main ref={mainContent} tabIndex={-1} key={`${session.me?.id ?? 'local'}-${role}-${view}`} className="motion-safe:animate-[view-enter_180ms_ease-out] mx-auto max-w-[1400px] px-5 pt-8 pb-24 md:px-8 md:pb-8">
          {API_MODE && source === 'local' && !HONEST_WITHOUT_SERVER.includes(view) && (
            <p lang={appearance.language} className="mb-5 flex items-center gap-2 rounded-xl border border-dashed border-line bg-white px-4 py-2.5 text-xs text-muted">
              <CloudOff className="size-3.5 shrink-0" aria-hidden />
              {en ? 'This screen uses local demo data. It will connect to the API in a future update.'
                : 'Esta vista todavía usa los datos locales de demostración del navegador. Se conectará a la API en un incremento posterior.'}
            </p>
          )}
          <Screen />
          {/* The local prototype says what it is not; with the server, the DEMO badge in the header is enough. */}
          {!API_MODE && (
            <p lang={appearance.language} className="mt-10 border-t border-line pt-5 text-xs text-muted">
              {en ? 'Prototype with synthetic data. Permissions apply to the interface only. No authentication, AI, email or external services.' : 'Prototipo funcional con datos sintéticos. Los permisos son solo de interfaz; no hay autenticación, IA, correo ni servicios externos.'}
            </p>
          )}
        </main>
      </div>

      {profileOpen && session.me && <ProfilePanel me={session.me} english={en} onClose={() => {
        setProfileOpen(false)
        // The button that opened it lives in the closed Ajustes menu, so focus goes back to the menu itself.
        settings.current?.querySelector('summary')?.focus()
      }} />}


      {guide && (
        <OnboardingTour key={`${tourPerson}-${role}-${guide}`} english={en} onClose={closeTour}
          steps={guide === 'main'
            ? tourSteps(role, menu, { es: ROLES[role], en: EN_ROLES[role] }, (v) => ({ es: VIEWS[v].label, en: EN_MENU[v] }))
            : SECTION_TOURS[guide as View] ?? FLOW_GUIDES.find((flow) => flow.id === guide)?.steps ?? []} />
      )}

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

/** Sidebar account actions: same look as the menu items on desktop, icon buttons on phones. */
const sideAction = 'flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#e9e5ff] hover:bg-white/6 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold md:px-3.5'

function safeStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** Opens the guided tour again, for whoever skipped it or wants a reminder. */
function TourButton({ english, onClick, className, compact = false }: { english: boolean; onClick: (trigger: HTMLButtonElement) => void; className: string; compact?: boolean }) {
  const label = english ? 'Guided tour' : 'Ver la guía'
  return (
    <button type="button" onClick={event => onClick(event.currentTarget)} aria-label={compact ? label : undefined} title={compact ? label : undefined}
      className={`inline-flex items-center gap-1.5 rounded text-xs hover:underline ${className}`}>
      <Compass className={compact ? 'size-4' : 'size-3.5'} aria-hidden />
      {!compact && label}
    </button>
  )
}
