import { afterEach, describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { localizedRecord, setCurrentLanguage, tr, withTexts } from '../i18n'
import { LanguageContext } from '../components/AppearanceControls'
import { BoardColumns } from '../views/api/BoardView'
import { COLUMNS, LABEL_TEXT, type Card } from '../board'
import { loginErrorText } from '../../shared/api/session'

afterEach(() => setCurrentLanguage('es'))

describe('i18n helpers', () => {
  it('tr follows the current language', () => {
    expect(tr('Hola', 'Hello')).toBe('Hola')
    setCurrentLanguage('en')
    expect(tr('Hola', 'Hello')).toBe('Hello')
  })

  it('localizedRecord answers in the language at read time', () => {
    const texts = localizedRecord({ yes: ['Sí', 'Yes'] })
    expect(texts.yes).toBe('Sí')
    setCurrentLanguage('en')
    expect(texts.yes).toBe('Yes')
    expect(Object.keys(texts)).toEqual(['yes'])
  })

  it('withTexts keeps fixed values and translates the rest', () => {
    const item = withTexts({ id: 'x' }, { title: ['Título', 'Title'] })
    setCurrentLanguage('en')
    expect(item).toEqual({ id: 'x', title: 'Title' })
  })

  it('board tables switch language', () => {
    setCurrentLanguage('en')
    expect(COLUMNS[0].title).toBe('1 · Applicants')
    expect(LABEL_TEXT.pendiente_de_llamada).toBe('Call pending')
  })
})

describe('the board renders in English', () => {
  it('shows English column titles, labels and counts', () => {
    setCurrentLanguage('en')
    const card = {
      application_id: 'a1', name: 'Persona Sintética', codigo: 'IA27A-0001', call_id: 'c', call_name: 'Convocatoria',
      column: 'aspirantes', stage: 'enviada', labels: ['pendiente_de_llamada'], marks: [], votes: [], quorum: 2,
      observations: 0, viewers: [], next_action_owner: null, can_edit: true, can_open_dossier: true,
    } as unknown as Card
    const html = renderToStaticMarkup(
      <LanguageContext.Provider value="en"><BoardColumns cards={[card]} onlyColumn="" onOpen={() => {}} /></LanguageContext.Provider>,
    )
    expect(html).toContain('1 · Applicants')
    expect(html).toContain('Call pending')
    expect(html).toContain('0 observations')
    expect(html).not.toContain('Sin tarjetas')
  })
})

describe('sign-in errors', () => {
  it('uses our own text for wrong credentials, in the chosen language', () => {
    expect(loginErrorText(401, { detail: 'Credenciales no válidas' })).toBe('Credenciales no válidas.')
    setCurrentLanguage('en')
    expect(loginErrorText(401, { detail: 'Credenciales no válidas' })).toBe('Invalid email or password.')
    expect(loginErrorText(429, undefined)).toMatch(/too many requests/)
  })
})
