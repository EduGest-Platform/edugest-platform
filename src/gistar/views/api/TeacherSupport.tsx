import { useEffect, useState } from 'react'
import { api } from '../../../shared/api/client'
import { useLanguage } from '../../components/AppearanceControls'
import { useGistar } from '../../store'
import type { View } from '../../types'
import { Button, Card, Field, Kpi, inputCls } from '../../ui'
import { useAcademicCohorts } from './ApiCohorts'
import {
  FEEDBACK_PAGE, UNKNOWN, alertsLine, alertsWaiting, attendanceFacts, daysValue, feedbackLine, feedbackWaiting, pickCohort, rateNote,
  waitingValue, type AttendanceFacts, type Waiting,
} from '../../teacherSupport'

type Loaded = { cohortId: string; alerts: Waiting; feedback: Waiting; attendance: AttendanceFacts }

export function TeacherSupport() {
  const { cohorts, loading, error } = useAcademicCohorts()
  const { teacherCohort, setTeacherCohort, navigate } = useGistar()
  const cohort = pickCohort(cohorts, teacherCohort)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const cohortId = cohort?.id

  useEffect(() => {
    if (!cohortId) return
    const controller = new AbortController()
    const { signal } = controller
    const read = async <T,>(request: () => Promise<{ data?: T }>): Promise<T | undefined> => {
      try { return (await request()).data } catch { return undefined }
    }
    void Promise.all([
      read(() => api.GET('/api/v1/cohorts/{cohort_id}/risk-alerts', {
        params: { path: { cohort_id: cohortId }, query: { state: 'pending', limit: 1 } }, signal,
      })),
      read(() => api.GET('/api/v1/cohorts/{cohort_id}/feedback-queue', {
        params: { path: { cohort_id: cohortId }, query: { limit: FEEDBACK_PAGE } }, signal,
      })),
      read(() => api.GET('/api/v1/cohorts/{cohort_id}/progress-overview', {
        params: { path: { cohort_id: cohortId } }, signal,
      })),
    ]).then(([alerts, feedback, overview]) => {
      if (signal.aborted) return
      setLoaded({
        cohortId, alerts: alerts ? alertsWaiting(alerts) : UNKNOWN, feedback: feedback ? feedbackWaiting(feedback) : UNKNOWN,
        attendance: attendanceFacts(overview?.attendance.totals),
      })
    })
    return () => controller.abort()
  }, [cohortId])

  if (loading || error || !cohort) return null
  const current = loaded?.cohortId === cohort.id ? loaded : null
  return (
    <TeacherSupportView cohorts={cohorts} selected={cohort.id} alerts={current?.alerts ?? null} feedback={current?.feedback ?? null} attendance={current?.attendance ?? null}
      onSelect={setTeacherCohort}
      onOpen={(view) => { setTeacherCohort(cohort.id); navigate(view) }} />
  )
}

export function TeacherSupportView({ cohorts, selected, alerts, feedback, attendance = null, onSelect, onOpen }: {
  cohorts: { id: string; nombre: string }[]; selected: string; alerts: Waiting | null; feedback: Waiting | null
  attendance?: AttendanceFacts | null
  onSelect: (id: string) => void; onOpen: (view: View) => void
}) {
  const language = useLanguage()
  const english = language === 'en'
  const pick = ([spanish, translated]: readonly [string, string]) => (english ? translated : spanish)
  const loading = english ? 'Checking…' : 'Comprobando…'
  const rows: { name: string; line: string; action: string; view: View; note?: string }[] = [
    {
      name: english ? 'Dropout radar' : 'Radar de abandono', line: alerts ? pick(alertsLine(alerts)) : loading,
      action: english ? 'Review alerts' : 'Revisar alertas', view: 'alertas',
      note: english ? 'Synthetic evidence, for human review only.' : 'Evidencia sintética, solo para revisión humana.',
    },
    {
      name: english ? 'Feedback reviewer' : 'Revisor de feedback', line: feedback ? pick(feedbackLine(feedback)) : loading,
      action: english ? 'Review feedback' : 'Revisar feedback', view: 'entregas',
    },
    {
      name: english ? 'Documentation mentor' : 'Mentor de documentación',
      line: english ? 'Ask about the course documentation and get cited answers.' : 'Pregunta por la documentación del curso y recibe respuestas con citas.',
      action: english ? 'Open assistant' : 'Abrir asistente', view: 'asistente',
    },
  ]
  return (
    <Card title={english ? 'AI support for your cohort' : 'Apoyo de IA para tu cohorte'}>
      <p className="text-sm text-muted">
        {english ? 'Each support only proposes. You validate and decide.' : 'Cada apoyo solo propone. Tú validas y decides.'}
      </p>
      <Field label={english ? 'Cohort' : 'Cohorte'} htmlFor="teacher-support-cohort">
        <select id="teacher-support-cohort" className={`${inputCls} max-w-md`} value={selected} onChange={(event) => onSelect(event.target.value)}>
          {cohorts.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </Field>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="group" aria-label={english ? 'What needs your attention' : 'Qué necesita tu atención'}>
        <Kpi label={english ? 'Unjustified absence days' : 'Días de falta sin justificar'} value={attendance ? daysValue(attendance, 'unjustifiedDays', language) : '…'} />
        <Kpi label={english ? 'Days not recorded' : 'Días sin registrar'} value={attendance ? daysValue(attendance, 'unrecordedDays', language) : '…'} />
        <Kpi label={english ? 'Alerts to review' : 'Alertas por revisar'} value={alerts ? waitingValue(alerts) : '…'} />
        <Kpi label={english ? 'Feedback to validate' : 'Feedback por validar'} value={feedback ? waitingValue(feedback) : '…'} />
      </div>
      <p className="mt-2 text-xs text-muted">
        {attendance ? `${rateNote(attendance, language)} ` : ''}
        {english ? 'Alerts are suggestions for a person to review.' : 'Las alertas son sugerencias para que una persona las revise.'}
      </p>
      <ul className="mt-3 grid gap-2">
        {rows.map((row) => (
          <li key={row.view} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
            <span className="min-w-0">
              <b className="block text-sm font-semibold text-ink">{row.name}</b>
              <span className="block text-sm" aria-live="polite">{row.line}</span>
              {row.note && <span className="block text-xs text-muted">{row.note}</span>}
            </span>
            <Button variant="ghost" size="sm" onClick={() => onOpen(row.view)}>{row.action}</Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
