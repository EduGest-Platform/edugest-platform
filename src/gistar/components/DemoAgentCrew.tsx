import { useId, useState } from 'react'
import { useLanguage } from './AppearanceControls'
import { runDemoCrew, runLearnerDemoCrew, type DemoAudience, type AgentId, type AgentStatus, type CrewResult, type DemoScenario, type Localized } from '../demo/agentCrew'
import { Button, SyntheticBadge } from '../ui'

const AGENTS: readonly { id: AgentId; initials: string; name: Localized; purpose: Localized }[] = [
  { id: 'mentor', initials: 'ME', name: ['Mentor', 'Mentor'], purpose: ['Respuestas con fuente del curso', 'Answers with a course source'] },
  { id: 'reviewer', initials: 'RV', name: ['Revisor', 'Reviewer'], purpose: ['Borrador de feedback de código', 'Draft code feedback'] },
  { id: 'radar', initials: 'RD', name: ['Radar', 'Radar'], purpose: ['Señales experimentales para revisar', 'Experimental signals for review'] },
  { id: 'archivist', initials: 'AR', name: ['Archivista', 'Archivist'], purpose: ['Localiza material de referencia para el Mentor', 'Finds reference material for Mentor'] },
  { id: 'guide', initials: 'GU', name: ['Guía', 'Guide'], purpose: ['Prepara el seguimiento de una tutoría', 'Helps prepare a tutoring follow-up'] },
]

const LEARNER_PURPOSE: Record<AgentId, Localized> = {
  mentor: ['Aclara el ejercicio con una fuente', 'Explains the exercise using a source'],
  reviewer: ['Muestra el feedback propio ya publicado', 'Shows your own published feedback'],
  radar: ['Recuerda el plazo de tu ejercicio', 'Reminds you of your exercise deadline'],
  archivist: ['Encuentra el enunciado de tu cohorte', 'Finds your cohort exercise brief'],
  guide: ['Indica cómo seguir con tu entrega', 'Suggests the next step for your submission'],
}

const STATUS: Record<AgentStatus, { label: Localized; tone: string }> = {
  proposed: { label: ['Propuesta', 'Proposal'], tone: 'bg-teal-100 text-teal-900' },
  'needs-review': { label: ['Revisión humana', 'Human review'], tone: 'bg-violet-100 text-violet-900' },
  abstained: { label: ['Sin evidencia', 'No evidence'], tone: 'bg-slate-200 text-slate-800' },
}

export function DemoAgentCrew({ audience = 'teacher' }: { audience?: DemoAudience }) {
  const learner = audience === 'learner'
  const id = useId()
  const english = useLanguage() === 'en'
  const copy = (text: Localized) => text[english ? 1 : 0]
  const [scenario, setScenario] = useState<DemoScenario>('ready')
  const [result, setResult] = useState<CrewResult | null>(null)
  return (
    <section aria-labelledby={id} className="mb-6 rounded-2xl border border-line bg-white p-4 sm:p-5" data-testid="demo-agent-crew" data-audience={audience}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink" id={id}>{copy(learner ? ['Equipo de agentes IA · Alumnado', 'AI agent team · Learner'] : ['Equipo de agentes IA · Docencia', 'AI agent team · Teacher'])}</h2>
        <SyntheticBadge label={copy(['Simulación · sin IA real', 'Simulation · no live AI'])} />
      </div>
      <p className="mt-1 text-sm text-muted">{copy(learner ? [
        'Ejercicio, plazo y feedback de ejemplo. Ningún agente ve datos de otros alumnos ni genera una calificación.',
        'Sample exercise, deadline and feedback. No agent sees other learners’ data or generates a grade.',
      ] : [
        'Cada agente propone; las personas autorizadas revisan y deciden. Esta demo no lee ni modifica expedientes.',
        'Each agent proposes; authorised people review and decide. This demo neither reads nor changes records.',
      ])}</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium text-ink">
          {copy(['Escenario de prueba', 'Test scenario'])}
          <select className="max-w-full rounded-lg border border-line bg-white px-3 py-2" value={scenario}
            onChange={(event) => {
              setScenario(event.target.value === 'ready' ? 'ready' : 'missing-evidence')
              setResult(null)
            }}>
            <option value="ready">{copy(learner ? ['Con enunciado y feedback publicado', 'With a brief and published feedback'] : ['Con fuente y señal sintética', 'With synthetic source and signal'])}</option>
            <option value="missing-evidence">{copy(learner ? ['Sin enunciado ni feedback publicado', 'Without a brief or published feedback'] : ['Sin fuente ni señal', 'Without source or signal'])}</option>
          </select>
        </label>
        <Button type="button" onClick={() => setResult(learner ? runLearnerDemoCrew(scenario) : runDemoCrew(scenario))}>{copy(['Simular recorrido', 'Run simulation'])}</Button>
      </div>
      <p role="status" className="mt-2 text-sm text-muted">
        {result && copy(['Simulación completada. No se aplicaron cambios.', 'Simulation completed. No changes were applied.'])}
      </p>
      <ul className="mt-3 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {AGENTS.map((agent) => {
          const output = result?.[agent.id]
          const status = output && STATUS[output.status]
          return (
            <li className="min-w-0 rounded-xl bg-mist p-3" key={agent.id} data-agent={agent.id}>
              <div className="flex flex-wrap items-center gap-2">
                <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-navy text-xs font-bold text-white">{agent.initials}</span>
                <h3 className="font-semibold text-ink">{copy(agent.name)}</h3>
                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${status?.tone ?? 'bg-slate-200 text-slate-800'}`}>
                  {status ? copy(status.label) : copy(['En espera', 'Waiting'])}
                </span>
              </div>
              <p className="mt-2 text-sm font-medium text-ink">{copy(learner ? LEARNER_PURPOSE[agent.id] : agent.purpose)}</p>
              {output && <div className="mt-1 break-words text-sm text-muted">
                <p>{copy(output.proposal)}</p>
                {output.evidence && <p className="mt-1 text-xs">{copy(['Referencia ficticia', 'Fictional reference'])}: <code>{output.evidence}</code></p>}
              </div>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
