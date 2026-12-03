import { describe, expect, it } from 'vitest'
import { activityByDay, adminFigures, callsInScope, intakeStages, attendanceBreakdown, daysUntil, selectionFigures, submissionRows, teacherFigures, teamStats } from '../dashboards'

const today = new Date(2026, 11, 3)

const call = (over: Record<string, unknown>) => ({
  id: 'C1', nombre: 'IA', estado: 'abierta', closes_on: '2026-12-15', published: true, requirements: 3, selectors: 2,
  cohorts: [{ id: 'COH-1' }], ...over,
}) as never

describe('admin dashboard', () => {
  it('counts programmes, open intakes, cohorts and active staff, and lists only real gaps', () => {
    const f = adminFigures(
      { programs: [{ id: 'P1' }, { id: 'P2' }] as never, calls: [call({}), call({ id: 'C2', nombre: 'Data', estado: 'cerrada', published: false, requirements: 0, selectors: 0, cohorts: [{ id: 'COH-1' }, { id: 'COH-2' }] })] },
      [{ is_active: true }, { is_active: false }, { is_active: true }], 2, [], today)
    expect([f.programs, f.openCalls, f.cohorts, f.activeStaff]).toEqual([2, 1, 2, 2])
    expect(f.attention.map((a) => a.id)).toEqual(['unpublished-C2', 'requirements-C2', 'selectors-C2', 'closing-C1', 'access-requests'])
    expect(f.attention.find((a) => a.id === 'closing-C1')?.text[0]).toBe('«IA» cierra en 12 días.')
  })

  it('counts audit actions per day for the last week, oldest first', () => {
    const bars = activityByDay([{ at: '2026-12-03T09:00:00Z' }, { at: '2026-12-03T10:00:00Z' }, { at: '2026-11-27T10:00:00Z' }, { at: '2026-11-20T10:00:00Z' }], today)
    expect(bars.bars).toHaveLength(7)
    expect(bars.bars.map((b) => b.value)).toEqual([1, 0, 0, 0, 0, 0, 2])
    expect(bars.partial).toBe(false)
  })

  it('does not show days before a capped read as quiet days', () => {
    // The endpoint's limit was reached and the oldest event returned is from Monday 1: that day may be cut and earlier
    // days were not read at all, so they are unknown instead of zero.
    const { bars, partial } = activityByDay([{ at: '2026-12-01T10:00:00Z' }, { at: '2026-12-03T09:00:00Z' }], today, 7, true)
    expect(bars.map((b) => b.value)).toEqual([null, null, null, null, null, 0, 1])
    expect(partial).toBe(true)
  })
})

describe('selection dashboard', () => {
  const card = (column: string, over: Record<string, unknown> = {}) => ({ application_id: column, column, name: 'X', next_action_due: null, votes: [], quorum: 2, ...over }) as never
  it('counts stages, adds up places and flags overdue actions and half-finished votes', () => {
    const f = selectionFigures(
      [card('aspirantes'), card('entrevistados', { next_action_due: '2026-12-01' }), card('entrevistados', { votes: [{ decision: 'admitir' }] }), card('tal_vez', { next_action_due: '2026-12-03' })],
      [{ plazas: 25, occupied: 10, free_places: 15, waiting: 3, in_selection: 4 }, { plazas: 25, occupied: 5, free_places: 20, waiting: 1, in_selection: 2 }],
      today)
    expect([f.total, f.interviewing, f.undecided, f.waiting]).toEqual([4, 2, 3, 4])
    expect(f.places).toEqual({ total: 50, occupied: 15, free: 35 })
    expect(f.attention.map((a) => a.id)).toEqual(['overdue', 'today', 'votes'])
    expect(f.byColumn.find((b) => b.id === 'entrevistados')?.value).toBe(2)
  })
  it('leaves places out when no intake overview could be read', () => {
    expect(selectionFigures([], [], today).places).toBeNull()
  })

  it('never shows a subtotal as the total when one of two intakes could not be read', () => {
    const f = selectionFigures([], [{ plazas: 25, occupied: 10, free_places: 15, waiting: 3, in_selection: 4 }, null], today)
    expect(f.places).toBeNull()
    expect(f.waiting).toBeNull()
    expect(f.unreadIntakes).toBe(1)
  })

  it('marks the counts as «at least» when the board returned its maximum of cards', () => {
    const many = Array.from({ length: 500 }, (_, i) => card('aspirantes', { application_id: `A${i}` }))
    expect(selectionFigures(many, [], today)).toMatchObject({ total: 500, truncated: true })
    expect(selectionFigures([card('aspirantes')], [], today).truncated).toBe(false)
  })

  it('finds every intake of the selection scopes, with or without cards on the board', () => {
    const calls = [{ id: 'C1', program_id: 'P-IA' }, { id: 'C2', program_id: 'P-IA' }, { id: 'C3', program_id: 'P-DATA' }]
    expect(callsInScope(calls, [{ scope_type: 'call', scope_id: 'C2' }])).toEqual(['C2'])
    expect(callsInScope(calls, [{ scope_type: 'program', scope_id: 'P-IA' }])).toEqual(['C1', 'C2'])
    expect(callsInScope(calls, [{ scope_type: 'global', scope_id: null }])).toEqual(['C1', 'C2', 'C3'])
    expect(callsInScope(calls, [])).toEqual([])
  })

  it('counts withdrawn applications on the board but limits places and waiting totals to the published catalogue', () => {
    const published = { id: 'C1', program_id: 'P-IA' }
    const withdrawn = { id: 'C9', program_id: 'P-IA' }
    const ids = callsInScope([published], [{ scope_type: 'program', scope_id: published.program_id }])
    expect(ids).toEqual([published.id])
    const overviews = new Map([
      [published.id, { plazas: 25, occupied: 10, free_places: 15, waiting: 3, in_selection: 4 }],
      [withdrawn.id, { plazas: 10, occupied: 3, free_places: 7, waiting: 1, in_selection: 1 }],
    ])
    const withdrawnCard = card('lista_espera', { call_id: withdrawn.id })
    const f = selectionFigures([withdrawnCard], ids.map((id) => overviews.get(id) ?? null), today)
    expect(f).toMatchObject({ total: 1, places: { total: 25, occupied: 10, free: 15 }, waiting: 3 })
  })
})

describe('teacher dashboard', () => {
  it('turns the cohort overview into attendance %, work to mark and competency levels', () => {
    const f = teacherFigures({
      attendance: { totals: { attendance_rate: 0.876, enrollments: 12, suppressed: false } },
      submissions: { assignments: [{ counts: { on_time: 5, late: 2, reviewed: 4, overdue: 1, pending: 4 } }, { counts: null }] },
      competencies: { suppressed: false, distribution: [{ codigo: 'C1', nombre: 'Python', counts: { level_1: 2, level_2: 5, level_3: 3, not_assessed: 2 } }] },
    } as never)
    expect(f).toMatchObject({ attendanceRate: 88, enrollments: 12, toReview: 3, overdue: 1 })
    expect(f?.competencies[0].levels).toEqual([2, 5, 3])
  })
  it('hides figures the server suppresses for small groups', () => {
    const f = teacherFigures({
      attendance: { totals: { attendance_rate: 0.9, enrollments: 3, suppressed: true } },
      submissions: { assignments: [] }, competencies: { suppressed: true, distribution: [] },
    } as never)
    expect(f).toMatchObject({ attendanceRate: null, enrollments: null, toReview: null, competencies: [] })
  })
  it('counts days to a date', () => { expect(daysUntil('2026-12-15', today)).toBe(12) })
})

describe('extra statistics', () => {
  it('counts active people per role and lists each member with their roles once', () => {
    const t = teamStats([
      { user_id: 'a', display_name: 'Ana', is_active: true, roles: [{ role: 'docente' }, { role: 'docente' }] },
      { user_id: 'b', display_name: 'Bea', is_active: true, roles: [{ role: 'captacion' }, { role: 'seleccion' }] },
      { user_id: 'c', display_name: 'Ciro', is_active: false, roles: [{ role: 'admin' }] },
    ] as never)
    expect(Object.fromEntries(t.byRole.map((b) => [b.id, b.value]))).toEqual({ admin: 0, captacion: 1, seleccion: 1, docente: 1, coordinacion: 0 })
    expect(t.members.map((m) => [m.name, m.roles.map((r) => r[0])])).toEqual([['Ana', ['Docente']], ['Bea', ['Captación', 'Selección']]])
  })

  it('groups the intake stages into readable steps and hides a step when any of its stages is hidden', () => {
    const f = intakeStages({ total: 62, suppressed: false, by_stage: [
      { stage: 'enviada', count: 28, suppressed: false }, { stage: 'requisitos_en_revision', count: 19, suppressed: false },
      { stage: 'convocada', count: 12, suppressed: false }, { stage: 'evaluacion_en_curso', count: null, suppressed: true },
      { stage: 'admitida', count: 4, suppressed: false },
    ] })
    expect(f.total).toBe(62)
    expect(Object.fromEntries(f.steps.map((s) => [s.id, s.value]))).toMatchObject({ received: 28, requirements: 19, interview: null, admitted: 4, waiting: 0 })
  })

  it('splits attendance days and lists submissions by activity', () => {
    expect(attendanceBreakdown({ suppressed: false, attended_days: 61.5, late_days: 0, justified_absence_days: 3, unjustified_absence_days: 1.5, unrecorded_days: 60.5 } as never)?.map((b) => b.value))
      .toEqual([61.5, 0, 3, 1.5, 60.5])
    expect(attendanceBreakdown({ suppressed: true } as never)).toBeNull()
    expect(submissionRows([{ assignment_id: 'A', title: 'Proyecto', due_at: '2026-11-13', counts: { on_time: 5, late: 2, overdue: 1, pending: 3, reviewed: 4 } }, { assignment_id: 'B', title: 'X', due_at: '', counts: null }] as never))
      .toEqual([{ id: 'A', title: 'Proyecto', dueAt: '2026-11-13', parts: [5, 2, 1, 3], reviewed: 4 }])
  })
})
