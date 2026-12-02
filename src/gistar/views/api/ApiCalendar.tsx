import { useEffect, useState } from 'react'
import { api, errorMessage, type Schemas } from '../../../shared/api/client'
import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { addDays, addMonths, daysBetween, monthStart, weekStart } from '../../dates'
import { useGistar } from '../../store'
import { Button, Card, Field, Notice, PageTitle, Segmented, inputCls } from '../../ui'
import { useAcademicCohorts, type AcademicCohort } from './ApiCohorts'

type Mode = 'day' | 'week' | 'month'
type Slot = Schemas['AttendanceSlot']

function todayIn(timezone: string) {
  const format = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
  const parts = format.formatToParts(new Date())
  const part = (type: string) => parts.find(item => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

function CalendarRange({ cohort, from, to, today, mode, canEdit, onDay }: {
  cohort: AcademicCohort; from: string; to: string; today: string; mode: Mode; canEdit: boolean; onDay: (date: string) => void
}) {
  const t = useTranslation()
  const language = useLanguage()
  const { navigate } = useGistar()
  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setSlots(null)
    setError('')
    void api.GET('/api/v1/cohorts/{cohort_id}/attendance-agenda', {
      params: { path: { cohort_id: cohort.id }, query: { date_from: from, date_to: to } },
      signal: controller.signal,
    }).then(result => {
      if (controller.signal.aborted) return
      if (result.data) setSlots(result.data)
      else setError(errorMessage(result.error, 'No se pudo consultar el calendario.'))
    }).catch(() => {
      if (!controller.signal.aborted) setError(t('No se pudo conectar con el servidor.', 'Could not connect to the server.'))
    })
    return () => controller.abort()
  }, [cohort.id, from, to, attempt, t])

  const format = new Intl.DateTimeFormat(language, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
  const shifts = { completa: t('Jornada completa', 'Full day'), manana: t('Mañana', 'Morning'), tarde: t('Tarde', 'Afternoon') }
  return <>
    {error && <Notice tone="warning" live="assertive">{error} <Button size="sm" onClick={() => setAttempt(n => n + 1)}>{t('Reintentar', 'Retry')}</Button></Notice>}
    {!slots && !error && <Notice live="polite">{t('Cargando sesiones…', 'Loading sessions…')}</Notice>}
    {slots?.length === 0 && <p role="status" className="text-sm text-muted">{t('No hay sesiones en este periodo.', 'There are no sessions in this period.')}</p>}
    {slots && <ol className={mode === 'day' ? 'grid gap-2' : 'grid gap-2 sm:grid-cols-7'}>
      {Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => {
        const date = addDays(from, index)
        const caption = format.format(new Date(date + 'T00:00:00Z'))
        const daily = slots.filter(slot => slot.session_date === date)
        return <li key={date} className={`grid content-start gap-2 rounded-lg border p-2 text-sm ${date === today ? 'border-blue bg-subtle-surface' : 'border-line'}`}>
          {mode === 'day' ? <h3 className="font-semibold"><time dateTime={date}>{caption}</time></h3>
            : <button type="button" className="text-left font-semibold hover:underline" onClick={() => onDay(date)}><time dateTime={date}>{caption}</time></button>}
          {daily.map(slot => <div key={slot.id} className="grid gap-1 rounded bg-subtle-surface p-2">
            <span className="font-medium">{shifts[slot.shift]}</span>
            <span className="text-xs text-muted">{slot.held ? t('Celebrada', 'Completed') : t('Programada', 'Scheduled')}</span>
            {slot.held && canEdit && <button type="button" className="justify-self-start text-left text-blue underline" onClick={() => navigate('asistencia', { cohortId: cohort.id, sessionId: slot.id })}>{t('Registrar asistencia', 'Record attendance')}</button>}
          </div>)}
          {mode === 'day' && canEdit && date >= cohort.inicio && date <= cohort.fin && !daily.some(slot => slot.shift === 'completa') && daily.length < 2 &&
            <Button className="justify-self-start" size="sm" variant="ghost" onClick={() => navigate('asistencia', { cohortId: cohort.id, date })}>{t('Nueva sesión', 'New session')}</Button>}
        </li>
      })}
    </ol>}
  </>
}

function CohortCalendar({ cohort }: { cohort: AcademicCohort }) {
  const t = useTranslation()
  const language = useLanguage()
  const { role } = useGistar()
  const today = todayIn(cohort.timezone)
  const [cursor, setCursor] = useState(() => today < cohort.inicio ? cohort.inicio : today > cohort.fin ? cohort.fin : today)
  const [mode, setMode] = useState<Mode>('week')
  const from = mode === 'month' ? weekStart(monthStart(cursor)) : mode === 'week' ? weekStart(cursor) : cursor
  const to = mode === 'month' ? addDays(from, 41) : mode === 'week' ? addDays(from, 6) : from
  const step = (direction: number) => setCursor(date => mode === 'month' ? addMonths(date, direction) : addDays(date, direction * (mode === 'week' ? 7 : 1)))
  const period = mode === 'month' ? { month: 'long', year: 'numeric' } as const
    : { dateStyle: 'medium' } as const
  const formatter = new Intl.DateTimeFormat(language, { timeZone: 'UTC', ...period })
  const dateValue = (date: string) => new Date(date + 'T00:00:00Z')
  const label = mode === 'week' ? `${formatter.format(dateValue(from))} – ${formatter.format(dateValue(to))}` : formatter.format(dateValue(cursor))

  return <Card title={label}>
    <p className="text-sm text-muted">{t('Zona horaria de la cohorte', 'Cohort time zone')}: {cohort.timezone}</p>
    <div className="my-3 flex flex-wrap items-center gap-2">
      <Button size="sm" variant="ghost" onClick={() => step(-1)}>{t('Anterior', 'Previous')}</Button>
      <Button size="sm" variant="ghost" onClick={() => setCursor(today)}>{t('Hoy', 'Today')}</Button>
      <Button size="sm" variant="ghost" onClick={() => step(1)}>{t('Siguiente', 'Next')}</Button>
      <Segmented label={t('Vista de calendario', 'Calendar view')} value={mode} onChange={setMode} options={[
        { id: 'day', label: t('Día', 'Day') }, { id: 'week', label: t('Semana', 'Week') }, { id: 'month', label: t('Mes', 'Month') },
      ]} />
    </div>
    <Field label={t('Ir a fecha', 'Go to date')} htmlFor="calendar-date">
      <input id="calendar-date" className={inputCls} type="date" value={cursor} onChange={event => {
        if (event.target.value) setCursor(event.target.value)
      }} />
    </Field>
    <CalendarRange key={`${from}/${to}`} cohort={cohort} from={from} to={to} today={today} mode={mode}
      canEdit={role !== 'coordinacion' && cohort.can_record_attendance} onDay={date => { setCursor(date); setMode('day') }} />
  </Card>
}

function AttendanceCalendar() {
  const t = useTranslation()
  const { cohorts, loading, error, retry } = useAcademicCohorts()
  const [selected, setSelected] = useState('')
  const cohort = cohorts.find(item => item.id === selected) ?? cohorts[0]
  return <div className="grid gap-4">
    <PageTitle title={t('Calendario', 'Calendar')} sub={t('Sesiones de asistencia de tus cohortes.', 'Attendance sessions for your cohorts.')} />
    {loading && <Notice live="polite">{t('Cargando cohortes…', 'Loading cohorts…')}</Notice>}
    {error && <Notice tone="warning" live="assertive">{error} <Button size="sm" onClick={retry}>{t('Reintentar', 'Retry')}</Button></Notice>}
    {!loading && !error && !cohort && <Notice>{t('No hay cohortes académicas autorizadas.', 'You do not have access to any academic cohorts.')}</Notice>}
    {cohort && <>
      <Field label={t('Cohorte', 'Cohort')} htmlFor="calendar-cohort">
        <select id="calendar-cohort" className={inputCls} value={cohort.id} onChange={event => setSelected(event.target.value)}>
          {cohorts.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </Field>
      <CohortCalendar key={cohort.id} cohort={cohort} />
    </>}
  </div>
}

export function CalendarUnavailable() {
  const t = useTranslation()
  return <Notice>{t(
    'El calendario aún no está disponible para tu perfil.',
    'Calendar is not available for your role yet.',
  )}</Notice>
}

export function ApiCalendar() {
  const t = useTranslation()
  const { role } = useGistar()
  if (role === 'admin' || role === 'docente' || role === 'coordinacion') return <AttendanceCalendar />
  return <div className="grid gap-4">
    <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink">{t('Calendario', 'Calendar')}</h1>
    <CalendarUnavailable />
  </div>
}
