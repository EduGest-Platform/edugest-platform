import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type ReactNode, type TouchEvent } from 'react'

export type StatsPage = { id: string; title: string; content: ReactNode }

/**
 * All the statistics of a dashboard in one card, one chart per page. Arrows, the page dots, the keyboard (← →) and a
 * swipe on touch screens flip between pages. Only the page on screen can be reached with Tab or read aloud.
 */
export function StatsCarousel({ pages, english }: { pages: StatsPage[]; english: boolean }) {
  const [index, setIndex] = useState(0)
  /** Which way the last flip went, so the new page slides in from that side. */
  const [direction, setDirection] = useState<'next' | 'previous'>('next')
  const touchStart = useRef<number | null>(null)
  if (!pages.length) return null
  const current = Math.min(index, pages.length - 1)
  const go = (next: number) => {
    setDirection(next < current ? 'previous' : 'next')
    setIndex((next + pages.length) % pages.length)
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'ArrowRight') { event.preventDefault(); go(current + 1) }
    if (event.key === 'ArrowLeft') { event.preventDefault(); go(current - 1) }
  }
  function onTouchEnd(event: TouchEvent<HTMLElement>) {
    if (touchStart.current === null) return
    const moved = event.changedTouches[0].clientX - touchStart.current
    if (Math.abs(moved) > 50) go(current + (moved < 0 ? 1 : -1))
    touchStart.current = null
  }

  const arrow = 'flex size-11 shrink-0 items-center justify-center rounded-full bg-action-quiet text-action-quiet-text shadow-sm hover:bg-action-quiet-hover'
  return (
    <section data-tour="dash-chart" aria-roledescription={english ? 'carousel' : 'carrusel'} aria-labelledby="stats-title"
      onKeyDown={onKeyDown} className="rounded-2xl border border-line bg-white p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="stats-title" className="text-base font-bold text-heading">{english ? 'Statistics' : 'Estadísticas'}</h2>
          <p className="text-xs text-muted" aria-live="polite">
            {english ? `Page ${current + 1} of ${pages.length}` : `Página ${current + 1} de ${pages.length}`}
          </p>
        </div>
 </header>

      <div className="mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:gap-4">
      <button type="button" onClick={() => go(current - 1)} className={arrow} aria-label={english ? 'Previous page' : 'Página anterior'}>
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      <div className="min-w-0 overflow-hidden" onTouchStart={(event) => { touchStart.current = event.touches[0].clientX }} onTouchEnd={onTouchEnd}>
        {/* Only the page on screen is drawn, so the card is as tall as that chart and no taller. */}
        <div key={pages[current].id} role="group" aria-roledescription={english ? 'page' : 'página'}
          aria-label={`${current + 1} / ${pages.length}: ${pages[current].title}`}
          className={`px-0.5 [&>section]:border-0 [&>section]:p-0 [&>section]:shadow-none ${direction === 'next' ? 'motion-safe:animate-[stats-from-right_320ms_ease-out]' : 'motion-safe:animate-[stats-from-left_320ms_ease-out]'}`}>
          {pages[current].content}
        </div>
      </div>
      <button type="button" onClick={() => go(current + 1)} className={arrow} aria-label={english ? 'Next page' : 'Página siguiente'}>
        <ChevronRight className="size-5" aria-hidden />
      </button>
      </div>

      <nav aria-label={english ? 'Statistics pages' : 'Páginas de estadísticas'} className="mt-5 flex flex-wrap justify-center gap-1.5">
        {pages.map((page, position) => (
          <button key={page.id} type="button" onClick={() => go(position)} title={page.title}
            aria-label={`${position + 1}: ${page.title}`} aria-current={position === current ? 'true' : undefined}
            className="flex h-6 items-center px-0.5">
            <span className={`block h-2 rounded-full motion-safe:transition-all motion-safe:duration-300 ${position === current ? 'w-6 bg-blue' : 'w-2 bg-line hover:bg-blue/50'}`} />
          </button>
        ))}
      </nav>
    </section>
  )
}
