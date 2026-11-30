// The dossier as five ordered phases. This only decides what the screen opens and highlights: the server decides what
// each person may do in each stage.

export type PhaseId = 'review' | 'preselection' | 'interview' | 'decision' | 'enrollment'
/**
 * done: finished, folded but readable. current: what has to happen now. available: possible already, not the focus.
 * locked: cannot happen yet (or any more), with the reason.
 */
export type PhaseState = 'done' | 'current' | 'available' | 'locked'
export type Phase = { id: PhaseId; title: string; state: PhaseState; note: string }
export type NextStep = { text: string; who: string }
/** What the appointments say. «unknown»: not loaded yet, or this profile does not see them. */
export type InterviewProgress = 'unknown' | 'none' | 'scheduled' | 'missed' | 'attended'

export function interviewProgress(appointments: readonly { state: string }[]): InterviewProgress {
  const has = (state: string) => appointments.some((appointment) => appointment.state === state)
  if (has('scheduled')) return 'scheduled'
  if (has('attended')) return 'attended'
  return has('no_show') ? 'missed' : 'none'
}

export const PHASE_TITLES: Record<PhaseId, string> = {
  review: 'Datos y requisitos',
  preselection: 'Preselección',
  interview: 'Entrevista',
  decision: 'Votación y decisión',
  enrollment: 'Matrícula y acceso',
}

const ORDER: PhaseId[] = ['review', 'preselection', 'interview', 'decision', 'enrollment']

type StagePlan = { states: [PhaseState, PhaseState, PhaseState, PhaseState, PhaseState]; next: NextStep }

const BEFORE_INVITATION: StagePlan = {
  // Requirements are reviewed in parallel and never block the invitation (Melissa, 06/11/2026).
  states: ['current', 'current', 'locked', 'locked', 'locked'],
  next: { text: 'Contactar, revisar requisitos y convocar a selección.', who: 'Captación o Selección' },
}
const INVITED: StagePlan = {
  states: ['done', 'done', 'current', 'available', 'locked'],
  next: { text: 'Agendar la entrevista y anotar lo que se observe. Después, votar.', who: 'Selección' },
}

const PLANS: Record<string, StagePlan> = {
  enviada: BEFORE_INVITATION,
  requisitos_en_revision: BEFORE_INVITATION,
  convocada: INVITED,
  evaluacion_en_curso: INVITED,
  pendiente_decision_humana: {
    states: ['done', 'done', 'done', 'current', 'locked'],
    next: { text: 'Completar la votación: hacen falta personas distintas que coincidan.', who: 'Selección, Coordinación o Administración' },
  },
  admitida: {
    states: ['done', 'done', 'done', 'done', 'current'],
    next: { text: 'Dar de alta como coder y entregarle sus datos de acceso.', who: 'Administración o Selección' },
  },
  lista_espera: {
    states: ['done', 'done', 'done', 'current', 'locked'],
    next: { text: 'En lista de espera. Si se libera una plaza, se vuelve a votar.', who: 'Selección, Coordinación o Administración' },
  },
  no_admitida: {
    states: ['done', 'done', 'done', 'done', 'locked'],
    next: { text: 'Proceso cerrado: no admitida.', who: 'Nadie tiene acciones pendientes' },
  },
  retirada: {
    states: ['done', 'done', 'locked', 'locked', 'locked'],
    next: { text: 'Proceso cerrado: candidatura retirada.', who: 'Nadie tiene acciones pendientes' },
  },
}

const LOCKED_NOTES: Record<PhaseId, string> = {
  review: '',
  preselection: '',
  interview: 'Se habilita al convocar a la persona.',
  decision: 'Se habilita al convocar a la persona.',
  enrollment: 'Se habilita cuando la decisión sea «Admitida».',
}

function lockedNote(stage: string, id: PhaseId): string {
  if (stage === 'retirada') return 'La candidatura se retiró.'
  if (stage === 'no_admitida') return 'La persona no fue admitida.'
  return LOCKED_NOTES[id]
}

const planFor = (stage: string): StagePlan => PLANS[stage] ?? BEFORE_INVITATION

const INVITED_NEXT: Record<InterviewProgress, string> = {
  unknown: 'Entrevista y observaciones del equipo. Después, votar.',
  none: 'Agendar la entrevista y anotar lo que se observe. Después, votar.',
  scheduled: 'Celebrar la cita, registrar su resultado y anotar lo observado. Después, votar.',
  missed: 'La persona no asistió: decidir si hay otra cita. También se puede votar.',
  attended: 'Votar la admisión.',
}

/**
 * The interview is only «done» with a recorded attendance: moving on to the vote does not prove it took place.
 */
function statesFor(stage: string, interview: InterviewProgress): StagePlan['states'] {
  const [review, preselection, interviewState, decision, enrollment] = planFor(stage).states
  if (planFor(stage) === INVITED && interview === 'attended') return [review, preselection, 'done', 'current', enrollment]
  const unproven = interviewState === 'done' && interview !== 'attended'
  return [review, preselection, unproven ? 'available' : interviewState, decision, enrollment]
}

export function dossierPhases(stage: string, interview: InterviewProgress = 'unknown'): Phase[] {
  const states = statesFor(stage, interview)
  return ORDER.map((id, index) => ({
    id, title: PHASE_TITLES[id], state: states[index], note: states[index] === 'locked' ? lockedNote(stage, id) : '',
  }))
}

export function nextStep(stage: string, interview: InterviewProgress = 'unknown'): NextStep {
  const plan = planFor(stage)
  return plan === INVITED ? { text: INVITED_NEXT[interview], who: plan.next.who } : plan.next
}

/** The one phase to bring into view: the last current one, so a finished parallel review does not hide what is next. */
export function focusPhase(stage: string): PhaseId | null {
  const current = dossierPhases(stage).filter((phase) => phase.state === 'current')
  return current.at(-1)?.id ?? null
}
