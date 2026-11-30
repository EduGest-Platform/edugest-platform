import type { PublicAccessView } from './PublicAccessNavigation'

export type PublicAccessLocation = { view: PublicAccessView; callId?: string }

export function readPublicAccess(search: string): PublicAccessLocation {
  const params = new URLSearchParams(search)
  switch (params.get('vista')) {
    case 'catalogo':
      return { view: 'catalogo' }
    case 'estado':
      return { view: 'estado' }
    case 'inscripcion':
      return { view: 'inscripcion', callId: params.get('convocatoria') || undefined }
    default:
      return { view: 'login' }
  }
}

export function publicAccessUrl(currentUrl: string, { view, callId }: PublicAccessLocation): URL {
  const url = new URL(currentUrl)
  if (view === 'login') url.searchParams.delete('vista')
  else url.searchParams.set('vista', view)
  if (view === 'inscripcion' && callId) url.searchParams.set('convocatoria', callId)
  else url.searchParams.delete('convocatoria')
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
