import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import {
  ROLE_HELP, ROLE_NAMES, buildStaffInvitation, cohortsLeftWithoutTeacher, filterPeople, removeAccessQuestion,
  type Person, type RoleName,
} from '../../administration'
import { Button, Card, Field, Notice, PageTitle, inputCls } from '../../ui'
import { WelcomeDraftCard } from './LearnerAccountPanel'
import { adminChange } from './adminRequest'

type Data = Schemas['PeopleOut']
type Grant = Schemas['RoleGrant']
type Change = (send: Parameters<typeof adminChange>[0], done: string) => Promise<boolean>
type Choice = { role: RoleName | ''; scope: string }
const NO_GRANT: Choice = { role: '', scope: '' }

const scopeKey = (scope: { scope_type: string; scope_id?: string | null }) => `${scope.scope_type}:${scope.scope_id ?? ''}`

function toGrant(data: Data, choice: Choice): Grant | null {
  if (!choice.role) return null
  const scope = data.scopes[choice.role]?.find((option) => scopeKey(option) === choice.scope)
  return scope ? { role: choice.role, scope_type: scope.scope_type, scope_id: scope.scope_id } : null
}

export function ApiAccess() {
  const [data, setData] = useState<Data>()
  const [problem, setProblem] = useState('')
  const [notice, setNotice] = useState('')
  const [text, setText] = useState('')
  const [role, setRole] = useState<RoleName | ''>('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const result = await api.GET('/api/v1/admin/people')
      if (result.data) setData(result.data)
      else setProblem(problemText(describeApiError(result.response.status, result.error)))
    } catch {
      setProblem('No se pudo conectar con el servidor.')
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const change: Change = async (send, done) => {
    setBusy(true)
    setProblem('')
    setNotice('')
    const failure = await adminChange(send)
    if (failure) setProblem(failure)
    else setNotice(done)
    await load()
    setBusy(false)
    return !failure
  }

  const people = filterPeople(data?.people ?? [], text, role)
  return (
    <>
      <PageTitle title="Personas y accesos" sub="Quién puede hacer qué. Los cambios se aplican al momento y quedan registrados." />
      <div className="grid gap-4">
        {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
        {notice && <Notice live="polite">{notice}</Notice>}
        {data?.can_create_people && <NewPerson data={data} onCreated={load} />}
        {data && !data.can_create_people && (
          <Notice>Puedes dar y quitar roles. Las cuentas nuevas las crea Administración.</Notice>
        )}
        <Card title={`Personal (${people.length})`}>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Field label="Buscar" htmlFor="access-text">
              <input id="access-text" className={`${inputCls} w-56`} placeholder="Nombre o correo" value={text}
                onChange={(event) => setText(event.target.value)} />
            </Field>
            <Field label="Con el rol" htmlFor="access-role">
              <select id="access-role" className={`${inputCls} w-auto`} value={role}
                onChange={(event) => setRole(event.target.value as RoleName | '')}>
                <option value="">Todos</option>
                {(Object.keys(ROLE_NAMES) as RoleName[]).map((value) => (
                  <option key={value} value={value}>{ROLE_NAMES[value]}</option>
                ))}
              </select>
            </Field>
          </div>
          {!data && !problem && <p role="status">Cargando…</p>}
          <ul className="grid gap-3">
            {data && people.map((person) => (
              <PersonRow key={person.user_id} person={person} data={data} busy={busy} onChange={change} />
            ))}
          </ul>
          {data && !people.length && <p className="text-sm text-muted">Nadie coincide con la búsqueda.</p>}
        </Card>
      </div>
    </>
  )
}

export function PersonRow({ person, data, busy, onChange }: {
  person: Person
  data: Data
  busy: boolean
  onChange: Change
}) {
  const [adding, setAdding] = useState(false)
  const [choice, setChoice] = useState(NO_GRANT)
  const grant = toGrant(data, choice)

  async function addRole(event: FormEvent) {
    event.preventDefault()
    if (!grant) return
    const saved = await onChange(() => api.POST('/api/v1/admin/people/{user_id}/roles', {
      params: { path: { user_id: person.user_id } }, body: grant,
    }), `${person.display_name} ya tiene el rol ${ROLE_NAMES[grant.role]}.`)
    if (saved) {
      setChoice(NO_GRANT)
      setAdding(false)
    }
  }

  function removeRole(assignment: Person['roles'][number]) {
    const question = `¿Quitar a ${person.display_name} el rol ${ROLE_NAMES[assignment.role]} (${assignment.scope_name})?`
    if (!window.confirm(question)) return
    void onChange(() => api.DELETE('/api/v1/admin/roles/{assignment_id}', {
      params: { path: { assignment_id: assignment.assignment_id } },
    }), `Se quitó el rol ${ROLE_NAMES[assignment.role]} a ${person.display_name}.`)
  }

  function toggleAccess() {
    const question = person.is_active
      ? removeAccessQuestion(data.people, person)
      : `¿Devolver el acceso a ${person.display_name}?`
    if (!window.confirm(question)) return
    const left = person.is_active ? cohortsLeftWithoutTeacher(data.people, person) : []
    const done = !person.is_active ? 'Acceso devuelto.'
      : left.length ? `Acceso retirado. Sin docente ahora: ${left.join(', ')}. Asigna otra persona.` : 'Acceso retirado.'
    void onChange(() => api.PUT('/api/v1/admin/people/{user_id}/active', {
      params: { path: { user_id: person.user_id } }, body: { is_active: !person.is_active },
    }), done)
  }

  return (
    <li className={`grid gap-2 rounded-xl border border-line p-3 text-sm ${person.is_active ? '' : 'opacity-70'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">
            {person.display_name}{person.is_me && ' (tú)'}
            {!person.is_active && <span className="ml-2 rounded-md border border-line px-1.5 text-xs">Sin acceso</span>}
          </p>
          <p className="text-xs text-muted">{person.email}</p>
        </div>
        {person.can_change && (
          <div className="flex flex-wrap gap-2">
            {person.is_active && (
              <Button size="sm" variant="ghost" disabled={busy} aria-expanded={adding}
                onClick={() => setAdding((value) => !value)}>
                Dar un rol
              </Button>
            )}
            <Button size="sm" variant="subtle" disabled={busy} onClick={toggleAccess}>
              {person.is_active ? 'Quitar acceso' : 'Devolver acceso'}
            </Button>
          </div>
        )}
      </div>
      <ul className="flex flex-wrap gap-2" aria-label={`Roles de ${person.display_name}`}>
        {person.roles.map((assignment) => (
          <li key={assignment.assignment_id} className="flex items-center gap-1 rounded-full bg-mist px-3 py-1 text-xs">
            <b>{ROLE_NAMES[assignment.role]}</b> · {assignment.scope_name}
            {assignment.can_revoke && (
              <button type="button" disabled={busy} className="-my-1 -mr-2 grid size-7 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-white"
                aria-label={`Quitar ${ROLE_NAMES[assignment.role]} de ${assignment.scope_name}`}
                onClick={() => removeRole(assignment)}>
                <X className="size-3.5" aria-hidden />
              </button>
            )}
          </li>
        ))}
        {!person.roles.length && <li className="text-xs text-muted">Sin roles: no puede ver nada del equipo.</li>}
      </ul>
      {person.is_me && <p className="text-xs text-muted">No puedes cambiar tu propio acceso.</p>}
      {adding && (
        <form className="flex flex-wrap items-end gap-2 rounded-lg bg-mist/60 p-3" onSubmit={addRole}>
          <RoleChooser data={data} choice={choice} onChange={setChoice} idPrefix={`grant-${person.user_id}`} />
          <Button type="submit" size="sm" disabled={busy || !grant}>Dar este rol</Button>
        </form>
      )}
    </li>
  )
}

function RoleChooser({ data, choice, onChange, idPrefix }: {
  data: Data
  choice: Choice
  onChange: (choice: Choice) => void
  idPrefix: string
}) {
  const scopes = choice.role ? data.scopes[choice.role] ?? [] : []
  return (
    <>
      <Field label="Rol" htmlFor={`${idPrefix}-role`}>
        <select id={`${idPrefix}-role`} className={`${inputCls} w-auto`} value={choice.role}
          onChange={(event) => {
            const role = event.target.value as RoleName | ''
            const options = role ? data.scopes[role] ?? [] : []
            // With one possible scope there is nothing to choose.
            onChange({ role, scope: options.length === 1 ? scopeKey(options[0]) : '' })
          }}>
          <option value="">Elige un rol</option>
          {data.grantable_roles.map((role) => <option key={role} value={role}>{ROLE_NAMES[role]}</option>)}
        </select>
      </Field>
      <Field label="Dónde" htmlFor={`${idPrefix}-scope`}>
        <select id={`${idPrefix}-scope`} className={`${inputCls} w-auto max-w-80`} value={choice.scope}
          disabled={!choice.role} onChange={(event) => onChange({ ...choice, scope: event.target.value })}>
          <option value="">Elige el ámbito</option>
          {scopes.map((scope) => <option key={scopeKey(scope)} value={scopeKey(scope)}>{scope.name}</option>)}
        </select>
      </Field>
      {choice.role && <p className="w-full text-xs text-muted">{ROLE_HELP[choice.role]}</p>}
    </>
  )
}

/** The roles as the server saved them (the list reloads after creating), not as the form asked for them. */
function savedRoles(data: Data, created: Schemas['PersonCreated']) {
  return data.people.find((person) => person.user_id === created.user_id)?.roles ?? []
}

function NewPerson({ data, onCreated }: { data: Data; onCreated: () => Promise<void> }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [choice, setChoice] = useState(NO_GRANT)
  const [extra, setExtra] = useState<Grant[]>([])
  const [created, setCreated] = useState<Schemas['PersonCreated']>()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const grant = toGrant(data, choice)
  const roles = grant ? [...extra, grant] : extra
  const nameOf = (item: Grant) => data.scopes[item.role]?.find((option) => scopeKey(option) === scopeKey(item))?.name ?? ''

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !roles.length) return
    setBusy(true)
    setProblem('')
    let saved: Schemas['PersonCreated'] | undefined
    const failure = await adminChange(async () => {
      const result = await api.POST('/api/v1/admin/people', { body: { display_name: name, email, roles } })
      saved = result.data
      return result
    })
    setBusy(false)
    if (failure || !saved) {
      setProblem(failure ?? 'No se pudo crear la cuenta.')
      return
    }
    setCreated(saved)
    setName('')
    setEmail('')
    setChoice(NO_GRANT)
    setExtra([])
    await onCreated()
  }

  return (
    <Card title="Invitar a una persona del equipo">
      {created ? (
        <div className="grid gap-3">
          <Notice tone="warning">La contraseña solo se muestra ahora. Copia el borrador antes de cerrarlo. No se envía nada.</Notice>
          <WelcomeDraftCard draft={buildStaffInvitation(created, savedRoles(data, created), window.location.origin)} />
          <Button variant="ghost" className="justify-self-start" onClick={() => setCreated(undefined)}>Cerrar el borrador</Button>
        </div>
      ) : (
        <form className="grid gap-3 text-sm" onSubmit={submit}>
          {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre (ficticio)" htmlFor="person-name">
              <input id="person-name" className={inputCls} required minLength={2} maxLength={120} value={name}
                onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Correo de demostración (@example.test)" htmlFor="person-email">
              <input id="person-email" type="email" className={inputCls} required maxLength={254} value={email}
                onChange={(event) => setEmail(event.target.value)} />
            </Field>
          </div>
          {extra.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Roles que tendrá">
              {extra.map((item) => (
                <li key={`${item.role}:${scopeKey(item)}`} className="flex items-center gap-1 rounded-full bg-mist px-3 py-1 text-xs">
                  <b>{ROLE_NAMES[item.role]}</b> · {nameOf(item)}
                  <button type="button" aria-label={`No dar ${ROLE_NAMES[item.role]}`} className="cursor-pointer"
                    onClick={() => setExtra(extra.filter((other) => other !== item))}>
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <RoleChooser data={data} choice={choice} onChange={setChoice} idPrefix="new-person" />
            <Button variant="ghost" size="sm" disabled={!grant}
              onClick={() => { if (grant) { setExtra([...extra, grant]); setChoice(NO_GRANT) } }}>
              Añadir otro rol
            </Button>
          </div>
          <Button type="submit" className="justify-self-start" disabled={busy || !roles.length}>
            {busy ? 'Creando…' : 'Crear cuenta y preparar la invitación'}
          </Button>
        </form>
      )}
    </Card>
  )
}
