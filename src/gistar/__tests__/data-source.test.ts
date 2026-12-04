import { describe, expect, it } from 'vitest'
import { API_VIEWS, dataSourceFor } from '../../shared/api/config'
import { API_SCREENS } from '../apiScreens'
import { VIEWS } from '../config'

const ALL_VIEWS = Object.keys(VIEWS)

describe('dataSourceFor (KAN-89)', () => {
  it('keeps every view local when there is no API URL', () => {
    for (const view of ALL_VIEWS) expect(dataSourceFor(view, false)).toBe('local')
  })

  it('uses the API only for migrated views in API mode', () => {
    const apiViews = ALL_VIEWS.filter((view) => ['coder', 'coordinacion', 'docente'].some((role) => dataSourceFor(view, true, role) === 'api'))
    expect(apiViews.sort()).toEqual([...API_VIEWS].sort())
  })

  it('uses server deliveries for learners and teachers', () => {
    expect(dataSourceFor('entregas', true, 'coder')).toBe('api')
    expect(dataSourceFor('entregas', true, 'docente')).toBe('api')
    expect(dataSourceFor('entregas', false, 'coder')).toBe('local')
    expect(dataSourceFor('entregas', true)).toBe('local')
  })

  it('builds every home from the session in server mode and keeps the local prototype as it was', () => {
    for (const role of ['coordinacion', 'docente', 'coder', 'admin']) {
      expect(dataSourceFor('dashboard', true, role)).toBe('api')
      expect(dataSourceFor('dashboard', false, role)).toBe('local')
    }
  })

  it('treats unknown views as local, never as API', () => {
    expect(dataSourceFor('vista-inexistente', true)).toBe('local')
  })
})

describe('API view registry', () => {
  it('lists only views that exist in the menu configuration', () => {
    for (const view of API_VIEWS) expect(ALL_VIEWS).toContain(view)
  })

  it('has an API screen for every migrated view and none for local views', () => {
    expect(Object.keys(API_SCREENS).sort()).toEqual([...API_VIEWS].sort())
  })
})
