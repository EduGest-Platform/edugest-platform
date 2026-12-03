import { BookOpen } from 'lucide-react'
import { useLanguage, useTranslation } from './AppearanceControls'

const LOOKS = {
  /** A button-like link with an underline, for the login screen and the mobile header. */
  standard: 'gap-2 rounded-lg px-3 py-2 text-sm font-medium underline underline-offset-4',
  /** Quiet text with no underline, for the sidebar footer next to the version notes. */
  quiet: 'gap-1.5 rounded text-xs hover:underline',
}

export function UserManualLink({ className = 'text-ink hover:bg-mist', look = 'standard' }: { className?: string; look?: keyof typeof LOOKS }) {
  const language = useLanguage()
  const t = useTranslation()
  return (
    <a href={`${import.meta.env.BASE_URL}user-manual.html`} hrefLang="es" target="_blank" rel="noopener noreferrer"
      lang={language} aria-label={t('Manual de usuario (abre en otra pestaña)', 'User manual (opens in a new tab)')}
      className={`inline-flex items-center ${LOOKS[look]} ${className}`}>
      <BookOpen className={look === 'quiet' ? 'size-3.5' : 'size-4'} aria-hidden />
      {t('Manual de usuario', 'User manual')}
    </a>
  )
}
