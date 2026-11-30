import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Schemas } from '../../shared/api/client'
import { dossierPhases, focusPhase, interviewProgress, nextStep } from '../dossierSteps'
import { dossierFromUrl, dossierUrl } from '../useDossierLocation'
import { DossierPhase, DossierProgress } from '../views/api/DossierPhase'
import { VotingStatus, summariseVoting } from '../views/api/VotingStatus'

const states = (stage: string) => dossierPhases(stage).map((phase) => phase.state)

describe('dossier phases', () => {
  it('reviews requirements in parallel with pre-selection, without blocking it', () => {
    expect(states('enviada')).toEqual(['current', 'current', 'locked', 'locked', 'locked'])
  })

  it('enables the interview after the invitation and keeps what is done in view', () => {
    expect(states('convocada')).toEqual(['done', 'done', 'current', 'available', 'locked'])
  })

  it('brings the vote to the front when it is the only thing left', () => {
    expect(states('pendiente_decision_humana')).toEqual(['done', 'done', 'available', 'current', 'locked'])
    expect(focusPhase('pendiente_decision_humana')).toBe('decision')
  })

  it('only calls the interview done when an attendance was recorded', () => {
    for (const progress of ['unknown', 'none', 'scheduled', 'missed'] as const) {
      expect(dossierPhases('pendiente_decision_humana', progress)[2].state).toBe('available')
      expect(dossierPhases('admitida', progress)[2].state).toBe('available')
    }
    expect(dossierPhases('admitida', 'attended')[2].state).toBe('done')
    expect(dossierPhases('convocada', 'attended').map((phase) => phase.state))
      .toEqual(['done', 'done', 'done', 'current', 'locked'])
  })

  it('does not ask to schedule an appointment that already exists', () => {
    expect(nextStep('convocada', 'none').text).toContain('Agendar')
    expect(nextStep('convocada', 'scheduled').text).not.toContain('Agendar')
    expect(nextStep('convocada', 'attended').text).toBe('Votar la admisión.')
    expect(nextStep('convocada').text).not.toContain('Agendar')
  })

  it('reads the appointment state from the list', () => {
    expect(interviewProgress([])).toBe('none')
    expect(interviewProgress([{ state: 'rescheduled' }, { state: 'scheduled' }])).toBe('scheduled')
    expect(interviewProgress([{ state: 'no_show' }])).toBe('missed')
    expect(interviewProgress([{ state: 'no_show' }, { state: 'attended' }])).toBe('attended')
  })

  it('enables enrollment only for an admitted person', () => {
    expect(states('admitida').at(-1)).toBe('current')
    for (const stage of ['lista_espera', 'no_admitida', 'retirada']) expect(states(stage).at(-1)).toBe('locked')
  })

  it('explains every locked phase and says who acts next in every stage', () => {
    const stages = ['enviada', 'requisitos_en_revision', 'convocada', 'evaluacion_en_curso', 'pendiente_decision_humana',
      'admitida', 'lista_espera', 'no_admitida', 'retirada']
    for (const stage of stages) {
      expect(nextStep(stage).who).not.toBe('')
      for (const phase of dossierPhases(stage)) if (phase.state === 'locked') expect(phase.note).not.toBe('')
    }
  })
})

describe('dossier on screen', () => {
  const [review, , interview] = dossierPhases('enviada')

  it('marks the current step and announces who acts', () => {
    const html = renderToStaticMarkup(<DossierProgress phases={dossierPhases('enviada')} next={nextStep('enviada')} />)
    expect(html).toContain('aria-current="step"')
    expect(html).toContain('Le toca a: Captación o Selección')
  })

  it('does not mount the content of a locked phase', () => {
    const html = renderToStaticMarkup(<DossierPhase phase={interview} number={3}><p>secret panel</p></DossierPhase>)
    expect(html).not.toContain('secret panel')
    expect(html).toContain('Se habilita al convocar')
    expect(html).toMatch(/<button[^>]*disabled=""/)
  })

  it('keeps folded content mounted, so a draft survives folding', () => {
    const html = renderToStaticMarkup(
      <DossierPhase phase={{ ...review, state: 'done' }} number={1}><textarea defaultValue="draft" /></DossierPhase>,
    )
    expect(html).toContain('draft')
    expect(html).toContain('hidden=""')
  })
})

describe('dossier address', () => {
  it('adds and removes only its own parameter', () => {
    const opened = dossierUrl('http://localhost/?vista=x', 'abc')
    expect(dossierFromUrl(new URL(opened).search)).toBe('abc')
    expect(dossierUrl(opened, null)).toBe('http://localhost/?vista=x')
  })
})

describe('voting status', () => {
  const vote = (actor: string, decision: 'admitida' | 'lista_espera', cohort: string | null = null) =>
    ({ actor, decision, cohort_id: cohort, reason: 'Synthetic', occurred_at: '2026-11-30T10:00:00Z' })
  const history = (pending: Schemas['SelectionDecisionList']['pending_votes']) =>
    ({ application_id: 'a', quorum: 2, items: [], pending_votes: pending, my_vote_pending: false })

  it('counts the votes still needed for the closest outcome', () => {
    const summary = summariseVoting(history([vote('Ana', 'admitida', 'C1')]), ['Ana', 'Luis'])
    expect(summary).toMatchObject({ cast: 1, missing: 1, waiting: ['Luis'], stuck: false, disagreement: false })
  })

  it('does not count votes for different cohorts or outcomes as agreement', () => {
    const summary = summariseVoting(history([vote('Ana', 'admitida', 'C1'), vote('Luis', 'lista_espera')]), ['Ana', 'Luis', 'Eva'])
    expect(summary).toMatchObject({ missing: 1, disagreement: true, waiting: ['Eva'] })
  })

  it('removes one name per vote, because two people may share a display name', () => {
    expect(summariseVoting(history([vote('Ana', 'lista_espera')]), ['Ana', 'Ana']).waiting).toEqual(['Ana'])
  })

  it('says that coordination should vote and cannot yet on screen', () => {
    const html = renderToStaticMarkup(<VotingStatus history={history([])} voters={['Ana', 'Luis']} />)
    expect(html).toContain('Coordinación también debe poder votar')
  })

  it('warns when nobody else can complete the vote', () => {
    const html = renderToStaticMarkup(<VotingStatus history={history([vote('Ana', 'lista_espera')])} voters={['Ana']} />)
    expect(html).toContain('No quedan suficientes personas')
    expect(html).toContain('Falta 1 voto')
  })

  it('lists who can still vote', () => {
    const html = renderToStaticMarkup(<VotingStatus history={history([])} voters={['Ana', 'Luis']} />)
    expect(html).toContain('Nadie ha votado todavía')
    expect(html).toContain('Pueden votar todavía')
    expect(html).toContain('Luis')
  })
})
