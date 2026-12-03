// First-sign-in guided tour: what each section is for, written for the person's role. Pure logic, no React.
import type { Role, View } from './types'

type Text = { es: string; en: string }
export type TourStep = {
  id: string
  /** The section a step belongs to, for its icon. */
  view?: View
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
    body: { es: 'Conversaciones del equipo sobre cada programa: dudas, acuerdos y seguimiento compartido.', en: 'Team conversations about each programme: questions, agreements and shared follow-up.' },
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

const step = (view: View, id: string, target: string, es: [string, string], en: [string, string]): TourStep =>
  ({ id: `${view}-${id}`, view, target, title: { es: es[0], en: en[0] }, body: { es: es[1], en: en[1] } })

/** The home dashboard blocks; steps whose block is not on screen are skipped. */
const DASHBOARD_STEPS: TourStep[] = [
  step('dashboard', 'figures', '[data-tour="dash-figures"]',
    ['Tus cifras de un vistazo', 'Lo más importante de tu trabajo hoy. Pulsa cualquier cifra para ir al detalle.'],
    ['Your figures at a glance', 'The most important numbers for your work today. Click any of them to see the detail.']),
  step('dashboard', 'attention', '[data-tour="dash-attention"]',
    ['Necesita tu atención', 'Lo que conviene revisar primero, con un enlace directo a cada cosa.'],
    ['Needs your attention', 'What to look at first, with a direct link to each item.']),
  step('dashboard', 'chart', '[data-tour="dash-chart"]',
    ['Cómo va todo', 'Un gráfico sencillo con la evolución. Solo totales del grupo, nunca datos de una persona.'],
    ['How things are going', 'A simple chart of how things evolve. Group totals only, never one person’s data.']),
]

/**
 * Short guides shown the first time someone opens a section: 3–5 stops on its main parts. A view used by several roles
 * (Entregas for teachers and coders) lists the parts of both; only those on screen are shown.
 */
export const SECTION_TOURS: Partial<Record<View, TourStep[]>> = {
  asistencia: [
    step('asistencia', 'cohort', '#attendance-cohort',
      ['Elige tu cohorte', 'Todo lo que ves debajo es de la cohorte que elijas aquí.'],
      ['Choose your cohort', 'Everything below belongs to the cohort you pick here.']),
    step('asistencia', 'summary', '[data-tour="attendance-summary"]',
      ['El resumen del grupo', 'Días asistidos, retrasos y ausencias de cada persona. Jornada completa = 1, media = 0,5.'],
      ['The group summary', 'Attended days, late arrivals and absences per person. Full day = 1, half day = 0.5.']),
    step('asistencia', 'session', 'main form:has(#attendance-date)',
      ['Crea la sesión del día', 'Elige la fecha y si es jornada completa o media.'],
      ['Create today’s session', 'Pick the date and whether it is a full or half day.']),
    step('asistencia', 'record', 'main form:has(#attendance-session)',
      ['Pasa lista o corrige', 'Marca a cada persona. Si corriges algo, queda guardado quién, cuándo y por qué.'],
      ['Take attendance or correct it', 'Mark each person. Any correction keeps who, when and why.']),
  ],
  alertas: [
    step('alertas', 'cohort', '#risk-cohort',
      ['Elige la cohorte', 'Las alertas se revisan cohorte a cohorte.'],
      ['Choose the cohort', 'Alerts are reviewed one cohort at a time.']),
    step('alertas', 'state', '#risk-state',
      ['Filtra por estado', 'Pendientes, en revisión o cerradas.'],
      ['Filter by state', 'Pending, in review or closed.']),
    step('alertas', 'list', '[data-tour="risk-list"]',
      ['Una sugerencia, no una decisión', 'Cada alerta muestra su evidencia. Tú decides si actuar y registras la intervención.'],
      ['A suggestion, not a decision', 'Each alert shows its evidence. You decide whether to act and record what you did.']),
  ],
  entregas: [
    step('entregas', 'cohort', '#feedback-cohort',
      ['Elige la cohorte', 'Ves las actividades y entregas de esta cohorte.'],
      ['Choose the cohort', 'You see this cohort’s activities and submissions.']),
    step('entregas', 'activities', '[data-tour="teacher-activities"]',
      ['Tus actividades', 'Crea una actividad con su fecha de entrega y su rúbrica.'],
      ['Your activities', 'Create an activity with its due date and rubric.']),
    step('entregas', 'queue', '[data-tour="feedback-queue"]',
      ['Entregas para revisar', 'El asistente puede proponer un borrador de feedback. Tú lo revisas, lo cambias y lo apruebas.'],
      ['Submissions to review', 'The assistant can draft feedback. You review it, edit it and approve it.']),
    step('entregas', 'enrollment', '#delivery-enrollment',
      ['Tu formación', 'Si tienes más de una matrícula, elige aquí cuál ver.'],
      ['Your course', 'If you are enrolled in more than one, choose which one to see.']),
    step('entregas', 'filter', '#delivery-filter',
      ['Filtra tus actividades', 'Mira todas o solo las pendientes.'],
      ['Filter your activities', 'See them all or only the pending ones.']),
    step('entregas', 'deliver', '[data-tour="learner-delivery"]',
      ['Entrega tu trabajo', 'Cada actividad dice su fecha. Registra tu entrega y aquí verás el feedback.'],
      ['Hand in your work', 'Each activity shows its due date. Submit it here and you will see the feedback.']),
  ],
  progreso: [
    step('progreso', 'enrollment', '#learner-enrollment',
      ['Tu formación', 'Elige la matrícula que quieres ver.'],
      ['Your course', 'Choose the enrolment you want to see.']),
    step('progreso', 'attendance', '[data-tour="progress-attendance"]',
      ['Tu asistencia', 'Cuántos días has venido, con retrasos y ausencias justificadas.'],
      ['Your attendance', 'How many days you attended, with late arrivals and justified absences.']),
    step('progreso', 'competencies', '[data-tour="progress-competencies"]',
      ['Tus competencias', 'Tu nivel en cada competencia del curso: 1, 2 o 3.'],
      ['Your competencies', 'Your level in each course competency: 1, 2 or 3.']),
    step('progreso', 'portfolio', '[data-tour="portfolio"]',
      ['Tu portfolio', 'Enlaza tu repositorio de GitHub para que el equipo vea tus proyectos.'],
      ['Your portfolio', 'Link your GitHub repository so the team can see your projects.']),
  ],
  asistente: [
    step('asistente', 'chat', 'main [aria-label="Chat de EduGest"]',
      ['Habla con el asistente', 'Responde con los documentos oficiales del curso y te dice de dónde sale cada respuesta.'],
      ['Talk to the assistant', 'It answers from the official course documents and tells you where each answer comes from.']),
    step('asistente', 'question', '#assistant-question',
      ['Escribe tu pregunta', 'Por ejemplo: «¿Cuándo es la próxima entrega?» o «¿Qué pasa si falto un día?».'],
      ['Type your question', 'For example: “When is the next deadline?” or “What happens if I miss a day?”.']),
    step('asistente', 'send', 'main form:has(#assistant-question) button[type="submit"]',
      ['Envía y comprueba', 'La respuesta trae citas. Si algo no está en los documentos, te lo dice.'],
      ['Send and check', 'The answer comes with citations. If something is not in the documents, it says so.']),
  ],
  candidaturas: [
    step('candidaturas', 'mode', 'main [aria-label="Modo de vista"]',
      ['Lista o tablero', 'Trabaja con la lista de expedientes o cambia al tablero de etapas.'],
      ['List or board', 'Work with the list of files or switch to the stage board.']),
    step('candidaturas', 'board-switch', 'main [aria-label="Modo de vista"] button:last-child',
      ['El tablero de etapas', 'En «Tablero» mueves las candidaturas entre etapas como tarjetas, valoras con criterios y votas.'],
      ['The stage board', 'In «Board» you move applications between stages as cards, score them with criteria and vote.']),
    step('candidaturas', 'search', '#application-search',
      ['Busca y filtra', 'Por nombre, convocatoria o etapa.'],
      ['Search and filter', 'By name, intake or stage.']),
    step('candidaturas', 'list', '[data-tour="applications-list"]',
      ['Abre un expediente', 'En la ficha verás el historial LMS, los requisitos y las próximas acciones.'],
      ['Open a file', 'Its page shows the LMS history, requirements and next actions.']),
    step('candidaturas', 'board-filters', '[aria-label="Filtrar el tablero"]',
      ['Encuentra candidaturas', 'Busca por nombre o filtra por convocatoria, columna, marca o responsable.'],
      ['Find applications', 'Search by name or filter by intake, column, mark or owner.']),
    step('candidaturas', 'board-column', 'main section[aria-label^="1 ·"]',
      ['Cada columna es una etapa', 'Las candidaturas entran solas en «Aspirantes» al inscribirse.'],
      ['Each column is a stage', 'Applications land in «Applicants» on their own when people apply.']),
    step('candidaturas', 'board-card', 'main section[aria-label^="1 ·"] li:first-child button',
      ['Arrastra o abre la tarjeta', 'Muévela a otra columna o ábrela para valorar con los criterios (1 a 5), comentar y votar.'],
      ['Drag or open the card', 'Move it to another column or open it to score the criteria (1 to 5), comment and vote.']),
    step('candidaturas', 'board-admitted', 'main section[aria-label^="3 ·"]',
      ['La decisión es de personas', 'A «Admitidos» solo se llega con la decisión firmada del equipo.'],
      ['People make the decision', 'Only a signed team decision moves a card to «Admitted».']),
  ],
  programas: [
    step('programas', 'program', '[data-tour="new-program"]',
      ['Crea un programa', 'El programa es la formación: por ejemplo, «Desarrollo IA aplicada».'],
      ['Create a programme', 'The programme is the course, for example “Applied AI development”.']),
    step('programas', 'call', '[data-tour="new-call"]',
      ['Abre una convocatoria', 'Fechas de solicitud y número de plazas de cada edición.'],
      ['Open an intake', 'Application dates and number of places for each edition.']),
    step('programas', 'calls', '[data-tour="calls"]',
      ['Lo que le falta', 'Cada convocatoria te dice qué falta para publicarla: requisitos, cohorte o quién valora.'],
      ['What is missing', 'Each intake tells you what it still needs before publishing: requirements, cohort or assessors.']),
    step('programas', 'rules', 'main section[aria-labelledby^="rules-"]',
      ['Reglas y criterios', 'Cuántas personas deben coincidir, el plazo para aceptar y los criterios de valoración (1 a 5).'],
      ['Rules and criteria', 'How many people must agree, the time to accept a place and the scoring criteria (1 to 5).']),
  ],
  accesos: [
    step('accesos', 'invite', '[data-tour="invite"]',
      ['Invita al equipo', 'Crea la cuenta, elige el rol y su ámbito (programa, convocatoria o cohorte).'],
      ['Invite the team', 'Create the account, choose the role and its scope (programme, intake or cohort).']),
    step('accesos', 'search', '#access-text',
      ['Encuentra a alguien', 'Busca por nombre o correo, o filtra por rol.'],
      ['Find someone', 'Search by name or email, or filter by role.']),
    step('accesos', 'staff', '[data-tour="staff"]',
      ['Da o quita roles', 'Cada cambio queda registrado en la auditoría.'],
      ['Grant or remove roles', 'Every change is recorded in the audit log.']),
  ],
}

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
    ...DASHBOARD_STEPS,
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

/** `guide` is 'main' for the first-sign-in tour, or a section for its own short guide. */
export function tourKey(personId: string, role: Role, guide: string = 'main') {
  return guide === 'main' ? `edugest.tour.v${TOUR_VERSION}.${personId}.${role}` : `edugest.tour.v${TOUR_VERSION}.${personId}.${role}.${guide}`
}

/** Storage can be missing or blocked: then the tour simply does not open by itself. */
export function shouldOfferTour(storage: Pick<Storage, 'getItem'> | null, personId: string, role: Role, guide = 'main'): boolean {
  try {
    if (!storage || storage.getItem(TOUR_DISABLED_KEY)) return false
    return !storage.getItem(tourKey(personId, role, guide))
  } catch {
    return false
  }
}

export function rememberTourSeen(storage: Pick<Storage, 'setItem'> | null, personId: string, role: Role, guide = 'main') {
  try {
    storage?.setItem(tourKey(personId, role, guide), new Date().toISOString())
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

/**
 * Guides for the three steps of an admission, shown inside the application file the first time each step appears on
 * screen (KAN-221 journey): the team's vote, recording the accepted place and accrediting the documentation. Each one
 * starts when its panel is visible; stops whose element is not there (for example without permission) are skipped.
 */
export type FlowGuide = { id: string; trigger: string; steps: TourStep[] }

const flowStep = (flow: string, id: string, target: string, es: [string, string], en: [string, string]): TourStep =>
  ({ id: `${flow}-${id}`, target, title: { es: es[0], en: en[0] }, body: { es: es[1], en: en[1] } })

export const FLOW_GUIDES: FlowGuide[] = [
  {
    id: 'flow-admission',
    trigger: '[data-tour="selection-deliberation"]',
    steps: [
      flowStep('admission', 'team', '[data-tour="selection-deliberation"]',
        ['Admitir a una persona', 'Aquí decide el equipo, nunca el sistema: cada voto queda registrado con su autor.'],
        ['Admitting someone', 'The team decides here, never the system: every vote is recorded with its author.']),
      flowStep('admission', 'scores', 'section[aria-labelledby="scoring-title"]',
        ['Primero, los criterios', 'Puntúa cada criterio de 1 a 5. Ves las notas del equipo cuando das las tuyas.'],
        ['Criteria first', 'Score each criterion from 1 to 5. You see the team’s scores once you give yours.']),
      flowStep('admission', 'decision', '#selection-decision',
        ['Tu propuesta', 'Admitida, lista de espera o no admitida. Si es admitida, eliges la cohorte de destino.'],
        ['Your proposal', 'Admitted, waiting list or not admitted. If admitted, choose the destination cohort.']),
      flowStep('admission', 'reason', '#selection-reason',
        ['El motivo', 'Un motivo operativo, sin datos sensibles. Solo lo ve quien decide.'],
        ['The reason', 'An operational reason, with no sensitive data. Only the people deciding can see it.']),
      flowStep('admission', 'vote', '[data-tour="selection-vote"]',
        ['Varias personas coinciden', 'La decisión se aplica cuando votan lo mismo las personas que pide la convocatoria. Si la decisión es admitir, la persona queda «Pendiente de aceptación»; la lista de espera y la no admisión no reservan plaza.'],
        ['Several people agree', 'The decision applies when the number of people the intake requires vote the same. If the decision is to admit, the person is «Pending acceptance»; the waiting list and not admitted do not hold a place.']),
    ],
  },
  {
    id: 'flow-acceptance',
    trigger: '[data-tour="place-acceptance"]',
    steps: [
      flowStep('acceptance', 'state', '[data-tour="place-acceptance"]',
        ['Aceptación de plaza', 'Tras la admisión, la persona tiene un plazo para aceptar la plaza. Aquí ves el estado y la fecha límite.'],
        ['Accepting the place', 'After admission, the person has a deadline to accept the place. Here you see the state and the deadline.']),
      flowStep('acceptance', 'record', '[data-tour="place-record"]',
        ['Registra la respuesta', 'Cuando la persona confirma, regístralo: se crea su matrícula en la cohorte. Si vence el plazo, la plaza queda libre y lo decide una persona.'],
        ['Record the answer', 'When the person confirms, record it: their enrolment is created in the cohort. If the deadline passes, the place is freed and a person decides what comes next.']),
    ],
  },
  {
    id: 'flow-accreditation',
    trigger: '[data-tour="enrollment-docs"]',
    steps: [
      flowStep('accreditation', 'state', '[data-tour="enrollment-docs"]',
        ['Acreditación de la documentación', 'La matrícula queda formalizada cuando la plaza está aceptada y la documentación acreditada.'],
        ['Accrediting the documents', 'The enrolment is formalised once the place is accepted and the documents are accredited.']),
      flowStep('accreditation', 'accredit', '[data-tour="docs-accredit"]',
        ['Acredita tras comprobarla', 'Solo Administración. Queda registrado quién la acredita y cuándo; también se puede revocar.'],
        ['Accredit once checked', 'Administration only. Who accredits and when is recorded; it can also be revoked.']),
      flowStep('accreditation', 'history', '[data-tour="docs-history"]',
        ['Todo queda en el historial', 'Cada cambio de la documentación, con su autor y fecha.'],
        ['Everything is in the history', 'Every change to the documents, with its author and date.']),
    ],
  },
]
