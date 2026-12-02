import type { ReactNode } from 'react'
import type { AppearancePreferences } from './AppearanceControls'
import type { PublicAccessView } from './PublicAccessNavigation'
import { goToPublicAccess } from './publicAccessLocation'
import { PublicTopBar } from './PublicTopBar'

/**
 * Header of the pages that live outside the dashboard (application form, application status): the same navigation bar
 * as the rest of the public area, with the page's own actions. Signed-in people get no public menu.
 */
export function StandalonePageHeader({ appearance, navLabel, publicView, children }: {
  appearance: AppearancePreferences
  navLabel: string
  /** The public menu item of this page; leave it out for signed-in people. */
  publicView?: PublicAccessView
  children?: ReactNode
}) {
  return (
    <PublicTopBar appearance={appearance} view={publicView} onNavigate={(view) => goToPublicAccess({ view })}
      actions={children && <nav aria-label={navLabel} className="flex flex-wrap gap-2">{children}</nav>} />
  )
}
