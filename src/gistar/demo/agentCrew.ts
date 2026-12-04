export type DemoScenario = 'ready' | 'missing-evidence'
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
