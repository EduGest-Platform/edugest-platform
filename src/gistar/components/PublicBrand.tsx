import { SyntheticBadge } from '../ui'
import type { Language } from './AppearanceControls'

/** The EduGest mark used by every public page, so the sign-in, catalogue, form and status pages look the same. */
export function PublicBrand({ language, compactOnMobile = false }: { language: Language; compactOnMobile?: boolean }) {
  const en = language === 'en'
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <span className="flex size-9 items-center justify-center rounded-lg bg-navy text-gold">
        <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
          <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />
        </svg>
      </span>
      <span className={`${compactOnMobile ? 'text-xl' : 'text-2xl'} font-extrabold tracking-tight text-heading`}>EduGest</span>
      <span lang={language}>
        {compactOnMobile && <span className="sm:hidden"><SyntheticBadge label="DEMO" /></span>}
        <span className={compactOnMobile ? 'hidden sm:inline' : undefined}>
          <SyntheticBadge label={en ? 'DEMO · Synthetic data' : 'DEMO · Datos sintéticos'} />
        </span>
      </span>
    </span>
  )
}
