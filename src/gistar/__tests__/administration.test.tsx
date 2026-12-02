import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Schemas } from '../../shared/api/client'
import { dataSourceFor } from '../../shared/api/config'
import { buildStaffInvitation, callWarnings, filterPeople, removeAccessQuestion, type CallSetup, type Person, type RoleName } from '../administration'
import { menuFor } from '../config'
import { PersonRow } from '../views/api/ApiAccess'
import { CallItem } from '../views/api/ApiSetup'

const person = (over: Partial<Person> = {}): Person => ({
  user_id: 'u1', display_name: 'Laura Sintética', email: 'laura@example.test', is_active: true, is_me: false,
  can_change: true,
  roles: [{ assignment_id: 'r1', role: 'seleccion', scope_type: 'call', scope_id: 'C1', scope_name: 'Convocatoria IA', can_revoke: true }],
  ...over,
})

const data: Schemas['PeopleOut'] = {
  can_create_people: false, grantable_roles: ['captacion', 'seleccion'], scopes: {}, people: [],
}

const call = (over: Partial<CallSetup> = {}): CallSetup => ({
  id: 'C1', program_id: 'P', nombre: 'Convocatoria sintética', code: 'IA27B', opens_on: '2026-11-01',
  closes_on: '2027-01-31', plazas: 20, estado: 'abierta', published: true, publication_version: 2, requirements: 2,
  selectors: 3, quorum: 2,
  cohorts: [{ id: 'COH', nombre: 'Cohorte', inicio: '2027-03-01', fin: '2027-07-30', teachers: ['Docente'] }],
  ...over,
})

describe('finding people', () => {
  const people = [person(), person({ user_id: 'u2', display_name: 'Marco', email: 'm@example.test', roles: [] })]

  it('searches by name or email and by role', () => {
    expect(filterPeople(people, 'laura', '').map((p) => p.user_id)).toEqual(['u1'])
    expect(filterPeople(people, '', 'seleccion').map((p) => p.user_id)).toEqual(['u1'])
    expect(filterPeople(people, 'm@', 'seleccion')).toEqual([])
  })
})

describe('what a call still lacks', () => {
  it('says nothing about a call that can go all the way', () => {
    expect(callWarnings(call())).toEqual([])
  })

  it('offers publishing a draft to administration only', () => {
    const draft = call({ published: false })
    const item = (canPublish: boolean) => renderToStaticMarkup(
      <ul><CallItem call={draft} programName="IA" canDefineRequirements={false} canPublish={canPublish}
        onSaved={async () => {}} /></ul>)
    expect(item(true)).toContain('Publicar convocatoria')
    expect(item(false)).toContain('La publica Administración.')
    expect(item(false)).not.toContain('Publicar convocatoria')
  })

  it('warns, before removing access, about the cohorts left without a teacher', () => {
    const teaching = (id: string, active = true): Person => ({
      user_id: id, display_name: `Docente ${id}`, email: `${id}@example.test`, is_active: active, is_me: false,
      can_change: true,
      roles: [{ assignment_id: id, role: 'docente', scope_type: 'cohort', scope_id: 'COH', scope_name: 'Cohorte sintética',
        can_revoke: true }],
    })
    const one = teaching('a')
    expect(removeAccessQuestion([one, teaching('b', false)], one)).toContain('se quedarán sin docente')
    expect(removeAccessQuestion([one, teaching('b', false)], one)).toContain('Cohorte sintética')
    expect(removeAccessQuestion([one, teaching('b')], one)).not.toContain('sin docente')
  })

  it('warns about the gap that blocked the Data call: not enough people to vote', () => {
    expect(callWarnings(call({ selectors: 1 })).join(' ')).toContain('Solo 1 persona puede votar')
    expect(callWarnings(call({ selectors: 0 })).join(' ')).toContain('Solo 0 personas pueden votar')
  })

  it('warns about no cohort, no teacher, no requirements and not published', () => {
    const text = callWarnings(call({ published: false, requirements: 0, cohorts: [] })).join(' ')
    for (const part of ['No está publicada', 'No tiene cohorte', 'No tiene requisitos']) expect(text).toContain(part)
    const untaught = call({ cohorts: [{ id: 'COH', nombre: 'C', inicio: 'a', fin: 'b', teachers: [] }] })
    expect(callWarnings(untaught)).toEqual(['La cohorte COH no tiene docente.'])
  })
})

describe('access panel', () => {
  const render = (over: Partial<Person> = {}) =>
    renderToStaticMarkup(<ul><PersonRow person={person(over)} data={data} busy={false} onChange={async () => true} /></ul>)

  it('offers to give and remove only where the server says so', () => {
    expect(render()).toContain('Dar un rol')
    expect(render()).toContain('aria-label="Quitar Selección de Convocatoria IA"')
    const locked = render({ can_change: false, roles: [{ ...person().roles[0], can_revoke: false }] })
    expect(locked).not.toContain('Dar un rol')
    expect(locked).not.toContain('aria-label="Quitar')
    expect(locked).not.toContain('Quitar acceso')
  })

  it('explains why you cannot change yourself', () => {
    expect(render({ is_me: true, can_change: false })).toContain('No puedes cambiar tu propio acceso')
  })

  it('offers to give access back to a deactivated account, without new roles', () => {
    const html = render({ is_active: false })
    expect(html).toContain('Devolver acceso')
    expect(html).not.toContain('Dar un rol')
  })

  it('keeps a hostile name on one line of the invitation', () => {
    const draft = buildStaffInvitation(
      { user_id: 'u', display_name: 'Ana\nDirección: http://other.example', email: 'a@example.test', provisional_password: 'x-synthetic' },
      [],
      'http://localhost:8461',
    )
    expect(draft.body.split('\n')[0]).toBe('Hola, Ana Dirección: http://other.example:')
  })
})

describe('staff invitation access', () => {
  const created = { user_id: 'u', display_name: 'Elizabeth', email: 'elizabeth@example.test', provisional_password: 'x-synthetic' }
  const role = (name: RoleName, scope: string) => ({
    assignment_id: name, can_revoke: true, role: name, scope_id: scope, scope_name: scope, scope_type: 'cohort' as const,
  })

  it('says which roles are given and where, in plain words', () => {
    const body = buildStaffInvitation(created, [role('seleccion', 'CONV-IA-2027A'), role('docente', 'COH-IA-2027A')], 'http://localhost').body
    expect(body).toContain('Te damos acceso como:')
    expect(body).toContain('- Selección · CONV-IA-2027A: Fichas, entrevistas, votación y alta de coders.')
    expect(body).toContain('- Docente · COH-IA-2027A:')
    expect(body).not.toContain('seleccion')
  })

  it('says so when the account has no role yet', () => {
    expect(buildStaffInvitation(created, [], 'http://localhost').body).toContain('Todavía no tienes ningún rol')
  })
})

describe('training setup', () => {
  const render = (canDefine: boolean) => renderToStaticMarkup(
    <ul><CallItem call={call({ requirements: 0 })} programName="IA" canDefineRequirements={canDefine} canPublish={canDefine} onSaved={async () => {}} /></ul>,
  )

  it('lists what is missing and offers requirements only to administration', () => {
    expect(render(true)).toContain('No tiene requisitos definidos')
    expect(render(true)).toContain('Definir un requisito')
    expect(render(false)).not.toContain('Definir un requisito')
  })

  it('shows both panels to administration and coordination only, with the server', () => {
    for (const role of ['admin', 'coordinacion'] as const) {
      expect(menuFor(role, true)).toEqual(expect.arrayContaining(['accesos', 'programas']))
    }
    for (const role of ['docente', 'seleccion', 'fundacion', 'coder', 'aspirante'] as const) {
      expect(menuFor(role, true)).not.toContain('accesos')
    }
    expect(dataSourceFor('accesos', true, 'coordinacion')).toBe('api')
    expect(dataSourceFor('accesos', true, 'docente')).toBe('local')
    expect(dataSourceFor('programas', false, 'admin')).toBe('local')
  })
})
