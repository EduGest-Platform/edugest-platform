// Public area: a landing page, then one entry per need, so applying, following an application and signing in are
// separate paths. «Iniciar sesión» asks first whether you are on the team or a student.
const accessViews = [
  { id: 'inicio', es: 'Inicio', en: 'Home' },
  { id: 'catalogo', es: 'Ver formaciones', en: 'Browse courses' },
  { id: 'inscripcion', es: 'Quiero inscribirme', en: 'Apply for a course' },
  { id: 'estado', es: 'Consultar mi solicitud', en: 'Check my application' },
  { id: 'login', es: 'Iniciar sesión', en: 'Sign in' },
] as const

export type PublicAccessView = (typeof accessViews)[number]['id']

export function PublicAccessNavigation({ view, onNavigate, language = 'es' }: {
  view: PublicAccessView
  language?: 'es' | 'en'
  onNavigate: (view: PublicAccessView) => void
}) {
  return (
    <nav lang={language} aria-label={language === 'en' ? 'Public access' : 'Acceso público'} className="flex flex-wrap gap-2">
      {accessViews.map(({ id, es, en }) => (
        <button
          key={id}
          type="button"
          aria-current={view === id ? 'page' : undefined}
          onClick={() => onNavigate(id)}
          className={`min-h-10 rounded-lg border px-3 text-sm font-semibold transition-colors ${
            view === id ? 'border-blue bg-action-primary text-action-solid-text' : 'border-control-line bg-white text-heading hover:bg-mist'
          }`}
        >
          {language === 'en' ? en : es}
        </button>
      ))}
    </nav>
  )
}
