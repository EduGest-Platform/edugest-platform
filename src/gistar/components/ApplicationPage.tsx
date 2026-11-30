import { useEffect } from 'react'
import { ArrowLeft, LayoutDashboard, LogIn } from 'lucide-react'
import { InscriptionForm } from '../views/api/InscriptionForm'
import { Button } from '../ui'
import { StandalonePageHeader } from './StandalonePageHeader'

/**
 * Standalone application page (KAN-42): outside the dashboard and outside the login card, with its own address
 * (`?vista=inscripcion`, optionally `&convocatoria=<id>`). It depends on the platform for the courses, the course test
 * and saving the application, and links back to the catalogue, the sign-in page or the person's own panel.
 */
export function ApplicationPage({ callId, signedIn, onCatalogue, onSignIn, onPanel, onMyApplication, onCheckStatus }: {
  callId?: string
  signedIn: boolean
  onCatalogue: () => void
  onSignIn: () => void
  onPanel: () => void
  onMyApplication: () => void
  onCheckStatus: () => void
}) {
  useEffect(() => {
    document.title = 'Solicitud de plaza · EduGest'
    // A course chosen in the catalogue goes straight to the first question.
    if (callId) document.getElementById('ins-name')?.focus()
  }, [callId])

  return (
    <div className="min-h-screen bg-canvas">
      <StandalonePageHeader navLabel="Salir de la solicitud">
        {!signedIn && (
          <Button variant="ghost" onClick={onCatalogue}>
            <ArrowLeft className="size-4" aria-hidden /> Volver al catálogo
          </Button>
        )}
        {signedIn ? (
          <Button variant="ghost" onClick={onPanel}>
            <LayoutDashboard className="size-4" aria-hidden /> Volver a mi panel
          </Button>
        ) : (
          <Button variant="ghost" onClick={onSignIn}>
            <LogIn className="size-4" aria-hidden /> Iniciar sesión
          </Button>
        )}
      </StandalonePageHeader>
      <main className="mx-auto grid max-w-4xl gap-5 px-4 py-8">
        <div className="grid gap-1">
          <h1 className="text-2xl font-bold text-ink">Solicitud de plaza</h1>
          <p className="text-sm text-muted">
            Elige tu formación, cuéntanos sobre ti y haz una prueba corta. Enviar la solicitud no garantiza la admisión: la decide
            el equipo de la Fundación.
          </p>
        </div>
        <section aria-label="Formulario de solicitud" className="rounded-2xl border border-line bg-white p-4 sm:p-6">
          <InscriptionForm key={callId ?? 'general'} initialCallId={callId} onViewApplications={signedIn ? onMyApplication : onCheckStatus} />
        </section>
        {!signedIn && (
          <p className="text-sm text-muted">
            ¿Ya enviaste una solicitud? <button type="button" className="font-semibold text-blue underline" onClick={onCheckStatus}>Consulta su
            estado</button> con tu código y tu correo.
          </p>
        )}
      </main>
    </div>
  )
}
