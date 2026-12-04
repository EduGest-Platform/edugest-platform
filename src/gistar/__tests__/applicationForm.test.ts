import { describe, expect, it } from 'vitest'
import {
  applicationBody, birthYears, countryOptions, emptyApplicationForm, levelMessage, normalizePhone, toggleSituation, validateApplicationForm,
  type ApplicationFormState,
} from '../applicationForm'

const complete = (over: Partial<ApplicationFormState> = {}): ApplicationFormState => emptyApplicationForm({
  call_id: 'CONV-IA-2027A', nombre: 'Persona Sintética', email: 'persona@example.test', telefono: '+34 600 000 000',
  anio_nacimiento: '1998', nacionalidad: 'ES', pais_nacimiento: 'MA', genero: 'prefiero_no_decirlo', provincia: 'Madrid',
  motivacion: 'Quiero aprender a programar.', horas_semanales: '20', situacion: ['ninguna'], acepta_terminos: true,
  acepta_datos_sinteticos: true, ...over,
})

describe('application form rules', () => {
  it('accepts a complete form with every test question answered', () => {
    expect(validateApplicationForm(complete(), ['ia1', 'ia2'], { ia1: 'b', ia2: 'no_lo_se' })).toEqual({})
  })

  it('asks for every required field in plain Spanish', () => {
    const errors = validateApplicationForm(emptyApplicationForm(), null, {})
    expect(Object.keys(errors)).toEqual(expect.arrayContaining([
      'ins-call', 'ins-name', 'ins-email', 'ins-phone', 'ins-year', 'ins-nationality', 'ins-birth-country', 'ins-gender',
      'ins-province', 'ins-mot', 'ins-hours', 'ins-situation', 'ins-terms', 'ins-synthetic',
    ]))
    expect(errors['ins-phone']).toContain('+34')
  })

  it('keeps optional answers optional', () => {
    const errors = validateApplicationForm(complete({ experiencia_programacion: '', acceso_ordenador: '' }), null, {})
    expect(errors).toEqual({})
  })

  it('needs every test question answered, «don’t know» included', () => {
    expect(validateApplicationForm(complete(), ['ia1', 'ia2'], { ia1: 'b' })).toHaveProperty('ins-test')
    expect(validateApplicationForm(complete(), null, {})).not.toHaveProperty('ins-test')
  })

  it.each(['0', '61', '2.5', 'veinte'])('refuses %s weekly hours', (hours) => {
    expect(validateApplicationForm(complete({ horas_semanales: hours }), null, {})).toHaveProperty('ins-hours')
  })

  it('refuses a phone without international prefix and accepts spaces or dashes', () => {
    expect(validateApplicationForm(complete({ telefono: '600000000' }), null, {})).toHaveProperty('ins-phone')
    expect(normalizePhone('+34 600-000 (000)')).toBe('+34600000000')
  })

  it('keeps «none of the above» alone', () => {
    expect(toggleSituation(['discapacidad'], 'ninguna', true)).toEqual(['ninguna'])
    expect(toggleSituation(['ninguna'], 'discapacidad', true)).toEqual(['discapacidad'])
    expect(toggleSituation(['discapacidad', 'familia_monoparental'], 'discapacidad', false)).toEqual(['familia_monoparental'])
  })

  it('builds the request the API expects, with optional answers as null', () => {
    const body = applicationBody(complete({ experiencia_programacion: '  ' }), 'CONV-IA-2027A', { ia1: 'b' })
    expect(body.perfil).toMatchObject({ telefono: '+34600000000', anio_nacimiento: 1998, horas_semanales: 20, experiencia_programacion: null, acceso_ordenador: null, acepta_terminos: true })
    expect(body.prueba_nivel).toEqual({ ia1: 'b' })
    expect(applicationBody(complete(), 'CONV-IA-2027A', null).prueba_nivel).toBeNull()
  })

  it('lists birth years from 15 years ago back to 1930', () => {
    const years = birthYears(new Date('2026-11-30'))
    expect(years[0]).toBe(2011)
    expect(years.at(-1)).toBe(1930)
  })

  it('names countries in Spanish, sorted', () => {
    const countries = countryOptions()
    expect(countries.find((c) => c.code === 'ES')?.label).toBe('España')
    expect(countries.length).toBeGreaterThan(240)
  })

  it('describes the level as orientative, never as a decision', () => {
    const text = levelMessage({ level: 'intermedio', correct: 3, total: 5 })
    expect(text).toContain('intermedio')
    expect(text).toContain('No sirve para descartar a nadie')
  })
})
