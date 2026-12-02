import type { ReactNode } from 'react'
import { SyntheticBadge } from '../ui'
import { AppearanceControls, type AppearancePreferences } from './AppearanceControls'
import { PublicAccessNavigation, type PublicAccessView } from './PublicAccessNavigation'

/**
 * The one navigation bar of the public area: brand and DEMO label on the left, the public menu in the middle, language
 * and night mode on the right. Every public page uses it, so moving between them never changes the header.
 */
export function PublicTopBar({ appearance, view, onNavigate, actions }: {
  appearance: AppearancePreferences
  /** The page's own item in the public menu; leave it out when no menu applies (signed-in people). */
  view?: PublicAccessView
  onNavigate?: (view: PublicAccessView) => void
  /** Extra page actions, after the menu (for example «Volver a mi panel»). */
  actions?: ReactNode
}) {
  const { language } = appearance
  const en = language === 'en'
  return (
    <header lang={language} className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <span className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-navy text-gold">
            <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
              <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />
            </svg>
          </span>
          <span className="text-xl font-extrabold tracking-tight text-heading">EduGest</span>
          {/* Short on phones so the language and night-mode controls stay on the same row as the brand. */}
          <span className="sm:hidden"><SyntheticBadge label="DEMO" /></span>
          <span className="hidden sm:inline"><SyntheticBadge label={en ? 'DEMO · Synthetic data' : 'DEMO · Datos sintéticos'} /></span>
        </span>
        {/* On narrow screens the menu takes its own row under the brand and the controls. */}
        <div className="order-last w-full lg:order-none lg:w-auto lg:flex-1">
          {view && onNavigate && <PublicAccessNavigation language={language} view={view} onNavigate={onNavigate} />}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {actions}
          <AppearanceControls {...appearance} />
        </div>
      </div>
    </header>
  )
}
