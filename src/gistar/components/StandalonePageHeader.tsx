import type { ReactNode } from 'react'

/** Header of the pages that live outside the dashboard (application form, application status). */
export function StandalonePageHeader({ navLabel, children }: { navLabel: string; children: ReactNode }) {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <span className="flex items-center gap-2.5 font-semibold text-ink">
          <span className="flex size-9 items-center justify-center rounded-lg bg-navy text-gold">
            <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
              <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />
            </svg>
          </span>
          EduGest
        </span>
        <nav aria-label={navLabel} className="flex flex-wrap gap-2">
          {children}
        </nav>
      </div>
    </header>
  )
}
