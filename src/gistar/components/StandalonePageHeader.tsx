import type { ReactNode } from 'react'
import { AppearanceControls, type AppearancePreferences } from './AppearanceControls'
import { PublicBrand } from './PublicBrand'
import { PublicAccessNavigation, type PublicAccessView } from './PublicAccessNavigation'
import { goToPublicAccess } from './publicAccessLocation'

/**
 * Header of the pages that live outside the dashboard (application form, application status): brand, language and
 * night mode, the page's own actions, and, for people who are not signed in, the same public menu as the sign-in page.
 */
export function StandalonePageHeader({ appearance, navLabel, publicView, children }: {
  appearance: AppearancePreferences
  navLabel: string
  /** The public menu item of this page; leave it out for signed-in people. */
  publicView?: PublicAccessView
  children?: ReactNode
}) {
  return (
    <header className="border-b border-line bg-white" lang={appearance.language}>
      <div className="mx-auto grid max-w-4xl gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PublicBrand language={appearance.language} />
          <div className="flex flex-wrap items-center gap-2">
            <AppearanceControls {...appearance} />
            {children && <nav aria-label={navLabel} className="flex flex-wrap gap-2">{children}</nav>}
          </div>
        </div>
        {publicView && (
          <PublicAccessNavigation language={appearance.language} view={publicView} onNavigate={(view) => goToPublicAccess({ view })} />
        )}
      </div>
    </header>
  )
}
