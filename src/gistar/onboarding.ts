// First-sign-in guided tour: what each section is for, written for the person's role. Pure logic, no React.
import type { Role, View } from './types'

type Text = { es: string; en: string }
export type TourStep = {
  id: string
  /** CSS selector of the element to point at; none means a centred card. */
  target?: string
  title: Text
  body: Text
}

/** Bump the version when the tour changes enough that everyone should see it again. */
const TOUR_VERSION = 1
/** Automated browser journeys set this so the tour never covers the screen they are testing. */
export const TOUR_DISABLED_KEY = 'edugest.tour.disabled'

export const SECTION_TEXT: Record<View, { title: Text; body: Text }> = {
  dashboard: {
    title: { es: 'Inicio', en: 'Home' },
    body: { es: 'Tu punto de partida: lo que necesita tu atención hoy y accesos directos a lo que más usas.', en: 'Your starting point: what needs your attention today and shortcuts to what you use most.' },
  },
  eventos: {
    title: { es: 'Eventos', en: 'Events' },
    body: { es: 'Jornadas informativas, talleres y actividades: quién se apunta y quién asiste.', en: 'Open days, workshops and activities: who signs up and who attends.' },
  },
  calendario: {
    title: { es: 'Calendario', en: 'Calendar' },
    body: { es: 'Sesiones, entregas y fechas clave en un solo vistazo.', en: 'Sessions, deadlines and key dates at a glance.' },
  },
  programas: {
    title: { es: 'Programas', en: 'Programs' },
    body: { es: 'Las formaciones y sus convocatorias: fechas, plazas, requisitos y reglas de selección.', en: 'Courses and their intakes: dates, places, requirements and selection rules.' },
  },
  accesos: {
    title: { es: 'Personas y accesos', en: 'People and access' },
    body: { es: 'Invita al equipo y decide qué puede ver y hacer cada persona, y en qué programa o cohorte.', en: 'Invite the team and decide what each person can see and do, and in which programme or cohort.' },
  },
  competencias: {
    title: { es: 'Competencias', en: 'Competencies' },
    body: { es: 'El marco de competencias que se trabaja y se evalúa en cada formación.', en: 'The competency framework each course works on and assesses.' },
  },
  rubricas: {
    title: { es: 'Rúbricas', en: 'Rubrics' },
    body: { es: 'Criterios claros para corregir: todo el equipo evalúa con la misma vara.', en: 'Clear marking criteria, so the whole team assesses the same way.' },
  },
  auditoria: {
    title: { es: 'Auditoría', en: 'Audit' },
    body: { es: 'Quién hizo qué y cuándo. Cada decisión importante queda registrada.', en: 'Who did what and when. Every important decision is recorded.' },
  },
  candidaturas: {
    title: { es: 'Candidaturas', en: 'Applications' },
    body: { es: 'Los expedientes de quienes solicitan plaza: requisitos, contactos y próximas acciones.', en: 'The files of people applying: requirements, contacts and next actions.' },
  },
  cohortes: {
    title: { es: 'Cohortes', en: 'Cohorts' },
    body: { es: 'Los grupos en marcha: quién está matriculado, plazas y documentación.', en: 'Running groups: who is enrolled, places and paperwork.' },
  },
  tablero: {
    title: { es: 'Tablero de programas', en: 'Program board' },
    body: { es: 'Mueve cada candidatura entre etapas, como en un tablero de tarjetas. Valoras con criterios y la decisión siempre es de una persona.', en: 'Move each application between stages, like a card board. You score with criteria and a person always makes the decision.' },
  },
  documentos: {
    title: { es: 'Documentos del asistente', en: 'Assistant documents' },
    body: { es: 'Los documentos que el asistente puede consultar para responder.', en: 'The documents the assistant can read to answer questions.' },
  },
  analitica: {
    title: { es: 'Analítica del grupo', en: 'Group analytics' },
    body: { es: 'Cómo avanza el grupo. Las señales de riesgo son sugerencias: tú decides qué hacer.', en: 'How the group is doing. Risk signals are suggestions: you decide what to do.' },
  },
  alumnado: {
    title: { es: 'Alumnado', en: 'Students' },
    body: { es: 'Tu lista de estudiantes y el acceso a la ficha de cada persona.', en: 'Your student list and each person’s profile.' },
  },
  ficha: {
    title: { es: 'Ficha', en: 'Profile' },
    body: { es: 'Todo sobre una persona: progreso, entregas y asistencia.', en: 'Everything about one person: progress, submissions and attendance.' },
  },
  asistencia: {
    title: { es: 'Asistencia', en: 'Attendance' },
    body: { es: 'Pasa lista en segundos: asistencia completa, media o ausencia.', en: 'Take attendance in seconds: full, half or absent.' },
  },
  entregas: {
    title: { es: 'Entregas', en: 'Submissions' },
    body: { es: 'Los trabajos, su estado y la corrección con rúbrica.', en: 'Assignments, their status and rubric-based marking.' },
  },
  alertas: {
    title: { es: 'Alertas', en: 'Alerts' },
    body: { es: 'Avisos de quién puede necesitar apoyo. Son sugerencias para revisar, nunca decisiones.', en: 'Signals about who may need support. They are suggestions to review, never decisions.' },
  },
  asistente: {
    title: { es: 'Asistente', en: 'Assistant' },
    body: { es: 'Pregunta sobre el curso y te responde con los documentos oficiales.', en: 'Ask about the course and it answers from the official documents.' },
  },
  progreso: {
    title: { es: 'Mi progreso', en: 'My progress' },
    body: { es: 'Cómo vas: competencias, entregas y asistencia.', en: 'How you are doing: competencies, submissions and attendance.' },
  },
  inscripcion: {
    title: { es: 'Inscripción', en: 'Registration' },
    body: { es: 'Solicita plaza en una formación.', en: 'Apply for a place on a course.' },
  },
  candidatura: {
    title: { es: 'Mi candidatura', en: 'My application' },
    body: { es: 'En qué punto está tu solicitud.', en: 'Where your application stands.' },
  },
}

const ROLE_WELCOME: Record<Role, Text> = {
  admin: { es: 'Configuras programas, equipos y accesos para que todo funcione.', en: 'You set up programmes, teams and access so everything runs.' },
  docente: { es: 'Acompañas a tu grupo: asistencia, entregas y apoyo a quien lo necesita.', en: 'You support your group: attendance, submissions and help for whoever needs it.' },
  coder: { es: 'Aquí sigues tu formación: tu progreso, tus entregas y tu calendario.', en: 'Here you follow your course: your progress, submissions and calendar.' },
  aspirante: { es: 'Aquí sigues tu solicitud de plaza.', en: 'Here you follow your application.' },
  fundacion: { es: 'Acompañas a quienes solicitan plaza, desde el primer contacto hasta la entrevista.', en: 'You guide applicants from first contact to the interview.' },
  seleccion: { es: 'Valoras candidaturas con criterios comunes y decides en equipo.', en: 'You assess applications with shared criteria and decide as a team.' },
  coordinacion: { es: 'Coordinas cohortes, plazas y el paso de candidatura a matrícula.', en: 'You coordinate cohorts, places and the step from application to enrolment.' },
}

export const navTarget = (view: View) => `[data-tour="nav-${view}"]`

/**
 * The tour for one role: a welcome, one stop per section in their menu, then settings, assistant and help.
 * `menuLabel` gives the name the menu shows, so the card title always matches the highlighted item.
 */
export function tourSteps(role: Role, menu: readonly View[], roleName: Text, menuLabel?: (view: View) => Text): TourStep[] {
  return [
    {
      id: 'welcome',
      title: { es: 'Te damos la bienvenida a EduGest', en: 'Welcome to EduGest' },
      body: {
        es: `Entras como ${roleName.es}. ${ROLE_WELCOME[role].es} En un minuto te enseñamos dónde está cada cosa.`,
        en: `You are signed in as ${roleName.en}. ${ROLE_WELCOME[role].en} In one minute we will show you where everything is.`,
      },
    },
    ...menu.map((view) => ({ id: `nav-${view}`, target: navTarget(view), ...SECTION_TEXT[view], ...(menuLabel ? { title: menuLabel(view) } : {}) })),
    {
      id: 'settings',
      target: '[data-tour="settings"]',
      title: { es: 'Ajustes', en: 'Settings' },
      body: { es: 'Cambia el idioma, activa el modo noche o cierra sesión desde aquí.', en: 'Change the language, switch on night mode or sign out from here.' },
    },
    {
      id: 'assistant',
      target: '[data-tour="assistant"]',
      title: { es: 'Siempre a mano', en: 'Always at hand' },
      body: { es: 'El asistente te acompaña en todas las pantallas. Pregúntale lo que necesites.', en: 'The assistant is with you on every screen. Ask it whatever you need.' },
    },
    {
      id: 'help',
      target: '[data-tour="help"]',
      title: { es: '¿Necesitas ayuda?', en: 'Need help?' },
      body: { es: 'El manual de usuario y esta guía están siempre aquí abajo.', en: 'The user manual and this guide are always down here.' },
    },
    {
      id: 'done',
      title: { es: '¡Todo listo!', en: 'All set!' },
      body: { es: 'Ya conoces EduGest. Empieza por Inicio: allí verás lo que necesita tu atención.', en: 'You now know EduGest. Start with Home: it shows what needs your attention.' },
    },
  ]
}

export function tourKey(personId: string, role: Role) {
  return `edugest.tour.v${TOUR_VERSION}.${personId}.${role}`
}

/** Storage can be missing or blocked: then the tour simply does not open by itself. */
export function shouldOfferTour(storage: Pick<Storage, 'getItem'> | null, personId: string, role: Role): boolean {
  try {
    if (!storage || storage.getItem(TOUR_DISABLED_KEY)) return false
    return !storage.getItem(tourKey(personId, role))
  } catch {
    return false
  }
}

export function rememberTourSeen(storage: Pick<Storage, 'setItem'> | null, personId: string, role: Role) {
  try {
    storage?.setItem(tourKey(personId, role), new Date().toISOString())
  } catch {
    // Not remembering only means the tour may open again next time.
  }
}

export type Rect = { top: number; left: number; width: number; height: number }
export type CardPlacement = { mode: 'centre' } | { mode: 'sheet' } | { mode: 'float'; top: number; left: number }

/** Where the explanation card goes: beside the element when it fits, else below or above it, and as a sheet on phones. */
export function placeCard(target: Rect | null, viewport: { width: number; height: number }, card = { width: 360, height: 230 }, gap = 18): CardPlacement {
  if (!target) return { mode: 'centre' }
  if (viewport.width < 768) return { mode: 'sheet' }
  const clampTop = (top: number) => Math.min(Math.max(16, top), viewport.height - card.height - 16)
  const clampLeft = (left: number) => Math.min(Math.max(16, left), viewport.width - card.width - 16)
  if (target.left + target.width + gap + card.width <= viewport.width - 16)
    return { mode: 'float', top: clampTop(target.top + target.height / 2 - card.height / 2), left: target.left + target.width + gap }
  if (target.top + target.height + gap + card.height <= viewport.height - 16)
    return { mode: 'float', top: target.top + target.height + gap, left: clampLeft(target.left + target.width - card.width) }
  return { mode: 'float', top: clampTop(target.top - gap - card.height), left: clampLeft(target.left + target.width - card.width) }
}
