import { describe, expect, it } from 'vitest'
import { runDemoCrew, runLearnerDemoCrew } from '../demo/agentCrew'

describe('offline assistant team', () => {
  it('runs all five agents and hands the source from Archivist to Mentor', () => {
    const crew = runDemoCrew('ready')
    expect(Object.keys(crew).sort()).toEqual(['archivist', 'guide', 'mentor', 'radar', 'reviewer'])
    expect(crew.mentor.evidence).toBe('DEMO-BRIEF-01')
    expect(crew.mentor.evidence).toBe(crew.archivist.evidence)
    expect(crew.mentor.proposal[0]).toContain('24 horas')
  })

  it('abstains without a source or a signal instead of fabricating one', () => {
    const crew = runDemoCrew('missing-evidence')
    for (const agent of [crew.archivist, crew.mentor, crew.radar]) {
      expect(agent.status).toBe('abstained')
      expect(agent.evidence).toBe('')
    }
  })

  it('leaves feedback, risk review and tutoring follow-up to teaching staff', () => {
    const crew = runDemoCrew('ready')
    for (const agent of [crew.reviewer, crew.radar, crew.guide]) expect(agent.status).toBe('needs-review')
    expect(crew.guide.evidence).toBe('DEMO-TUTORIA-01')
    expect(crew.guide.proposal[1]).toContain('teacher decides whether to follow up')
    expect(JSON.stringify(crew.guide)).not.toMatch(/candidatura|admission|Selección|Selection/i)
  })

  it('replays deterministically with no shared output state across cases', () => {
    const before = runDemoCrew('ready')
    runDemoCrew('missing-evidence')
    const after = runDemoCrew('ready')
    expect(after).toEqual(before)
    expect(after).not.toBe(before)
  })
})

describe('offline learner team', () => {
  it('covers all five roles using its own fictional brief, published feedback and deadline', () => {
    const crew = runLearnerDemoCrew('ready')
    expect(Object.keys(crew).sort()).toEqual(['archivist', 'guide', 'mentor', 'radar', 'reviewer'])
    expect(crew.mentor.evidence).toBe(crew.archivist.evidence)
    expect(crew.reviewer.proposal[0]).toContain('publicado por Docencia')
    expect(crew.radar.proposal[0]).toContain('No es una alerta de riesgo')
  })

  it('withholds feedback and abstains without the brief, while retaining the independent deadline', () => {
    const crew = runLearnerDemoCrew('missing-evidence')
    for (const agent of [crew.archivist, crew.mentor, crew.reviewer]) {
      expect(agent.status).toBe('abstained')
      expect(agent.evidence).toBe('')
    }
    expect(crew.reviewer.proposal[0]).not.toContain('la búsqueda funciona')
    expect(crew.radar.evidence).toBe('DEMO-CALENDARIO-01')
    expect(runLearnerDemoCrew('ready').reviewer.evidence).toBe('DEMO-FEEDBACK-01')
  })
})
