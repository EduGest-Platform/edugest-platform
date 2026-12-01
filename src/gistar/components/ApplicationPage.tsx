import { useEffect } from 'react'
import { LayoutDashboard } from 'lucide-react'
import { InscriptionForm } from '../views/api/InscriptionForm'
import { Button } from '../ui'
import type { AppearancePreferences } from './AppearanceControls'
import { StandalonePageHeader } from './StandalonePageHeader'

/**
 * Standalone application page (KAN-42): outside the dashboard and outside the login card, with its own address
 * (`?vista=inscripcion`, optionally `&convocatoria=<id>`). It depends on the platform for the courses, the course test
 * and saving the application, and links back to the public pages or the person's own panel.
 */
export function ApplicationPage({ appearance, callId, signedIn, onPanel, onCheckStatus }: {
  appearance: AppearancePreferences
  callId?: string
  signedIn: boolean
  onPanel: () => void
  onCheckStatus: (statusKey?: string) => void
}) {
  const en = appearance.language === 'en'
  const t = (es: string, english: string) => (en ? english : es)

  useEffect(() => {
    document.title = en ? 'Course application · EduGest' : 'Solicitud de plaza · EduGest'
  }, [en])

  useEffect(() => {
    // A course chosen in the catalogue goes straight to the first question.
    if (callId) document.getElementById('ins-name')?.focus()
  }, [callId])

  return (
    <div className="min-h-screen bg-canvas">
      <StandalonePageHeader appearance={appearance} navLabel={t('Salir de la solicitud', 'Leave the application')}
        publicView={signedIn ? undefined : 'inscripcion'}>
        {signedIn && (
          <Button variant="ghost" onClick={onPanel}>
            <LayoutDashboard className="size-4" aria-hidden /> {t('Volver a mi panel', 'Back to my panel')}
          </Button>
        )}
      </StandalonePageHeader>
      <main lang={appearance.language} className="mx-auto grid max-w-4xl gap-5 px-4 py-8">
        <div className="grid gap-1">
          <h1 className="text-2xl font-bold text-ink">{t('Solicitud de plaza', 'Course application')}</h1>
          <p className="text-sm text-muted">
            {t('Elige tu formación, cuéntanos sobre ti y haz una prueba corta. Enviar la solicitud no garantiza la admisión: la decide el equipo de la Fundación.',
              'Choose your course, tell us about yourself and take a short check. Applying does not guarantee admission: the Foundation team decides.')}
          </p>
        </div>
        <section aria-label={t('Formulario de solicitud', 'Application form')} className="rounded-2xl border border-line bg-white p-4 sm:p-6">
          <InscriptionForm key={callId ?? 'general'} initialCallId={callId} onViewApplications={onCheckStatus} />
        </section>
        {!signedIn && (
          <p className="text-sm text-muted">
            {t('¿Ya enviaste una solicitud?', 'Already applied?')}{' '}
            <button type="button" className="font-semibold text-blue underline" onClick={() => onCheckStatus()}>
              {t('Consulta su estado', 'Check its status')}
            </button>{' '}
            {t('con tu código y tu correo.', 'with your code and your email.')}
          </p>
        )}
      </main>
    </div>
  )
}
