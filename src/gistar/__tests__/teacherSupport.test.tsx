import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LanguageContext } from '../components/AppearanceControls'
import {
  UNKNOWN, alertsLine, alertsWaiting, attendanceFacts, daysValue, feedbackLine, feedbackWaiting, pickCohort, rateNote, waitingValue, type Waiting,
} from '../teacherSupport'
import { TeacherSupportView } from '../views/api/TeacherSupport'

const item = (latest_status: 'draft' | 'approved' | null) => ({
  assignment_title: 'Actividad sintética', has_check_results: false, latest_results_current: null, latest_revision: null,
  latest_status, learner_name: 'Persona sintética', revision: 1, submission_id: crypto.randomUUID(), submitted_at: '2026-11-30T10:00:00Z',
})

describe('what is waiting for the teacher', () => {
  it('counts only drafts as feedback to validate, not published ones nor submissions without a draft', () => {
    const queue = { items: [item('draft'), item('draft'), item('approved'), item(null)], total: 4 }
    expect(feedbackWaiting(queue)).toEqual({ kind: 'count', count: 2, atLeast: false })
  })

  it('says «at least» when the queue is longer than the page that was read', () => {
    const waiting = feedbackWaiting({ items: [item('draft')], total: 150 })
    expect(waiting).toEqual({ kind: 'count', count: 1, atLeast: true })
    expect(feedbackLine(waiting)[0]).toBe('Al menos 1 entrega con feedback por validar.')
  })

  it('does not imply an empty queue when the checked page has no drafts', () => {
    const waiting = feedbackWaiting({ items: [item('approved')], total: 150 })
    expect(feedbackLine(waiting)[1]).toBe('No drafts on the first page. There are more submissions to check.')
  })

  it('writes plain sentences for zero, one and many alerts, in both languages', () => {
    expect(alertsLine(alertsWaiting({ total: 0 }))).toEqual(['Sin alertas pendientes de revisión.', 'No alerts waiting for review.'])
    expect(alertsLine(alertsWaiting({ total: 1 }))[0]).toBe('1 alerta pendiente de revisión.')
    expect(alertsLine(alertsWaiting({ total: 4 }))[1]).toBe('4 alerts waiting for review.')
  })

  it('never turns a failed read into a zero', () => {
    expect(alertsLine(UNKNOWN)[0]).toBe('No se pudieron comprobar las alertas.')
    expect(feedbackLine(UNKNOWN)[0]).toBe('No se pudo comprobar el feedback.')
    expect(feedbackLine(feedbackWaiting({ items: [], total: 0 }))[0]).toBe('Sin borradores de feedback por validar.')
  })

  it('keeps the current cohort while it is visible and falls back to the first one otherwise', () => {
    const cohorts = [{ id: 'A' }, { id: 'B' }]
    expect(pickCohort(cohorts, 'B')?.id).toBe('B')
    expect(pickCohort(cohorts, 'gone')?.id).toBe('A')
    expect(pickCohort([], 'A')).toBeUndefined()
  })
})

describe('the attendance numbers that ask for something', () => {
  const totals = { attendance_rate: 0.925, unjustified_absence_days: 4.5, unrecorded_days: 3, suppressed: false }

  it('shows unjustified absences and unrecorded days as day counts, in each language', () => {
    const facts = attendanceFacts(totals)
    expect(daysValue(facts, 'unjustifiedDays', 'es')).toBe('4,5')
    expect(daysValue(facts, 'unjustifiedDays', 'en')).toBe('4.5')
    expect(daysValue(facts, 'unrecordedDays', 'es')).toBe('3')
  })

  it('keeps a real zero as 0, and never turns hidden, missing or failed figures into a number', () => {
    expect(daysValue(attendanceFacts({ ...totals, unjustified_absence_days: 0 }), 'unjustifiedDays', 'es')).toBe('0')
    expect(daysValue(attendanceFacts({ ...totals, suppressed: true }), 'unjustifiedDays', 'es')).toBe('Oculta')
    expect(daysValue(attendanceFacts({ ...totals, unrecorded_days: null }), 'unrecordedDays', 'es')).toBe('Sin dato')
    expect(daysValue(attendanceFacts(undefined), 'unrecordedDays', 'es')).toBe('—')
  })

  it('keeps the rate as a note that says what it is measured on (the space before % is non-breaking)', () => {
    expect(rateNote(attendanceFacts(totals), 'es')).toMatch(/^Asistencia sobre días registrados: 92,5\s%\.$/)
    expect(rateNote(attendanceFacts(totals), 'en')).toBe('Attendance over recorded days: 92.5%.')
    expect(rateNote(attendanceFacts({ ...totals, attendance_rate: null }), 'es')).toBe('Asistencia sobre días registrados: —.')
  })

  it('counts waiting items with «≥» when only the first page was read, and a dash when the read failed', () => {
    expect(waitingValue(feedbackWaiting({ items: [item('draft')], total: 150 }))).toBe('≥ 1')
    expect(waitingValue(alertsWaiting({ total: 0 }))).toBe('0')
    expect(waitingValue(UNKNOWN)).toBe('—')
  })
})

describe('the AI support card', () => {
  const view = (language: 'es' | 'en', alerts: Waiting | null = alertsWaiting({ total: 3 }), feedback: Waiting | null = feedbackWaiting({ items: [item('draft')], total: 1 })) =>
    renderToStaticMarkup(
      <LanguageContext.Provider value={language}>
        <TeacherSupportView cohorts={[{ id: 'COH-IA', nombre: 'IA sintética' }]} selected="COH-IA" alerts={alerts} feedback={feedback}
          onSelect={() => {}} onOpen={() => {}} />
      </LanguageContext.Provider>,
    )

  it('says each support only proposes and shows real counts with a way to open each one', () => {
    const html = view('es')
    expect(html).toContain('Cada apoyo solo propone. Tú validas y decides.')
    expect(html).toContain('3 alertas pendientes de revisión.')
    expect(html).toContain('1 entrega con feedback por validar.')
    for (const action of ['Revisar alertas', 'Revisar feedback', 'Abrir asistente']) expect(html).toContain(action)
  })

  it('labels the alert evidence as synthetic and never claims a support is running or invents figures', () => {
    const html = view('es')
    expect(html).toContain('Evidencia sintética, solo para revisión humana.')
    expect(html).not.toMatch(/Activo|En espera|dudas resueltas/)
  })

  it('shows what needs attention as four numbers, and says alerts are only suggestions', () => {
    const html = renderToStaticMarkup(
      <LanguageContext.Provider value="es">
        <TeacherSupportView cohorts={[{ id: 'COH-IA', nombre: 'IA sintética' }]} selected="COH-IA" alerts={alertsWaiting({ total: 3 })}
          feedback={feedbackWaiting({ items: [item('draft')], total: 1 })}
          attendance={attendanceFacts({ attendance_rate: 0.9, unjustified_absence_days: 2, unrecorded_days: 5, suppressed: false })}
          onSelect={() => {}} onOpen={() => {}} />
      </LanguageContext.Provider>,
    )
    for (const text of ['Qué necesita tu atención', 'Días de falta sin justificar', 'Días sin registrar', 'Alertas por revisar', 'Feedback por validar',
      'sugerencias para que una persona las revise']) expect(html).toContain(text)
  })

  it('shows «Comprobando…» before the reads arrive', () => {
    expect(view('es', null, null)).toContain('Comprobando…')
  })

  it('is available in English', () => {
    const html = view('en')
    expect(html).toContain('AI support for your cohort')
    expect(html).toContain('Each support only proposes. You validate and decide.')
    expect(html).toContain('Review feedback')
  })
})
