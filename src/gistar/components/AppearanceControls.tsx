import { createContext, useContext, useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { setCurrentLanguage } from '../i18n'

export type Language = 'es' | 'en'
export type Theme = 'light' | 'dark'

export const LanguageContext = createContext<Language>('es')

export function useLanguage() {
  return useContext(LanguageContext)
}

export function useTranslation() {
  return useLanguage() === 'en' ? english : spanish
}

function english(_es: string, en: string) { return en }
function spanish(es: string, _en: string) { return es }

export function useAppearance() {
  const [language, setLanguage] = useState<Language>(() => {
    try { return localStorage.getItem('edugest.language') === 'en' ? 'en' : 'es' } catch { return 'es' }
  })
  const [theme, setTheme] = useState<Theme>('light')
  // Logic files read the language through `tr()`; set it before the children render.
  setCurrentLanguage(language)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    // Untranslated screens still inherit Spanish. Localized regions declare their own language.
    document.documentElement.lang = 'es'
  }, [])

  useEffect(() => {
    try { localStorage.setItem('edugest.language', language) } catch { /* Storage can be unavailable. */ }
  }, [language])

  return { language, setLanguage, theme, setTheme }
}

export type AppearancePreferences = ReturnType<typeof useAppearance>

const controlClass = 'inline-grid cursor-pointer place-items-center rounded-md text-xs font-bold text-heading hover:bg-mist aria-pressed:bg-action-primary aria-pressed:text-action-solid-text'

export function AppearanceControls({ language, setLanguage, theme, setTheme }: AppearancePreferences) {
  const en = language === 'en'
  const dark = theme === 'dark'
  const themeLabel = en ? 'Night mode' : 'Modo noche'
  return (
    <section aria-label={en ? 'Appearance preferences' : 'Preferencias de apariencia'} lang={language}
      className="inline-flex shrink-0 items-center gap-1">
      <div role="group" aria-label={en ? 'Language' : 'Idioma'} className="inline-flex gap-0.5 rounded-lg border border-control-line bg-surface p-0.5">
        <button type="button" lang="es" title="Español" aria-pressed={!en} onClick={() => setLanguage('es')} className={`${controlClass} size-8`}>ES</button>
        <button type="button" lang="en" title="English" aria-pressed={en} onClick={() => setLanguage('en')} className={`${controlClass} size-8`}>EN</button>
      </div>
      <button type="button" aria-label={themeLabel} title={themeLabel} aria-pressed={dark}
        onClick={() => setTheme(dark ? 'light' : 'dark')}
        className={`${controlClass} size-9 border border-control-line bg-surface`}>
        {dark ? <Moon size={16} aria-hidden /> : <Sun size={16} aria-hidden />}
      </button>
    </section>
  )
}
