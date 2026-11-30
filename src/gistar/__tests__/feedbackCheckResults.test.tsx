import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  FeedbackCheckResults, MAX_CHECKS, describesResults, parseCheckResults, type ResultsDraft,
} from '../views/api/FeedbackCheckResults'

const draft = (passed: string, total: string): ResultsDraft => ({ passed, total })

describe('reading the typed results', () => {
  it.each([
    ['7', '10', { passed: 7, total: 10 }],
    ['0', '1', { passed: 0, total: 1 }],
    [String(MAX_CHECKS), String(MAX_CHECKS), { passed: MAX_CHECKS, total: MAX_CHECKS }],
  ])('accepts %s of %s', (passed, total, expected) => {
    expect(parseCheckResults(draft(passed, total))).toEqual(expected)
  })

  it.each([
    ['', '10'], ['7', ''], ['11', '10'], ['-1', '10'], ['0', '0'], ['1.5', '10'], ['1e1', '10'],
    ['1', String(MAX_CHECKS + 1)],
  ])('refuses %j of %j instead of guessing', (passed, total) => {
    expect(parseCheckResults(draft(passed, total))).toBeNull()
  })
})

describe('whether a version still describes the delivery', () => {
  it('matches only identical counts', () => {
    expect(describesResults({ passed: 7, total: 10 }, { passed: 7, total: 10 })).toBe(true)
    expect(describesResults({ passed: 7, total: 10 }, { passed: 9, total: 10 })).toBe(false)
    expect(describesResults({ passed: 7, total: 10 }, { passed: 7, total: 12 })).toBe(false)
  })

  it('is outdated when the delivery no longer has results', () => {
    expect(describesResults({ passed: 7, total: 10 }, null)).toBe(false)
  })
})

describe('results form', () => {
  const render = (over: {
    current?: { passed: number; total: number } | null; value?: ResultsDraft; disabled?: boolean
    editable?: boolean; outdated?: boolean
  } = {}) =>
    renderToStaticMarkup(
      <FeedbackCheckResults current={over.current ?? null} draft={over.value ?? draft('7', '10')}
        disabled={over.disabled ?? false} editable={over.editable ?? true} outdated={over.outdated ?? false}
        onDiscard={() => {}} onChange={() => {}} onSave={() => {}} />,
    )
  const submit = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? ''

  it('says there are no results, that a person types them and that no code is run', () => {
    const html = render()
    expect(html).toContain('Sin resultados')
    expect(html).toContain('EduGest no ejecuta el código')
    expect(html).toContain('Registrar resultados')
    expect(submit(html)).not.toContain('disabled=""')
  })

  it('offers a correction when results already exist', () => {
    const html = render({ current: { passed: 5, total: 10 } })
    expect(html).toContain('Registrados: 5 de 10 superadas.')
    expect(html).toContain('Corregir resultados')
  })

  it('explains an impossible count and does not let it be sent', () => {
    const html = render({ value: draft('11', '10') })
    expect(html).toContain('role="alert"')
    expect(submit(html)).toContain('disabled=""')
  })

  it('will not save numbers typed for an earlier delivery, and offers to discard them', () => {
    const html = render({ outdated: true })
    expect(html).toContain('La entrega cambió después de escribir estos números')
    expect(html).toContain('Descartar los números')
    expect(submit(html)).toContain('disabled=""')
    expect(html).toMatch(/<fieldset[^>]*disabled=""/)
  })

  it('offers no form once the delivery is reviewed', () => {
    const html = render({ current: { passed: 5, total: 10 }, editable: false })
    expect(html).toContain('no se pueden cambiar')
    expect(html).not.toContain('<form')
  })

  it('locks the fields while another change is pending', () => {
    const html = render({ disabled: true })
    expect(html).toMatch(/<fieldset[^>]*disabled=""/)
    expect(submit(html)).toContain('disabled=""')
  })
})
