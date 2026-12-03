import type { ReactNode } from 'react'
import { AppearanceControls, type AppearancePreferences } from './AppearanceControls'
import { PublicAccessNavigation, type PublicAccessView } from './PublicAccessNavigation'
import { PublicBrand } from './PublicBrand'

/**
 * The shared public header places appearance controls above the menu in both visual and keyboard order.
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
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <PublicBrand language={language} compactOnMobile />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {actions}
          <AppearanceControls {...appearance} />
        </div>
        {view && onNavigate && (
          <div className="w-full">
            <PublicAccessNavigation language={language} view={view} onNavigate={onNavigate} />
          </div>
        )}
      </div>
    </header>
  )
}
