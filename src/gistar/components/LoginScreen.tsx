import { useEffect, useState, type FormEvent } from 'react'
import { LogIn } from 'lucide-react'
import { API_URL } from '../../shared/api/config'
import { useApiSession } from '../../shared/api/session'
import { PublicCatalog } from '../views/api/PublicCatalog'
import { Button, Card, Field, Notice, inputCls } from '../ui'
import { AppearanceControls, type AppearancePreferences } from './AppearanceControls'
import { PublicAccessNavigation } from './PublicAccessNavigation'
import { goToPublicAccess, readPublicAccess, type PublicAccessLocation, type SignInProfile } from './publicAccessLocation'
import { PublicLanding } from './PublicLanding'
import { UserManualLink } from './UserManualLink'
import { LoginAccountField, signInEmail } from './LoginAccountField'

/** Synthetic demo accounts created by `python -m app.seed`. Password: GISTAR_DEMO_PASSWORD (default documented in api/README). */
const TEAM_ACCOUNTS = [
  ['admin@gistar.example', 'Administración', 'Administration'],
  ['captacion.ia@gistar.example', 'Captación · programa IA', 'Recruitment · AI programme'],
  ['captacion.data@gistar.example', 'Captación · programa Data', 'Recruitment · Data programme'],
  ['seleccion.ia@gistar.example', 'Selección · convocatoria IA 2027A', 'Selection · AI intake 2027A'],
  ['docente@gistar.example', 'Docente · COH-IA y COH-DATA', 'Teacher · COH-IA and COH-DATA'],
  ['coordinacion@gistar.example', 'Coordinación (agregados)', 'Coordination (aggregates)'],
] as const
const STUDENT_ACCOUNTS = [
  ['coder-01@example.test', 'Coder (persona E-001)', 'Learner (person E-001)'],
  ['aspirante-01@example.test', 'Aspirante (persona A-001)', 'Applicant (person A-001)'],
] as const
const ACCOUNTS: Record<SignInProfile, readonly (readonly [string, string, string])[]> = {
  equipo: TEAM_ACCOUNTS,
  alumnado: STUDENT_ACCOUNTS,
}

export function LoginScreen({ appearance }: { appearance: AppearancePreferences }) {
  const { language } = appearance
  const en = language === 'en'
  const { login, apiDown, notice } = useApiSession()
  const [location, setLocation] = useState(() => readPublicAccess(window.location.search))
  const { view: tab } = location
  const profile: SignInProfile = location.profile ?? 'equipo'
  const [account, setAccount] = useState<string>(ACCOUNTS[profile][0][0])
  const [otherEmail, setOtherEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    function restoreAccess() {
      setLocation(readPublicAccess(window.location.search))
    }
    window.addEventListener('popstate', restoreAccess)
    return () => window.removeEventListener('popstate', restoreAccess)
  }, [])

  function navigateAccess(next: PublicAccessLocation) {
    // The application form is its own page: the shell opens it when the address says so.
    goToPublicAccess(next)
    setLocation(next)
    if (next.view === 'login') {
      setAccount(ACCOUNTS[next.profile ?? 'equipo'][0][0])
      setError(null)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setError(await login(signInEmail(account, otherEmail), password))
    setBusy(false)
  }

  return (
    <main className="min-h-screen bg-canvas px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-navy text-gold">
            <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
              <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />
            </svg>
          </span>
          <span className="mr-auto text-2xl font-extrabold tracking-tight text-heading">EduGest</span>
          <div className="ml-auto flex"><AppearanceControls {...appearance} /></div>
          <span className="rounded-md bg-[#fff0cc] px-2 py-0.5 text-[11px] font-bold text-[#6d5014]" lang={language}>{en ? 'DEMO · Synthetic data' : 'DEMO · Datos sintéticos'}</span>
        </div>
        {notice && !apiDown && (
          <Notice tone="warning" live="polite">
            {notice}
          </Notice>
        )}
        {apiDown && <Notice tone="warning" live="assertive">No se puede conectar con la API en {API_URL}. Arranca el backend (ver api/README.md).</Notice>}
        <div className="mb-4">
          <PublicAccessNavigation language={language} view={tab} onNavigate={(view) => navigateAccess({ view })} />
        </div>
        {tab === 'inicio' ? (
          <section lang={language}><PublicLanding english={en} onNavigate={navigateAccess} /></section>
        ) : tab === 'login' ? (
          <section lang={language} aria-labelledby="sign-in-title" className="mx-auto grid max-w-xl gap-4">
            <h1 id="sign-in-title" className="text-2xl font-bold text-heading">{en ? 'Sign in' : 'Iniciar sesión'}</h1>
            <div role="group" aria-label={en ? 'Who is signing in' : 'Quién inicia sesión'} className="grid gap-2 sm:grid-cols-2">
              {([
                ['equipo', en ? 'Somos F5 team' : 'Equipo de Somos F5', en ? 'Recruitment, selection, teaching and administration' : 'Captación, selección, formación y administración'],
                ['alumnado', en ? 'Students and applicants' : 'Estudiantes y aspirantes', en ? 'Your progress, submissions and application' : 'Tu progreso, tus entregas y tu solicitud'],
              ] as const).map(([id, title, text]) => (
                <button key={id} type="button" data-login-profile={id} aria-pressed={profile === id}
                  onClick={() => navigateAccess({ view: 'login', profile: id })}
                  className={`grid gap-0.5 rounded-xl border p-3 text-left ${profile === id ? 'border-action-primary bg-white ring-1 ring-action-primary' : 'border-line bg-white/60 hover:bg-white'}`}>
                  <span className="font-semibold text-heading">{title}</span>
                  <span className="text-xs text-muted">{text}</span>
                </button>
              ))}
            </div>
            <Card>
              <form onSubmit={submit} aria-describedby={error ? 'login-error' : undefined} className="grid gap-4">
                <LoginAccountField accounts={ACCOUNTS[profile]} english={en} choice={account} typed={otherEmail}
                  onChoice={(value) => { setAccount(value); setError(null) }}
                  onTyped={(value) => { setOtherEmail(value); setError(null) }} />
                <Field label={en ? 'Password' : 'Contraseña'} htmlFor="lg-pass">
                  <input
                    id="lg-pass"
                    type="password"
                    autoComplete="current-password"
                    aria-describedby="login-password-help"
                    className={inputCls}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      setError(null)
                    }}
                    required
                  />
                  <p id="login-password-help" className="text-xs text-muted">{en ? 'Synthetic account password (api/README.md).' : 'Contraseña de las cuentas sintéticas (api/README.md).'}</p>
                </Field>
                {error && (
                  <div id="login-error" lang="es">
                    <Notice tone="warning" live="assertive">
                      {error}
                    </Notice>
                  </div>
                )}
                <div>
                  <Button type="submit" disabled={busy}>
                    <LogIn className="size-4" aria-hidden /> {en ? (busy ? 'Signing in…' : 'Sign in') : (busy ? 'Entrando…' : 'Entrar')}
                  </Button>
                </div>
              </form>
              <div className="mt-3"><UserManualLink /></div>
              <p className="mt-3 text-xs text-muted">{en
                ? 'Each tab keeps its own session. Open another tab to use a different role. The API checks permissions.'
                : 'Cada pestaña mantiene su propia sesión: abre otra pestaña para actuar con otro perfil a la vez. Los permisos los comprueba la API.'}</p>
            </Card>
          </section>
        ) : tab === 'catalogo' ? (
          <PublicCatalog onApply={(course) => navigateAccess({ view: 'inscripcion', callId: course.id })} />
        ) : null}
      </div>
    </main>
  )
}
