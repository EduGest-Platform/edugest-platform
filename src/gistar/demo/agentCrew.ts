export type DemoScenario = 'ready' | 'missing-evidence'
export type DemoAudience = 'teacher' | 'learner'
export type AgentId = 'mentor' | 'reviewer' | 'radar' | 'archivist' | 'guide'
export type AgentStatus = 'proposed' | 'needs-review' | 'abstained'
export type Localized = readonly [spanish: string, english: string]

type Finding = {
  status: AgentStatus
  evidence: string
  proposal: Localized
}

export type CrewResult = Record<AgentId, Finding>

type DemoFixture = {
  brief?: { id: string; policy: Localized }
  submission: { id: string; checksPassed: number; checksTotal: number }
  signal?: { id: string; indicator: Localized }
  application: { id: string; missingDocument: boolean }
}

const fixture: DemoFixture = {
  brief: { id: 'DEMO-BRIEF-01', policy: ['Las entregas tardías se aceptan hasta 24 horas y quedan marcadas como tardías.', 'Late submissions are accepted for up to 24 hours and marked late.'] },
  submission: { id: 'DEMO-ENTREGA-01', checksPassed: 2, checksTotal: 3 },
  signal: { id: 'DEMO-SEÑAL-01', indicator: ['Faltan registros de asistencia. El contexto es insuficiente para inferir la causa.', 'Attendance records are missing. Context is insufficient to infer the cause.'] },
  application: { id: 'DEMO-CANDIDATURA-01', missingDocument: true },
}

function archivist(brief: DemoFixture['brief']): { finding: Finding; source: DemoFixture['brief'] } {
  if (!brief) return {
    source: undefined,
    finding: { status: 'abstained', evidence: '', proposal: ['No hay documento autorizado en este ejemplo. No se consulta GitHub ni se indexa nada.', 'No authorised document is available in this example. Nothing is indexed and GitHub is not contacted.'] },
  }
  return {
    source: brief,
    finding: { status: 'proposed', evidence: brief.id, proposal: ['Ficha de prácticas de demostración localizada. Se entrega al Mentor como fuente.', 'Demo practice brief located and passed to Mentor as a source.'] },
  }
}

function mentor(brief: DemoFixture['brief']): Finding {
  return brief
    ? { status: 'proposed', evidence: brief.id, proposal: brief.policy }
    : { status: 'abstained', evidence: '', proposal: ['No puedo responder sin una fuente del curso. Consulta al equipo docente.', 'I cannot answer without a course source. Check with the teaching team.'] }
}

function reviewer(submission: DemoFixture['submission']): Finding {
  const { id, checksPassed, checksTotal } = submission
  return {
    status: 'needs-review', evidence: id,
    proposal: [
      `Borrador: el ejemplo pasa ${checksPassed} de ${checksTotal} comprobaciones simuladas. El docente debe revisar la que falta antes de publicar feedback.`,
      `Draft: the sample passes ${checksPassed} of ${checksTotal} mocked checks. The teacher should review the remaining check before publishing feedback.`,
    ],
  }
}

function radar(signal: DemoFixture['signal']): Finding {
  return signal
    ? { status: 'needs-review', evidence: signal.id, proposal: signal.indicator }
    : { status: 'abstained', evidence: '', proposal: ['No hay señal en este escenario. Esto no demuestra ausencia de riesgo.', 'No signal is available in this scenario. That does not demonstrate absence of risk.'] }
}

function guide(application: DemoFixture['application']): Finding {
  return {
    status: 'needs-review', evidence: application.id,
    proposal: application.missingDocument
      ? ['Falta un justificante en el expediente ficticio. Pasar la comprobación al equipo de Selección; sin nota ni decisión de admisión.', 'A document is missing from the fictional file. Refer the check to Selection; no score or admission decision.']
      : ['No faltan documentos en el ejemplo. Selección conserva la decisión.', 'No documents are missing in the example. Selection retains the decision.'],
  }
}

/** Fixed, offline execution. No product state, network, model calls or write tools. */
export function runDemoCrew(scenario: DemoScenario): CrewResult {
  const { source, finding } = archivist(scenario === 'ready' ? fixture.brief : undefined)
  return {
    archivist: finding,
    mentor: mentor(source),
    reviewer: reviewer(fixture.submission),
    radar: radar(scenario === 'ready' ? fixture.signal : undefined),
    guide: guide(fixture.application),
  }
}

const learnerExercise = {
  id: 'DEMO-EJERCICIO-01',
  policy: [
    'En el ejercicio ficticio debes probar una búsqueda sin resultados y explicar qué devuelve el programa.',
    'In the fictional exercise, test a search with no results and explain what the program returns.',
  ] as Localized,
}

const learnerPublishedFeedback: Finding = {
  evidence: 'DEMO-FEEDBACK-01', status: 'proposed',
  proposal: [
    'Feedback ficticio publicado por Docencia: la búsqueda funciona. Añade una prueba para cuando no haya resultados. El asistente no genera una nota.',
    'Fictional feedback published by the teacher: the search works. Add a test for the no-results case. The assistant does not generate a grade.',
  ],
}

/** The learner fixture only models their own exercise and already-published feedback. */
export function runLearnerDemoCrew(scenario: DemoScenario): CrewResult {
  const hasEvidence = scenario === 'ready'
  return {
    mentor: mentor(hasEvidence ? learnerExercise : undefined),
    archivist: hasEvidence
      ? { evidence: learnerExercise.id, status: 'proposed', proposal: [
        'Encuentra el enunciado ficticio de la cohorte y comparte su referencia con Mentor.',
        'Finds the fictional cohort brief and shares its reference with Mentor.',
      ] }
      : { evidence: '', status: 'abstained', proposal: [
        'El enunciado no está disponible en esta cohorte de prueba.',
        'The brief is not available in this test cohort.',
      ] },
    reviewer: hasEvidence
      ? { ...learnerPublishedFeedback }
      : { evidence: '', status: 'abstained', proposal: [
        'Todavía no hay feedback publicado para tu entrega. No se muestran borradores ni se calcula una nota.',
        'There is no published feedback for your submission yet. No drafts are shown and no grade is calculated.',
      ] },
    radar: { evidence: 'DEMO-CALENDARIO-01', status: 'proposed', proposal: [
      'El calendario ficticio indica que la siguiente entrega vence el viernes a las 18:00. No es una alerta de riesgo.',
      'The fictional calendar shows that the next exercise is due Friday at 18:00. This is not a risk alert.',
    ] },
    guide: { evidence: '', status: 'proposed', proposal: hasEvidence
      ? ['Abre Mis entregas, revisa el comentario publicado y añade la prueba que falta.', 'Open My submissions, read the published comment, and add the missing test.']
      : ['Revisa Mis entregas y consulta a Docencia si necesitas el enunciado o una devolución.', 'Check My submissions and ask your teacher if you need the brief or feedback.'] },
  }
}
