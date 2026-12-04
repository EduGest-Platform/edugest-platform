import type { PublicAccessView } from './PublicAccessNavigation'

/** Who is signing in: the Somos F5 team or students and applicants. Each sees only its own demo accounts. */
export type SignInProfile = 'equipo' | 'alumnado'

export type PublicAccessLocation = { view: PublicAccessView; callId?: string; profile?: SignInProfile }

export function readPublicAccess(search: string): PublicAccessLocation {
  const params = new URLSearchParams(search)
  switch (params.get('vista')) {
    case 'catalogo':
      return { view: 'catalogo' }
    case 'estado':
      return { view: 'estado' }
    case 'inscripcion':
      return { view: 'inscripcion', callId: params.get('convocatoria') || undefined }
    case 'acceso':
      return { view: 'login', profile: params.get('perfil') === 'alumnado' ? 'alumnado' : 'equipo' }
    default:
      return { view: 'inicio' }
  }
}

export function publicAccessUrl(currentUrl: string, { view, callId, profile }: PublicAccessLocation): URL {
  const url = new URL(currentUrl)
  if (view === 'inicio') url.searchParams.delete('vista')
  else url.searchParams.set('vista', view === 'login' ? 'acceso' : view)
  if (view === 'inscripcion' && callId) url.searchParams.set('convocatoria', callId)
  else url.searchParams.delete('convocatoria')
  if (view === 'login' && profile === 'alumnado') url.searchParams.set('perfil', 'alumnado')
  else url.searchParams.delete('perfil')
  // The private status key lives in the fragment of the status page only; leaving it drops the key.
  if (view !== 'estado') url.hash = ''
  return url
}

/**
 * Moves to a public view and tells every listener (the login screen and the shell) through the same «popstate» event
 * the browser sends for Back and Forward, so the standalone application page opens from anywhere in the app.
 */
export function goToPublicAccess(next: PublicAccessLocation): void {
  const url = publicAccessUrl(window.location.href, next)
  if (url.href !== window.location.href) window.history.pushState(null, '', url)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
