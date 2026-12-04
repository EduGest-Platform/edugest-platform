import { useEffect, useRef } from 'react'
import { LogOut } from 'lucide-react'
import { CalendarUnavailable } from '../views/api/ApiCalendar'
import { OwnApplications, PrivateLinkStatus } from '../views/api/ApplicantStatusSections'
import { Button } from '../ui'
import type { AppearancePreferences } from './AppearanceControls'
import { StandalonePageHeader } from './StandalonePageHeader'

/**
 * KAN-42: the applicant's read-only status page, outside the dashboard.
 * Signed-in applicants see their own applications; anyone else opens one with a private link (code + email).
 */
export function ApplicantStatusPage({ appearance, signedIn, displayName, onApply, onSignOut }: {
  appearance: AppearancePreferences
  signedIn: boolean
  displayName?: string
  onApply: () => void
  onSignOut: () => void
}) {
  const en = appearance.language === 'en'
  const t = (es: string, english: string) => (en ? english : es)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  useEffect(() => {
    document.title = en ? 'Your application status · EduGest' : 'Estado de tu solicitud · EduGest'
  }, [en])

  const greeting = signedIn && displayName ? t(`Hola, ${displayName}. `, `Hello, ${displayName}. `) : ''

  return (
    <div className="min-h-screen bg-canvas">
      <StandalonePageHeader appearance={appearance} navLabel={t('Salir de la consulta', 'Leave the status page')}
        publicView={signedIn ? undefined : 'estado'}>
        {signedIn && (
          <Button variant="ghost" onClick={onSignOut} aria-label={t('Cerrar sesión', 'Sign out')}>
            <LogOut className="size-4" aria-hidden /> {t('Cerrar sesión', 'Sign out')}
          </Button>
        )}
      </StandalonePageHeader>
      <main lang={appearance.language} className="mx-auto grid max-w-4xl gap-5 px-4 py-8">
        <div className="grid gap-1">
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-ink outline-none">
            {t('Estado de tu solicitud', 'Your application status')}
          </h1>
          <p className="text-sm text-muted">
            {greeting}
            {t('Aquí ves en qué paso está tu solicitud. Es una página solo de consulta: no hace falta que hagas nada más.',
              'Here you can see which step your application is at. This page is read-only: you do not need to do anything else.')}
          </p>
        </div>
        {signedIn ? <>
          <details className="rounded-xl border border-line bg-white p-3">
            <summary className="cursor-pointer rounded font-semibold">{t('Calendario', 'Calendar')}</summary>
            <div className="mt-3"><CalendarUnavailable /></div>
          </details>
          <OwnApplications onApply={onApply} />
        </> : <PrivateLinkStatus />}
      </main>
    </div>
  )
}
