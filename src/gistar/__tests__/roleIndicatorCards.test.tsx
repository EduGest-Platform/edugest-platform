import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LanguageContext } from '../components/AppearanceControls'
import { GistarProvider } from '../store'
import {
  AdminIndicatorsCard, ApplicantProgressCard, LearnerIndicatorsCard, RecruitmentIndicatorsCard, SelectionIndicatorsCard,
} from '../views/api/RoleIndicators'

// The cards read from the server after they open, so what is rendered here is what a person sees first: the labels, the
// «checking» placeholders and the sentence that says what is counted. Nothing is shown as a number before it is read.
const render = (card: ReactElement, language: 'es' | 'en' = 'es') => renderToStaticMarkup(
  <LanguageContext.Provider value={language}><GistarProvider>{card}</GistarProvider></LanguageContext.Provider>,
)

describe('the role homes before the first read arrives', () => {
  it('selection names what waits for a human decision and never shows a figure yet', () => {
    const html = render(<SelectionIndicatorsCard />)
    for (const text of ['Pendientes de decisión humana', 'Entrevistados sin cerrar', 'En lista de espera', 'Seguimientos vencidos', 'La admisión siempre la decide una persona']) {
      expect(html).toContain(text)
    }
    expect(html).not.toContain('>0<')
    expect(html).toContain('…')
  })

  it('recruitment names the four things that ask for an action', () => {
    const html = render(<RecruitmentIndicatorsCard />)
    for (const text of ['Pendientes de llamada', 'Documentación pendiente', 'Requisitos por revisar', 'Seguimientos vencidos']) expect(html).toContain(text)
  })

  it('the learner sees what to hand in, and the applicant a single plain step instead of figures', () => {
    expect(render(<LearnerIndicatorsCard />)).toContain('Por entregar')
    const applicant = render(<ApplicantProgressCard />)
    expect(applicant).toContain('Tu solicitud')
    expect(applicant).toContain('la admisión la decide siempre una persona')
  })

  it('administration asks for the access requests it still has to approve', () => {
    expect(render(<AdminIndicatorsCard />)).toContain('Solicitudes de acceso por aprobar')
  })

  it('is available in English', () => {
    const html = render(<SelectionIndicatorsCard />, 'en')
    expect(html).toContain('Awaiting human decision')
    expect(html).toContain('A person always decides admission.')
  })
})
