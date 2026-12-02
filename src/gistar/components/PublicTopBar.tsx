import type { ReactNode } from 'react'
import { AppearanceControls, type AppearancePreferences } from './AppearanceControls'
import { PublicAccessNavigation, type PublicAccessView } from './PublicAccessNavigation'
import { PublicBrand } from './PublicBrand'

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
  return (
    <header lang={language} className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <PublicBrand language={language} compactOnMobile />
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
