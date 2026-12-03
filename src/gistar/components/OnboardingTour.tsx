import { ArrowLeft, ArrowRight, PartyPopper, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { VIEWS } from '../config'
import { EN_MENU } from '../navigationLabels'
import { placeCard, type Rect, type TourStep } from '../onboarding'
import type { View } from '../types'

const PADDING = 6
const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** The element a step points at, only if it is actually on screen (hidden menus and missing widgets are skipped). */
function findTarget(step: TourStep | undefined): HTMLElement | null {
  if (!step?.target) return null
  return Array.from(document.querySelectorAll<HTMLElement>(step.target)).find(element => {
    const box = element.getBoundingClientRect()
    return box.width > 0 && box.height > 0
  }) ?? null
}

const isShown = (step: TourStep) => !step.target || !!findTarget(step)

function rectOf(element: HTMLElement | null): Rect | null {
  if (!element) return null
  const box = element.getBoundingClientRect()
  return { top: box.top, left: box.left, width: box.width, height: box.height }
}

const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height)

/**
 * First-sign-in guided tour. A pointer glides to each part of the screen, the page scrolls it into view, a spotlight
 * dims the rest and a card explains what it is for. Keyboard: arrows move, Escape closes. With reduced motion nothing
 * glides or scrolls smoothly.
 */
export function OnboardingTour({ steps, english, onClose }: { steps: TourStep[]; english: boolean; onClose: () => void }) {
  const t = (text: { es: string; en: string }) => (english ? text.en : text.es)
  const [visible] = useState(() => steps.filter(isShown))
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [arrived, setArrived] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const reduced = prefersReducedMotion()
  const step = visible[index]
  const last = index === visible.length - 1

  // Bring the element into view, then follow it while the page settles (smooth scroll, sticky menus, resizing).
  useLayoutEffect(() => {
    const element = findTarget(step)
    element?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
    setArrived(false)
    let frame = 0
    let current: Rect | null = null
    const follow = () => {
      const next = rectOf(findTarget(step))
      if (!sameRect(current, next)) { current = next; setRect(next) }
      frame = requestAnimationFrame(follow)
    }
    follow()
    const landed = window.setTimeout(() => setArrived(true), reduced ? 0 : 750)
    heading.current?.focus()
    return () => { cancelAnimationFrame(frame); window.clearTimeout(landed) }
  }, [step, reduced])

  // Nothing of this guide is on screen any more: close it rather than leave an empty overlay.
  useEffect(() => { if (!visible.length) onClose() }, [visible.length, onClose])

  const go = useCallback((next: number) => setIndex(Math.min(Math.max(0, next), visible.length - 1)), [visible.length])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); onClose() }
    else if (event.key === 'ArrowRight') { event.preventDefault(); if (last) onClose(); else go(index + 1) }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); go(index - 1) }
    else if (event.key === 'Tab') trapFocus(event)
  }

  function trapFocus(event: KeyboardEvent<HTMLDivElement>) {
    const focusable = card.current?.querySelectorAll<HTMLElement>('button:not([disabled])')
    if (!focusable?.length) return
    const first = focusable[0]
    const end = focusable[focusable.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === heading.current)) { event.preventDefault(); end.focus() }
    else if (!event.shiftKey && document.activeElement === end) { event.preventDefault(); first.focus() }
  }

  if (!step) return null
  const placement = placeCard(rect, { width: window.innerWidth, height: window.innerHeight })
  const view = step.view ?? (step.id.startsWith('nav-') ? (step.id.slice(4) as View) : null)
  const Icon = view ? VIEWS[view].icon : step.id === 'done' ? PartyPopper : Sparkles
  const pointer = rect
    ? { top: rect.top + rect.height / 2, left: rect.left + Math.min(rect.width - 16, 34) }
    : { top: window.innerHeight / 2 + 60, left: window.innerWidth / 2 + 120 }
  const glide = reduced ? '' : 'transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]'

  const cardPosition =
    placement.mode === 'float' ? { top: placement.top, left: placement.left } : undefined
  const cardLayout =
    placement.mode === 'centre' ? 'left-1/2 top-1/2 w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2'
      : placement.mode === 'sheet' ? 'inset-x-3 bottom-3'
        : 'w-[360px]'

  return (
    <div className="fixed inset-0 z-[60]" lang={english ? 'en' : 'es'} onKeyDown={onKeyDown}>
      {/* Blocks the page while the tour runs; clicking outside the card does nothing, so nobody skips it by accident. */}
      <div className={`absolute inset-0 ${rect ? '' : 'bg-[rgb(10_20_40/0.62)]'}`} aria-hidden />
      {rect && (
        <div aria-hidden className={`pointer-events-none absolute rounded-2xl ring-2 ring-gold shadow-[0_0_0_9999px_rgb(10_20_40/0.62)] ${glide}`}
          style={{ top: rect.top - PADDING, left: rect.left - PADDING, width: rect.width + PADDING * 2, height: rect.height + PADDING * 2 }} />
      )}

      {!reduced && (
        <div aria-hidden className={`pointer-events-none absolute z-[2] ${glide}`} style={{ top: pointer.top, left: pointer.left }}>
          {arrived && rect && <span className="absolute -left-3 -top-3 size-6 rounded-full bg-gold/70 motion-safe:animate-ping" />}
          <svg viewBox="0 0 24 24" className="size-7 drop-shadow-[0_3px_6px_rgb(0_0_0/0.45)]">
            <path d="M4 2.5 19.5 12l-6.6 1.6 3.9 7.1-2.9 1.5-3.8-7.1L5.5 19.5z" fill="white" stroke="#182d42" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
        </div>
      )}

      <div ref={card} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body"
        className={`absolute z-[3] grid gap-4 rounded-2xl bg-white p-5 text-ink shadow-2xl ring-1 ring-line ${cardLayout} ${reduced ? '' : 'motion-safe:animate-[view-enter_220ms_ease-out]'}`}
        style={cardPosition} key={step.id}>
        <div className="flex items-start gap-3">
          <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${step.target ? 'bg-mist text-blue' : 'bg-navy text-gold'}`}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="grid min-w-0 flex-1 gap-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue">
              {step.view && step.view !== 'dashboard' && `${english ? EN_MENU[step.view] : VIEWS[step.view].label} · `}
              {english ? `Step ${index + 1} of ${visible.length}` : `Paso ${index + 1} de ${visible.length}`}
            </p>
            <h2 id="tour-title" ref={heading} tabIndex={-1} className="text-lg font-bold leading-snug text-heading">{t(step.title)}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={english ? 'Close the guide' : 'Cerrar la guía'}
            className="rounded-lg p-1.5 text-muted hover:bg-mist hover:text-ink">
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <p id="tour-body" className="text-sm leading-relaxed text-muted">{t(step.body)}</p>

        <div className="flex items-center gap-1.5" aria-hidden>
          {visible.map((item, position) => (
            <span key={item.id} className={`h-1.5 rounded-full ${reduced ? '' : 'transition-all duration-300'} ${position === index ? 'w-5 bg-blue' : position < index ? 'w-1.5 bg-blue/50' : 'w-1.5 bg-line'}`} />
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {last ? <span /> : (
            <button type="button" onClick={onClose} className="rounded-lg px-2 py-1.5 text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
              {english ? 'Skip guide' : 'Saltar guía'}
            </button>
          )}
          <div className="flex gap-2">
            {index > 0 && (
              <button type="button" onClick={() => go(index - 1)} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-action-quiet-text bg-action-quiet">
                <ArrowLeft className="size-4" aria-hidden />{english ? 'Back' : 'Anterior'}
              </button>
            )}
            <button type="button" onClick={() => (last ? onClose() : go(index + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-action-primary px-4 py-2 text-sm font-semibold text-white">
              {index === 0 ? (english ? 'Show me' : 'Empezar') : last ? (english ? 'Get started' : 'Empezar a usar EduGest') : (english ? 'Next' : 'Siguiente')}
              {!last && <ArrowRight className="size-4" aria-hidden />}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
