import type { Schemas } from '../shared/api/client'

/**
 * Rules of the public application form (KAN-42, fields validated in KAN-231).
 * Pure functions so they can be tested without React. The server checks everything again.
 */

type Profile = Schemas['IntakeProfileIn']
export type Gender = Profile['genero']
export type ComputerAccess = NonNullable<Profile['acceso_ordenador']>
export type Situation = Profile['situacion'][number]
export type Availability = 'Mañana' | 'Tarde' | 'Flexible'
export type KnowledgeLevel = Schemas['KnowledgeResult']['level']

/** Picks the Spanish or the English text (same shape as useTranslation). Spanish is the default. */
export type Translate = (es: string, en: string) => string
const spanish: Translate = (es) => es

export const GENDER_OPTIONS: { id: Gender; label: string; en: string }[] = [
  { id: 'mujer', label: 'Mujer', en: 'Woman' },
  { id: 'hombre', label: 'Hombre', en: 'Man' },
  { id: 'otro_no_binario', label: 'Otro (no binario)', en: 'Other (non-binary)' },
  { id: 'prefiero_no_decirlo', label: 'Prefiero no identificarme', en: 'Prefer not to say' },
]

export const COMPUTER_OPTIONS: { id: ComputerAccess; label: string; en: string }[] = [
  { id: 'propio', label: 'Tengo ordenador propio', en: 'I have my own computer' },
  { id: 'prestado', label: 'Uso un ordenador prestado', en: 'I use a borrowed computer' },
  { id: 'ninguno', label: 'No tengo ordenador', en: 'I have no computer' },
]

export const SITUATION_OPTIONS: { id: Situation; label: string; en: string }[] = [
  { id: 'desempleo_larga_duracion', label: 'Desempleo de larga duración', en: 'Long-term unemployment' },
  { id: 'familia_monoparental', label: 'Familia monoparental', en: 'Single-parent family' },
  { id: 'migrante_o_refugiada', label: 'Persona migrante o refugiada', en: 'Migrant or refugee' },
  { id: 'discapacidad', label: 'Discapacidad', en: 'Disability' },
  { id: 'acceso_limitado_recursos', label: 'Acceso limitado a recursos', en: 'Limited access to resources' },
  { id: 'ninguna', label: 'Ninguna de las anteriores', en: 'None of the above' },
]

export const PROVINCES = [
  'A Coruña', 'Álava', 'Albacete', 'Alicante', 'Almería', 'Asturias', 'Ávila', 'Badajoz', 'Barcelona', 'Bizkaia', 'Burgos',
  'Cáceres', 'Cádiz', 'Cantabria', 'Castellón', 'Ceuta', 'Ciudad Real', 'Córdoba', 'Cuenca', 'Gipuzkoa', 'Girona', 'Granada',
  'Guadalajara', 'Huelva', 'Huesca', 'Illes Balears', 'Jaén', 'La Rioja', 'Las Palmas', 'León', 'Lleida', 'Lugo', 'Madrid',
  'Málaga', 'Melilla', 'Murcia', 'Navarra', 'Ourense', 'Palencia', 'Pontevedra', 'Salamanca', 'Santa Cruz de Tenerife',
  'Segovia', 'Sevilla', 'Soria', 'Tarragona', 'Teruel', 'Toledo', 'Valencia', 'Valladolid', 'Zamora', 'Zaragoza',
  'Fuera de España',
]

// ISO 3166-1 alpha-2. Names come from the browser in the page language, so no hand-written country list can go stale.
const COUNTRY_CODES = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF ' +
  'CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH ' +
  'GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW ' +
  'KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG ' +
  'NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN ' +
  'SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ' +
  'ZA ZM ZW'
).split(' ')

export function countryOptions(locale = 'es'): { code: string; label: string }[] {
  const names = new Intl.DisplayNames([locale], { type: 'region' })
  return COUNTRY_CODES.map((code) => ({ code, label: names.of(code) ?? code })).sort((a, b) => a.label.localeCompare(b.label, locale))
}

/** Years shown in the list: from 15 years ago back to 1930. The minimum age of each call is checked by a person. */
export function birthYears(today = new Date()): number[] {
  const newest = Math.min(today.getFullYear() - 15, 2015)
  return Array.from({ length: newest - 1930 + 1 }, (_, i) => newest - i)
}

/** «Ninguna de las anteriores» goes alone: ticking it clears the rest, ticking another clears it. */
export function toggleSituation(current: Situation[], option: Situation, checked: boolean): Situation[] {
  if (!checked) return current.filter((s) => s !== option)
  if (option === 'ninguna') return ['ninguna']
  return [...current.filter((s) => s !== 'ninguna' && s !== option), option]
}

export interface ApplicationFormState {
  call_id: string
  nombre: string
  email: string
  telefono: string
  anio_nacimiento: string
  nacionalidad: string
  pais_nacimiento: string
  genero: Gender | ''
  provincia: string
  motivacion: string
  experiencia_programacion: string
  disponibilidad: Availability
  horas_semanales: string
  acceso_ordenador: ComputerAccess | ''
  situacion: Situation[]
  acepta_terminos: boolean
  acepta_datos_sinteticos: boolean
}

export function emptyApplicationForm(seed: Partial<ApplicationFormState> = {}): ApplicationFormState {
  return {
    call_id: '', nombre: '', email: '', telefono: '', anio_nacimiento: '', nacionalidad: '', pais_nacimiento: '', genero: '',
    provincia: '', motivacion: '', experiencia_programacion: '', disponibilidad: 'Mañana', horas_semanales: '', acceso_ordenador: '',
    situacion: [], acepta_terminos: false, acepta_datos_sinteticos: false, ...seed,
  }
}

const E164 = /^\+[1-9]\d{6,14}$/

export function normalizePhone(value: string): string {
  return value.replace(/[\s\-()]/g, '')
}

/**
 * Field id → message in plain Spanish. Empty when the form can be sent.
 * `questions` are the ids of the course test, or null when the course has no test.
 */
export function validateApplicationForm(
  f: ApplicationFormState, questions: string[] | null, answers: Record<string, string>, t: Translate = spanish,
): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!f.call_id) errors['ins-call'] = t('Elige la formación a la que quieres apuntarte.', 'Choose the course you want to apply for.')
  if (f.nombre.trim().length < 2) errors['ins-name'] = t('Escribe tu nombre y apellidos.', 'Write your full name.')
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) errors['ins-email'] = t('Escribe un correo válido, por ejemplo nombre@example.test.', 'Write a valid email, for example name@example.test.')
  if (!E164.test(normalizePhone(f.telefono))) errors['ins-phone'] = t('Escribe el teléfono con prefijo, por ejemplo +34 600 000 000.', 'Write your phone with the country code, for example +34 600 000 000.')
  if (!f.anio_nacimiento) errors['ins-year'] = t('Elige tu año de nacimiento.', 'Choose your year of birth.')
  if (!f.nacionalidad) errors['ins-nationality'] = t('Elige tu nacionalidad.', 'Choose your nationality.')
  if (!f.pais_nacimiento) errors['ins-birth-country'] = t('Elige tu país de nacimiento.', 'Choose your country of birth.')
  if (!f.genero) errors['ins-gender'] = t('Elige una opción. Puedes elegir «Prefiero no identificarme».', 'Choose an option. You can choose «Prefer not to say».')
  if (!f.provincia) errors['ins-province'] = t('Elige dónde vives.', 'Choose where you live.')
  if (f.motivacion.trim().length < 10) errors['ins-mot'] = t('Cuéntanos con al menos 10 caracteres por qué quieres hacer esta formación.', 'Tell us in at least 10 characters why you want to take this course.')
  const hours = Number(f.horas_semanales)
  if (!Number.isInteger(hours) || hours < 1 || hours > 60) errors['ins-hours'] = t('Escribe cuántas horas por semana puedes dedicar (de 1 a 60).', 'Write how many hours a week you can give (1 to 60).')
  if (!f.situacion.length) errors['ins-situation'] = t('Marca al menos una opción. Si no te corresponde ninguna, marca «Ninguna de las anteriores».', 'Tick at least one option. If none applies to you, tick «None of the above».')
  if (questions && questions.some((id) => !answers[id])) errors['ins-test'] = t('Responde todas las preguntas. Si no sabes una, elige «Todavía no lo sé».', 'Answer every question. If you do not know one, choose «Todavía no lo sé» (I don\'t know yet).')
  if (!f.acepta_terminos) errors['ins-terms'] = t('Acepta las condiciones para enviar tu solicitud.', 'Accept the terms to send your application.')
  if (!f.acepta_datos_sinteticos) errors['ins-synthetic'] = t('Confirma que usas solo datos de prueba.', 'Confirm that you only use test data.')
  return errors
}

export function applicationBody(
  f: ApplicationFormState, callId: string, answers: Record<string, string> | null,
): Schemas['ApplicationCreate'] {
  return {
    call_id: callId,
    nombre: f.nombre.trim(),
    email: f.email.trim(),
    motivacion: f.motivacion.trim(),
    disponibilidad: f.disponibilidad,
    acepta_datos_sinteticos: true,
    perfil: {
      telefono: normalizePhone(f.telefono),
      anio_nacimiento: Number(f.anio_nacimiento),
      provincia: f.provincia,
      horas_semanales: Number(f.horas_semanales),
      experiencia_programacion: f.experiencia_programacion.trim() || null,
      acceso_ordenador: f.acceso_ordenador || null,
      nacionalidad: f.nacionalidad,
      pais_nacimiento: f.pais_nacimiento,
      genero: f.genero as Gender,
      situacion: f.situacion,
      acepta_terminos: true,
    },
    prueba_nivel: answers,
  }
}

export const LEVEL_TEXT: Record<KnowledgeLevel, { es: string; en: string }> = {
  inicial: { es: 'Inicial', en: 'Beginner' },
  intermedio: { es: 'Intermedio', en: 'Intermediate' },
  avanzado: { es: 'Avanzado', en: 'Advanced' },
}

/** What the applicant reads about their result: orientative, never a decision. */
export function levelMessage(result: Schemas['KnowledgeResult'], t: Translate = spanish): string {
  const level = LEVEL_TEXT[result.level]
  return t(
    `Tu nivel orientativo es ${level.es.toLowerCase()} (${result.correct} de ${result.total} respuestas correctas). No sirve para descartar a nadie: el equipo lo tiene en cuenta junto con el resto de tu solicitud.`,
    `Your orientative level is ${level.en.toLowerCase()} (${result.correct} of ${result.total} correct answers). It never rules anyone out: the team considers it together with the rest of your application.`,
  )
}
