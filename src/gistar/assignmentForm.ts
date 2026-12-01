import type { Schemas } from '../shared/api/client'

/**
 * KAN-284 #2: a teacher creates an activity with a deadline for their cohort. Deadlines are written and shown in
 * the cohort's time zone (Madrid by default), whatever the teacher's computer says (KAN-229).
 */

export const DEFAULT_TIMEZONE = 'Europe/Madrid'
export const TITLE_MAX = 160
export const DESCRIPTION_MAX = 4000
export const RUBRIC_MAX = 20

export interface AssignmentFormState {
  title: string
  description: string
  /** Value of an <input type="datetime-local">: "2026-12-12T23:59", read in the cohort's time zone. */
  due: string
  /** One rubric criterion per line. */
  rubric: string
  publish: boolean
}

export const emptyAssignmentForm = (): AssignmentFormState => ({ title: '', description: '', due: '', rubric: '', publish: true })

export function rubricLines(text: string): string[] {
  return text.split('\n').map((line) => line.trim()).filter(Boolean)
}

/** Minutes a time zone is ahead of UTC at a given instant (Madrid: 60 in winter, 120 in summer). */
function offsetMinutes(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(instant))
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  return (Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute')) - instant) / 60_000
}

/** "2026-12-12T23:59" in a time zone → ISO 8601 with its offset, e.g. "2026-12-12T23:59:00+01:00". Null if not a date. */
export function localToIso(local: string, timeZone = DEFAULT_TIMEZONE): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!match) return null
  const [, y, mo, d, h, mi] = match.map(Number)
  const asUtc = Date.UTC(y, mo - 1, d, h, mi)
  // Two passes settle the offset also on the days the clocks change.
  let offset = offsetMinutes(asUtc, timeZone)
  offset = offsetMinutes(asUtc - offset * 60_000, timeZone)
  const sign = offset >= 0 ? '+' : '-'
  const abs = Math.abs(offset)
  const hh = String(Math.floor(abs / 60)).padStart(2, '0')
  const mm = String(abs % 60).padStart(2, '0')
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:00${sign}${hh}:${mm}`
}

/** Field id → message in plain Spanish. Empty when the activity can be created. */
export function validateAssignment(f: AssignmentFormState, timeZone = DEFAULT_TIMEZONE, now = Date.now()): Record<string, string> {
  const errors: Record<string, string> = {}
  const title = f.title.trim()
  if (title.length < 3) errors['act-title'] = 'Escribe un título de al menos 3 caracteres.'
  else if (title.length > TITLE_MAX) errors['act-title'] = `El título puede tener como mucho ${TITLE_MAX} caracteres.`
  if (f.description.length > DESCRIPTION_MAX) errors['act-description'] = `La descripción puede tener como mucho ${DESCRIPTION_MAX} caracteres.`
  const due = localToIso(f.due, timeZone)
  if (!due) errors['act-due'] = 'Elige la fecha y la hora límite.'
  else if (Date.parse(due) <= now) errors['act-due'] = 'La fecha límite tiene que ser posterior a ahora.'
  if (rubricLines(f.rubric).length > RUBRIC_MAX) errors['act-rubric'] = `Escribe como mucho ${RUBRIC_MAX} criterios, uno por línea.`
  return errors
}

export function assignmentBody(f: AssignmentFormState, timeZone = DEFAULT_TIMEZONE): Schemas['AssignmentWrite'] {
  return {
    title: f.title.trim(),
    description: f.description.trim(),
    due_at: localToIso(f.due, timeZone)!,
    rubric: rubricLines(f.rubric),
    status: f.publish ? 'published' : 'draft',
  }
}

export function formatDue(iso: string, timeZone = DEFAULT_TIMEZONE): string {
  const text = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(iso))
  return `${text} (${timeZoneLabel(timeZone)})`
}

export const timeZoneLabel = (timeZone: string) => (timeZone === DEFAULT_TIMEZONE ? 'hora de Madrid' : `hora de ${timeZone}`)
