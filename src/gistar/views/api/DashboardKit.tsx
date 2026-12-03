import { ArrowRight, CircleAlert, Info, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Attention, Bar, MaybeBar, Words } from '../../dashboards'
import type { View } from '../../types'

/** Shared building blocks for the role dashboards: figures on top, what needs attention, then one or two charts. */

export function FigureRow({ children }: { children: ReactNode }) {
  return <div data-tour="dash-figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
}

/** One headline number. Clickable when it leads somewhere, so the dashboard is a starting point and not only a report. */
export function Figure({ icon: Icon, value, label, hint, onOpen }: {
  icon: LucideIcon; value: number | string | null; label: string; hint?: string; onOpen?: () => void
}) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
        <Icon className="size-4 text-blue" aria-hidden />{label}
      </span>
      <span className="mt-2 block text-3xl font-extrabold tracking-tight text-heading">{value ?? '—'}</span>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </>
  )
  const box = 'block h-full rounded-2xl border border-line bg-white p-4 text-left'
  return onOpen
    ? <button type="button" onClick={onOpen} className={`${box} cursor-pointer hover:border-blue/60 hover:bg-mist/40`}>{body}</button>
    : <div className={box}>{body}</div>
}

export function AttentionList({ items, english, onOpen, empty }: {
  items: Attention[]; english: boolean; onOpen: (view: View) => void; empty: Words
}) {
  const pick = ([es, en]: Words) => (english ? en : es)
  return (
    <section data-tour="dash-attention" aria-labelledby="dash-attention-title" className="rounded-2xl border border-line bg-white p-5">
      <h2 id="dash-attention-title" className="mb-3 text-base font-bold text-heading">{english ? 'Needs your attention' : 'Necesita tu atención'}</h2>
      {!items.length && <p className="text-sm text-muted">{pick(empty)}</p>}
      <ul className="grid gap-2">
        {items.map((item) => {
          const Icon = item.tone === 'warning' ? CircleAlert : Info
          return (
            <li key={item.id} className="flex items-center gap-3 rounded-xl bg-mist/50 px-3 py-2.5 text-sm">
              <Icon className={`size-4 shrink-0 ${item.tone === 'warning' ? 'text-warning-text' : 'text-blue'}`} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="sr-only">{item.tone === 'warning' ? (english ? 'Warning: ' : 'Aviso: ') : ''}</span>
                {pick(item.text)}
              </span>
              {item.action && (
                <button type="button" onClick={() => onOpen(item.action!)} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-blue hover:underline">
                  {english ? 'Open' : 'Abrir'}<ArrowRight className="size-3.5" aria-hidden />
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Single-series horizontal bars: one hue, the value written next to each bar, a plain list for screen readers. */
export function BarChart({ title, bars, english, note, unit = '' }: { title: string; bars: (Bar | MaybeBar)[]; english: boolean; note?: string; unit?: string }) {
  const max = Math.max(1, ...bars.map((bar) => bar.value ?? 0))
  const hidden = english ? 'hidden' : 'oculto'
  const pick = ([es, en]: Words) => (english ? en : es)
  return (
    <section data-tour="dash-chart" aria-label={title} className="rounded-2xl border border-line bg-white p-5">
      <h2 className="text-base font-bold text-heading">{title}</h2>
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
      <ul className="mt-4 grid gap-2.5">
        {bars.map((bar) => (
          <li key={bar.id} className="grid grid-cols-[11.5rem_1fr_3.5rem] items-center gap-3 text-sm"
            title={bar.value === null ? `${pick(bar.label)}: ${english ? 'hidden to protect privacy (small group)' : 'oculto para proteger la privacidad (grupo pequeño)'}` : `${pick(bar.label)}: ${bar.value}${unit}`}>
            <span className="truncate text-muted">{pick(bar.label)}</span>
            <span className={`h-3 rounded-full ${bar.value === null ? 'bg-[repeating-linear-gradient(135deg,var(--color-line)_0_4px,transparent_4px_8px)]' : 'bg-mist'}`} aria-hidden>
              {bar.value !== null && <span className="block h-3 rounded-full bg-blue motion-safe:transition-[width] motion-safe:duration-500"
                style={{ width: `${bar.value ? Math.max(4, (bar.value / max) * 100) : 0}%` }} />}
            </span>
            <span className="text-right font-semibold tabular-nums text-ink">{bar.value === null ? <span className="text-xs font-normal text-muted">{hidden}</span> : `${bar.value.toLocaleString(english ? 'en-GB' : 'es-ES')}${unit}`}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Places of the intakes as one bar: occupied and free, with the numbers written out. */
export function PlacesBar({ total, occupied, free, english }: { total: number; occupied: number; free: number; english: boolean }) {
  const share = total ? Math.min(100, Math.round((occupied / total) * 100)) : 0
  return (
    <section data-tour="dash-chart" aria-label={english ? 'Places' : 'Plazas'} className="rounded-2xl border border-line bg-white p-5">
      <h2 className="text-base font-bold text-heading">{english ? 'Places in your intakes' : 'Plazas de tus convocatorias'}</h2>
      <p className="mt-0.5 text-xs text-muted">{english ? `${occupied} of ${total} taken · ${free} free` : `${occupied} de ${total} ocupadas · ${free} libres`}</p>
      <p className="mt-0.5 text-xs text-muted">{english
        ? 'Covers your published intakes and any intake with applications on your board.'
        : 'Cuenta tus convocatorias publicadas y las que tienen candidaturas en tu tablero.'}</p>
      <div className="mt-4 h-4 overflow-hidden rounded-full bg-mist" aria-hidden>
        <div className="h-4 rounded-full bg-blue motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${share}%` }} />
      </div>
      <p className="mt-2 text-sm font-semibold text-ink">{share}% {english ? 'taken' : 'ocupado'}</p>
    </section>
  )
}

export const LEVEL_COLOURS = ['bg-[#c7d2fe]', 'bg-[#6d78ec]', 'bg-[#3a2fb8]'] as const

type Segment = { label: string; className: string }
/** Rows of stacked segments with a legend; each row also says its numbers in words for screen readers and on hover. */
export function StackedRows({ title, note, legend, rows }: {
  title: string; note?: string; legend: Segment[]; rows: { id: string; name: string; hint?: string; parts: number[] }[]
}) {
  return (
    <section data-tour="dash-chart" aria-label={title} className="rounded-2xl border border-line bg-white p-5">
      <h2 className="text-base font-bold text-heading">{title}</h2>
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
        {legend.map((item) => <li key={item.label} className="flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${item.className}`} />{item.label}</li>)}
      </ul>
      <ul className="mt-4 grid gap-3">
        {rows.map((row) => {
          const total = Math.max(1, row.parts.reduce((a, b) => a + b, 0))
          const spoken = row.parts.map((count, index) => `${legend[index].label}: ${count}`).join(', ')
          return (
            <li key={row.id} className="grid gap-1 text-sm">
              <span className="flex justify-between gap-3"><span className="truncate text-ink">{row.name}</span>{row.hint && <span className="shrink-0 text-xs text-muted">{row.hint}</span>}</span>
              <span className="sr-only">{spoken}</span>
              <span className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-mist" title={spoken} aria-hidden>
                {row.parts.map((count, index) => count > 0 && <span key={index} className={`h-3 ${legend[index].className}`} style={{ width: `${(count / total) * 100}%` }} />)}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Who is on the team and what each person can do. */
export function TeamList({ members, english }: { members: { id: string; name: string; roles: Words[] }[]; english: boolean }) {
  return (
    <section data-tour="dash-team" aria-labelledby="dash-team-title" className="rounded-2xl border border-line bg-white p-5">
      <h2 id="dash-team-title" className="text-base font-bold text-heading">{english ? 'Team members and roles' : 'Equipo y roles'}</h2>
      <ul className="mt-3 divide-y divide-line">
        {members.map((member) => (
          <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-full bg-mist text-xs font-bold text-blue" aria-hidden>
                {member.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}
              </span>
              <span className="font-medium text-ink">{member.name}</span>
            </span>
            <span className="flex flex-wrap gap-1">
              {member.roles.map(([es, en]) => <span key={es} className="rounded-full bg-action-quiet px-2 py-0.5 text-xs font-semibold text-action-quiet-text">{english ? en : es}</span>)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Level 1/2/3 per competency as stacked bars: one hue from light to dark, a legend, and counts on hover. */
export function CompetencyChart({ rows, english }: { rows: { id: string; name: string; levels: [number, number, number]; notAssessed: number }[]; english: boolean }) {
  const legend = english ? ['Level 1', 'Level 2', 'Level 3', 'Not assessed'] : ['Nivel 1', 'Nivel 2', 'Nivel 3', 'Sin evaluar']
  return (
    <section data-tour="dash-chart" aria-label={english ? 'Competencies by level' : 'Competencias por nivel'} className="rounded-2xl border border-line bg-white p-5">
      <h2 className="text-base font-bold text-heading">{english ? 'Competencies by level' : 'Competencias por nivel'}</h2>
      <p className="mt-0.5 text-xs text-muted">{english ? 'How many people are at each level. Group totals only.' : 'Cuántas personas hay en cada nivel. Solo totales del grupo.'}</p>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
        {legend.map((name, index) => (
          <li key={name} className="flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${index < 3 ? LEVEL_COLOURS[index] : 'bg-line'}`} />{name}</li>
        ))}
      </ul>
      <ul className="mt-4 grid gap-3">
        {rows.map((row) => {
          const total = row.levels.reduce((a, b) => a + b, 0) + row.notAssessed
          const parts = [...row.levels, row.notAssessed]
          const spoken = parts.map((count, index) => `${legend[index]}: ${count}`).join(', ')
          return (
            <li key={row.id} className="grid gap-1 text-sm">
              <span className="truncate text-ink">{row.name}</span>
              <span className="sr-only">{spoken}</span>
              <span className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-mist" title={spoken} aria-hidden>
                {parts.map((count, index) => count > 0 && (
                  <span key={index} className={`h-3 ${index < 3 ? LEVEL_COLOURS[index] : 'bg-line'}`} style={{ width: `${(count / Math.max(1, total)) * 100}%` }} />
                ))}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function DashboardGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 lg:grid-cols-2">{children}</div>
}
