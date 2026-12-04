import { describe, expect, it } from 'vitest'
import { MENUS } from '../config'
import { FLOW_GUIDES, SECTION_TOURS, placeCard, rememberTourSeen, shouldOfferTour, tourKey, tourSteps, TOUR_DISABLED_KEY } from '../onboarding'

const memory = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

describe('first-sign-in tour', () => {
  it('welcomes the role, stops at every section of its menu, then settings, assistant, help and the end', () => {
    const steps = tourSteps('docente', MENUS.docente, { es: 'Docente', en: 'Teacher' })
    expect(steps[0].body.es).toContain('Entras como Docente')
    expect(steps.slice(1, 1 + MENUS.docente.length).map((s) => s.target)).toEqual(MENUS.docente.map((v) => `[data-tour="nav-${v}"]`))
    expect(steps.slice(-4).map((s) => s.id)).toEqual(['settings', 'assistant', 'help', 'done'])
    expect(steps.every((s) => s.title.es && s.title.en && s.body.es && s.body.en)).toBe(true)
  })

  it('titles each stop with the name the menu shows', () => {
    const steps = tourSteps('docente', ['alertas'], { es: 'Docente', en: 'Teacher' }, () => ({ es: 'Tutoría y alertas', en: 'Tutoring and alerts' }))
    expect(steps[1].title).toEqual({ es: 'Tutoría y alertas', en: 'Tutoring and alerts' })
  })

  it('opens once per person and role, never when disabled, and never if storage fails', () => {
    const storage = memory()
    expect(shouldOfferTour(storage, 'u1', 'admin')).toBe(true)
    rememberTourSeen(storage, 'u1', 'admin')
    expect(storage.getItem(tourKey('u1', 'admin'))).toBeTruthy()
    expect(shouldOfferTour(storage, 'u1', 'admin')).toBe(false)
    expect(shouldOfferTour(storage, 'u1', 'docente')).toBe(true)
    storage.setItem(TOUR_DISABLED_KEY, '1')
    expect(shouldOfferTour(storage, 'u2', 'admin')).toBe(false)
    expect(shouldOfferTour({ getItem: () => { throw new Error('blocked') } }, 'u3', 'admin')).toBe(false)
    expect(shouldOfferTour(null, 'u3', 'admin')).toBe(false)
  })

  it('puts the card beside the element, below it when there is no room, and as a sheet on phones', () => {
    const viewport = { width: 1280, height: 800 }
    expect(placeCard(null, viewport)).toEqual({ mode: 'centre' })
    expect(placeCard({ top: 200, left: 12, width: 230, height: 40 }, viewport)).toEqual({ mode: 'float', top: 105, left: 260 })
    expect(placeCard({ top: 10, left: 900, width: 360, height: 40 }, viewport)).toEqual({ mode: 'float', top: 68, left: 900 })
    expect(placeCard({ top: 200, left: 12, width: 230, height: 40 }, { width: 390, height: 800 })).toEqual({ mode: 'sheet' })
  })
})

describe('section guides', () => {
  it('give every section stop a target, its section and both languages', () => {
    const steps = Object.values(SECTION_TOURS).flat()
    expect(steps.length).toBeGreaterThan(20)
    expect(steps.every((s) => s!.target && s!.view && s!.title.es && s!.title.en && s!.body.es && s!.body.en)).toBe(true)
    expect(new Set(steps.map((s) => s!.id)).size).toBe(steps.length)
  })

  it('are remembered apart from the main tour, per section', () => {
    const storage = memory()
    rememberTourSeen(storage, 'u1', 'docente')
    expect(shouldOfferTour(storage, 'u1', 'docente', 'asistencia')).toBe(true)
    rememberTourSeen(storage, 'u1', 'docente', 'asistencia')
    expect(shouldOfferTour(storage, 'u1', 'docente', 'asistencia')).toBe(false)
    expect(shouldOfferTour(storage, 'u1', 'docente', 'entregas')).toBe(true)
  })

  it('adds the dashboard blocks to the main tour', () => {
    const ids = tourSteps('admin', ['dashboard'], { es: 'Administración', en: 'Administration' }).map((s) => s.id)
    expect(ids).toEqual(['welcome', 'nav-dashboard', 'dashboard-figures', 'dashboard-attention', 'dashboard-chart', 'settings', 'assistant', 'help', 'done'])
  })
})

describe('admission journey guides', () => {
  it('cover the vote, the accepted place and the accreditation, each with its own trigger and both languages', () => {
    expect(FLOW_GUIDES.map((flow) => flow.id)).toEqual(['flow-admission', 'flow-acceptance', 'flow-accreditation'])
    for (const flow of FLOW_GUIDES) {
      expect(flow.steps[0].target).toBe(flow.trigger)
      expect(flow.steps.every((s) => s.target && s.title.es && s.title.en && s.body.es && s.body.en)).toBe(true)
    }
    const ids = FLOW_GUIDES.flatMap((flow) => flow.steps.map((s) => s.id))
    expect(new Set(ids).size).toBe(ids.length)
  })
})
