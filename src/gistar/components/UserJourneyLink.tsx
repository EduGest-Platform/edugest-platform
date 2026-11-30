import { Route } from 'lucide-react'
import { useLanguage, useTranslation } from './AppearanceControls'

export function UserJourneyLink({ className = 'text-ink hover:bg-mist' }: { className?: string }) {
  const language = useLanguage()
  const t = useTranslation()
  return (
    <a href={`${import.meta.env.BASE_URL}user-journey.html`} hrefLang="es" target="_blank" rel="noopener noreferrer"
      lang={language} aria-label={t('Recorrido de usuario (abre en otra pestaña)', 'User journey (opens in a new tab)')}
      className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium underline underline-offset-4 ${className}`}>
      <Route className="size-4" aria-hidden />
      {t('Recorrido de usuario', 'User journey')}
    </a>
  )
}
