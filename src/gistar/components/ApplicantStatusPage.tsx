import { useEffect, useRef } from 'react'
import { ArrowLeft, LogOut } from 'lucide-react'
import { OwnApplications, PrivateLinkStatus } from '../views/api/ApplicantStatusSections'
import { Button } from '../ui'
import { StandalonePageHeader } from './StandalonePageHeader'

/**
 * KAN-42: the applicant's only page after applying. Read-only, outside the dashboard, with no menu.
 * Signed-in applicants see their own applications; anyone else opens one with a private link (code + email).
 */
export function ApplicantStatusPage({ signedIn, displayName, onHome, onApply, onSignOut }: {
  signedIn: boolean
  displayName?: string
  onHome: () => void
  onApply: () => void
  onSignOut: () => void
}) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    document.title = 'Estado de tu solicitud · EduGest'
    headingRef.current?.focus()
  }, [])

  return (
    <div className="min-h-screen bg-canvas">
      <StandalonePageHeader navLabel="Salir de la consulta">
        {signedIn ? (
          <Button variant="ghost" onClick={onSignOut} aria-label="Cerrar sesión">
            <LogOut className="size-4" aria-hidden /> Cerrar sesión
          </Button>
        ) : (
          <Button variant="ghost" onClick={onHome}>
            <ArrowLeft className="size-4" aria-hidden /> Volver al inicio
          </Button>
        )}
      </StandalonePageHeader>
      <main className="mx-auto grid max-w-4xl gap-5 px-4 py-8">
        <div className="grid gap-1">
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-ink outline-none">Estado de tu solicitud</h1>
          <p className="text-sm text-muted">
            {signedIn && displayName ? `Hola, ${displayName}. ` : ''}Aquí ves en qué paso está tu solicitud. Es una página solo
            de consulta: no hace falta que hagas nada más.
          </p>
        </div>
        {signedIn ? <OwnApplications onApply={onApply} /> : <PrivateLinkStatus />}
      </main>
    </div>
  )
}
