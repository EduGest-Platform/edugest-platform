import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Schemas } from '../../shared/api/client'
import { dataSourceFor } from '../../shared/api/config'
import { canOpen, HONEST_WITHOUT_SERVER, menuFor, ROLES } from '../config'
import type { Role } from '../types'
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

  it('does not let a local demo view be opened by drill-down either', () => {
    expect(canOpen('docente', 'ficha', true)).toBe(false)
    expect(canOpen('docente', 'ficha', false)).toBe(true)
    expect(canOpen('coder', 'calendario', true)).toBe(false)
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
