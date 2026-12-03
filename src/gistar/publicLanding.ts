// Figures for the public landing page, computed from the published catalogue only: nothing here is invented.
import type { PublicCourse } from '../shared/api/publicCatalog'

export type LandingSummary = {
  open: PublicCourse[]
  places: number
  programs: number
  /** The open course whose applications close first: the one worth pointing at. */
  next: PublicCourse | null
}

export const FEATURED_COURSES = 3

export function landingSummary(courses: readonly PublicCourse[]): LandingSummary {
  const open = courses
    .filter((course) => course.admission_state === 'abierta')
    .sort((a, b) => a.closes_on.localeCompare(b.closes_on) || a.name.localeCompare(b.name))
  return {
    open,
    places: open.reduce((total, course) => total + Math.max(0, course.capacity), 0),
    programs: new Set(open.map((course) => course.program_id)).size,
    next: open[0] ?? null,
  }
}

/** Whole days from today until a calendar date (0 on the day itself, negative once past). */
export function daysUntil(date: string, today: Date = new Date()): number {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  const [year, month, day] = date.split('-').map(Number)
  return Math.round((Date.UTC(year, month - 1, day) - start) / 86_400_000)
}

export function deadlineText(date: string, english: boolean, today: Date = new Date()): string {
  const days = daysUntil(date, today)
  if (days < 0) return english ? 'Applications closed' : 'Plazo cerrado'
  if (days === 0) return english ? 'Last day to apply' : 'Último día para solicitar'
  if (days === 1) return english ? '1 day left to apply' : 'Queda 1 día para solicitar'
  return english ? `${days} days left to apply` : `Quedan ${days} días para solicitar`
}
