import { BookOpen } from 'lucide-react'
import { useLanguage, useTranslation } from './AppearanceControls'

const LOOKS = {
  /** A button-like link with an underline, for the login screen and the mobile header. */
  standard: 'gap-2 rounded-lg px-3 py-2 text-sm font-medium underline underline-offset-4',
  /** Underlined text for the sidebar footer next to the version notes. */
  quiet: 'gap-1.5 rounded py-1 text-xs underline underline-offset-2',
  /** Just the book icon, for the crowded phone bar; the name stays in aria-label. */
  icon: 'rounded-lg p-2',
}

export function UserManualLink({ className = 'text-ink hover:bg-mist', look = 'standard' }: { className?: string; look?: keyof typeof LOOKS }) {
  const language = useLanguage()
  const t = useTranslation()
  return (
    <a href={`${import.meta.env.BASE_URL}user-manual.html`} hrefLang="es" target="_blank" rel="noopener noreferrer"
      lang={language} aria-label={t('Manual de usuario (abre en otra pestaña)', 'User manual (opens in a new tab)')} title={look === 'icon' ? t('Manual de usuario', 'User manual') : undefined}
      className={`inline-flex items-center ${LOOKS[look]} ${className}`}>
      <BookOpen className={look === 'quiet' ? 'size-3.5' : 'size-4'} aria-hidden />
      {look !== 'icon' && t('Manual de usuario', 'User manual')}
    </a>
  )
}
