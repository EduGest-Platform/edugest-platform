import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Schemas } from '../../shared/api/client'
import { dataSourceFor } from '../../shared/api/config'
import { LanguageContext } from '../components/AppearanceControls'
import { canOpen, HONEST_WITHOUT_SERVER, menuFor, ROLES } from '../config'
import type { Role } from '../types'
import { ApplicantStatusPage } from '../components/ApplicantStatusPage'
import { PersonalHome } from '../views/api/ApiHome'
import { PendingVotes } from '../views/api/ObservationsPanel'

const roles = Object.keys(ROLES) as Role[]

describe('a signed-in person only sees what is theirs', () => {
  it('offers, in server mode, no view with local demo data', () => {
    for (const role of roles) {
      for (const view of menuFor(role, true)) {
        if (HONEST_WITHOUT_SERVER.includes(view)) continue
        expect(dataSourceFor(view, true, role), `${role} · ${view}`).toBe('api')
      }
    }
  })

  it('leaves «Eventos» out of every server menu until the API lists events, and keeps it locally', () => {
    for (const role of roles) expect(menuFor(role, true), role).not.toContain('eventos')
    expect(menuFor('docente', false)).toContain('eventos')
  })

  it('does not let a local demo view be opened by drill-down either', () => {
    expect(canOpen('docente', 'ficha', true)).toBe(false)
    expect(canOpen('docente', 'ficha', false)).toBe(true)
  })

  it('routes Calendar to the server screen for every authenticated role', () => {
    for (const role of roles) {
      expect(canOpen(role, 'calendario', true), role).toBe(true)
      expect(dataSourceFor('calendario', true, role), role).toBe('api')
      expect(dataSourceFor('calendario', false, role), role).toBe('local')
    }
  })

  it('greets the account on screen and shows none of the local demo figures', () => {
    const me: Schemas['MeOut'] = {
      id: '00000000-0000-0000-0000-000000000001', person_id: '00000000-0000-0000-0000-000000000002',
      display_name: 'Persona Inventada', email: 'persona@example.test', roles: [], application_ids: [],
      enrollments: [{ cohort_id: 'COH-IA-2027A', estado: 'activa' }],
    }
    const html = renderToStaticMarkup(<PersonalHome me={me} role="coder" onOpen={() => {}} />)
    expect(html).toContain('Hola, Persona Inventada')
    expect(html).toContain('1 matrícula activa')
    expect(html).toContain('Mi progreso')
    expect(html).not.toContain('Alma Vega')
    expect(html).not.toContain('Asistencia registrada')
  })
})

describe('applicant calendar', () => {
  const appearance = { language: 'es', theme: 'light', setLanguage: () => {}, setTheme: () => {} } as const
  const render = (signedIn: boolean) => renderToStaticMarkup(
    <ApplicantStatusPage appearance={appearance} signedIn={signedIn} onApply={() => {}} onSignOut={() => {}} />,
  )

  it('offers the unavailable calendar in the signed-in status page only', () => {
    expect(render(true)).toContain('>Calendario</summary>')
    expect(render(true)).toContain('El calendario aún no está disponible para tu perfil.')
    vi.stubGlobal('window', { location: { hash: '' } })
    try {
      expect(render(false)).not.toContain('Calendario')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('the personal home follows the chosen language', () => {
  const me: Schemas['MeOut'] = {
    id: '00000000-0000-0000-0000-000000000001', person_id: null, display_name: 'Docente Sintética',
    email: 'docente@example.test', roles: [], application_ids: [], enrollments: [],
  }

  it('names the dashboard, the shortcuts and their purpose in English', () => {
    const html = renderToStaticMarkup(
      <LanguageContext.Provider value="en"><PersonalHome me={me} role="docente" onOpen={() => {}} /></LanguageContext.Provider>)
    for (const text of ['Teacher dashboard', 'Hello, Docente Sintética', 'Start here', 'Submissions']) expect(html).toContain(text)
    expect(html).not.toContain('Empieza por aquí')
  })
})

describe('votes on a board card', () => {
  const html = (can_write: boolean) => renderToStaticMarkup(<PendingVotes data={{ votes: [], quorum: 2, can_write }} />)

  it('says nobody has voted while the vote is open', () => {
    expect(html(true)).toContain('Todavía no ha votado nadie.')
    expect(html(true)).toContain('0 de 2')
  })

  it('stops counting once there is a decision', () => {
    expect(html(false)).toContain('Votación cerrada')
    expect(html(false)).not.toContain('0 de 2')
  })
})
