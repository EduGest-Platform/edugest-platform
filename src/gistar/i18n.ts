/**
 * The language picked with the ES/EN switch, for plain logic files that cannot use React hooks.
 * `useAppearance` keeps it up to date while it renders, so texts built during a render follow the switch.
 * Components should keep using `useTranslation()`.
 */
import type { Language } from './components/AppearanceControls'

let current: Language = readSaved()

function readSaved(): Language {
  try { return globalThis.localStorage?.getItem('edugest.language') === 'en' ? 'en' : 'es' } catch { return 'es' }
}

export function setCurrentLanguage(language: Language) {
  current = language
}

export function currentLanguage(): Language {
  return current
}

/** Picks the Spanish or English text for the current language. */
export function tr(es: string, en: string): string {
  return current === 'en' ? en : es
}

type Pair = readonly [es: string, en: string]

/**
 * A record of fixed texts that answers in the current language each time it is read.
 * Lets constant tables (labels, column titles) stay constants and still follow the switch.
 */
export function localizedRecord<K extends string>(texts: Record<K, Pair>): Record<K, string> {
  const out = {} as Record<K, string>
  for (const key of Object.keys(texts) as K[]) {
    Object.defineProperty(out, key, { enumerable: true, get: () => tr(texts[key][0], texts[key][1]) })
  }
  return out
}

/** Same as `localizedRecord`, for one object that mixes fixed values (like an id) with texts. */
export function withTexts<F extends object, K extends string>(fixed: F, texts: Record<K, Pair>): F & Record<K, string> {
  return Object.assign(localizedRecord(texts), fixed) as F & Record<K, string>
}
