import { useEffect } from 'react'
import { ArrowLeft, LayoutDashboard, LogIn } from 'lucide-react'
import { InscriptionForm } from '../views/api/InscriptionForm'
import { Button } from '../ui'

/**
 * Standalone application page (KAN-42): outside the dashboard and outside the login card, with its own address
 * (`?vista=inscripcion`, optionally `&convocatoria=<id>`). It depends on the platform for the courses, the course test
 * and saving the application, and links back to the catalogue, the sign-in page or the person's own panel.
 */
export function ApplicationPage({ callId, signedIn, onCatalogue, onSignIn, onPanel, onMyApplication }: {
  callId?: string
  signedIn: boolean
  onCatalogue: () => void
  onSignIn: () => void
  onPanel: () => void
  onMyApplication: () => void
}) {
  useEffect(() => {
    document.title = 'Solicitud de plaza · EduGest'
    // A course chosen in the catalogue goes straight to the first question.
    if (callId) document.getElementById('ins-name')?.focus()
  }, [callId])

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <span className="flex items-center gap-2.5 font-semibold text-ink">
            <span className="flex size-9 items-center justify-center rounded-lg bg-navy text-gold">
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
                <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />
              </svg>
            </span>
            EduGest
          </span>
          <nav aria-label="Salir de la solicitud" className="flex flex-wrap gap-2">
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
          </nav>
        </div>
      </header>
      <main className="mx-auto grid max-w-4xl gap-5 px-4 py-8">
        <div className="grid gap-1">
          <h1 className="text-2xl font-bold text-ink">Solicitud de plaza</h1>
          <p className="text-sm text-muted">
            Elige tu formación, cuéntanos sobre ti y haz una prueba corta. Enviar la solicitud no garantiza la admisión: la decide
            el equipo de la Fundación.
          </p>
        </div>
        <section aria-label="Formulario de solicitud" className="rounded-2xl border border-line bg-white p-4 sm:p-6">
          <InscriptionForm key={callId ?? 'general'} initialCallId={callId} onViewApplications={signedIn ? onMyApplication : undefined} />
        </section>
        {!signedIn && (
          <p className="text-sm text-muted">
            ¿Ya tienes cuenta? <button type="button" className="font-semibold text-blue underline" onClick={onSignIn}>Inicia sesión</button> para
            ver el estado de tus solicitudes.
          </p>
        )}
      </main>
    </div>
  )
}
