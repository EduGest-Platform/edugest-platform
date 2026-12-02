import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { callWarnings, type CallSetup } from '../../administration'
import { Button, Card, Field, Notice, PageTitle, inputCls } from '../../ui'
import { adminChange } from './adminRequest'
import { SelectionRulesPanel } from './SelectionRulesPanel'

type Setup = Schemas['SetupOut']

export function ApiSetup() {
  const [setup, setSetup] = useState<Setup>()
  const [problem, setProblem] = useState('')

  const load = useCallback(async () => {
    try {
      const result = await api.GET('/api/v1/admin/setup')
      if (result.data) setSetup(result.data)
      else setProblem(problemText(describeApiError(result.response.status, result.error)))
    } catch {
      setProblem('No se pudo conectar con el servidor.')
    }
  }, [])
  useEffect(() => { void load() }, [load])

  return (
    <>
      <PageTitle title="Programas, convocatorias y cohortes"
        sub="Orden: programa, convocatoria, cohorte. Cada convocatoria avisa de lo que le falta." />
      <div className="grid gap-4">
        {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
        {!setup && !problem && <p role="status">Cargando…</p>}
        {setup && (
          <>
            <div className="grid items-start gap-3 lg:grid-cols-2">
              <NewProgram onSaved={load} />
              <NewCall programs={setup.programs} canPublish={setup.can_publish} onSaved={load} />
            </div>
            <Card title={`Convocatorias (${setup.calls.length})`}>
              <ul className="grid gap-3">
                {setup.calls.map((call) => (
                  <CallItem key={call.id} call={call} canDefineRequirements={setup.can_define_requirements}
                    canPublish={setup.can_publish} onSaved={load}
                    programName={setup.programs.find((program) => program.id === call.program_id)?.nombre ?? call.program_id} />
                ))}
              </ul>
            </Card>
          </>
        )}
      </div>
    </>
  )
}

export function CallItem({ call, programName, canDefineRequirements, canPublish, onSaved }: {
  call: CallSetup
  programName: string
  canDefineRequirements: boolean
  canPublish: boolean
  onSaved: () => Promise<void>
}) {
  const [panel, setPanel] = useState<'cohort' | 'requirement' | null>(null)
  const warnings = callWarnings(call)
  const done = () => { setPanel(null); void onSaved() }
  return (
    <li className="grid gap-2 rounded-xl border border-line p-3 text-sm">
      <div>
        <p className="font-semibold">{call.nombre}</p>
        <p className="text-xs text-muted">
          {programName} · {call.code} · {call.opens_on} a {call.closes_on} · {call.plazas} plazas ·
          {' '}{call.published ? 'Publicada' : 'Borrador'} · {call.requirements} requisitos · {call.selectors} pueden votar
        </p>
      </div>
      {warnings.length === 0 ? (
        <p className="font-medium">Lista para recorrer todo el proceso.</p>
      ) : (
        <ul className="grid gap-1" aria-label="Lo que le falta">
          {warnings.map((warning) => (
            <li key={warning} className="rounded-lg border border-warning-line bg-warning-surface text-warning-text px-2 py-1 text-xs">{warning}</li>
          ))}
        </ul>
      )}
      {call.cohorts.length > 0 && (
        <ul className="grid gap-1">
          {call.cohorts.map((cohort) => (
            <li key={cohort.id} className="text-xs">
              <b>{cohort.nombre}</b> ({cohort.id}) · {cohort.inicio} a {cohort.fin} ·
              {' '}{cohort.teachers.length ? `Docente: ${cohort.teachers.join(', ')}` : 'Sin docente'}
            </li>
          ))}
        </ul>
      )}
      <SelectionRulesPanel callId={call.id} canChange={canPublish} />
      {!call.published && !canPublish && <p className="text-xs text-muted">La publica Administración.</p>}
      {!call.published && canPublish && <PublishCall call={call} onSaved={onSaved} />}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" aria-expanded={panel === 'cohort'}
          onClick={() => setPanel(panel === 'cohort' ? null : 'cohort')}>
          Añadir cohorte
        </Button>
        {canDefineRequirements && (
          <Button size="sm" variant="ghost" aria-expanded={panel === 'requirement'}
            onClick={() => setPanel(panel === 'requirement' ? null : 'requirement')}>
            Definir un requisito
          </Button>
        )}
      </div>
      {panel === 'cohort' && <NewCohort callId={call.id} onSaved={done} />}
      {panel === 'requirement' && <NewRequirement callId={call.id} onSaved={done} />}
    </li>
  )
}

/** Opens a draft call to the public. Asks first: from then on anyone can apply. */
function PublishCall({ call, onSaved }: { call: CallSetup; onSaved: () => Promise<void> }) {
  return (
    <CreateForm submitLabel="Publicar convocatoria" onSaved={() => { void onSaved() }}
      send={() => api.PUT('/api/v1/calls/{call_id}/publication', {
        params: { path: { call_id: call.id } },
        body: { state: 'published', expected_version: call.publication_version },
      })}>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" required />
        Aparecerá en el catálogo y admitirá inscripciones.
      </label>
    </CreateForm>
  )
}

/** One creation form: sends once and shows the rule that stopped it. */
function CreateForm({ submitLabel, send, onSaved, children }: {
  submitLabel: string
  send: Parameters<typeof adminChange>[0]
  onSaved: () => void
  children: ReactNode
}) {
  const [problem, setProblem] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setProblem('')
    setNotice('')
    const failure = await adminChange(send)
    setBusy(false)
    if (failure) {
      setProblem(failure)
      return
    }
    setNotice('Guardado.')
    onSaved()
  }
  return (
    <form className="grid gap-3 text-sm" onSubmit={submit}>
      {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
      {notice && <p role="status">{notice}</p>}
      {children}
      <Button type="submit" size="sm" className="justify-self-start" disabled={busy}>
        {busy ? 'Guardando…' : submitLabel}
      </Button>
    </form>
  )
}

function Input({ id, label, value, onChange, ...rest }: {
  id: string; label: string; value: string; onChange: (value: string) => void
  type?: string; maxLength?: number; minLength?: number; min?: number; max?: number; placeholder?: string
}) {
  return (
    <Field label={label} htmlFor={id}>
      <input id={id} className={inputCls} required value={value} onChange={(event) => onChange(event.target.value)} {...rest} />
    </Field>
  )
}

const asCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '')

function NewProgram({ onSaved }: { onSaved: () => Promise<void> }) {
  const empty = { code: '', nombre: '' }
  const [f, setF] = useState(empty)
  return (
    <Card title="Nuevo programa">
      <CreateForm submitLabel="Crear programa" onSaved={() => { setF(empty); void onSaved() }}
        send={() => api.POST('/api/v1/admin/programs', { body: { ...f, descripcion: '' } })}>
        <Input id="program-name" label="Nombre del programa" value={f.nombre} minLength={3} maxLength={120}
          onChange={(nombre) => setF({ ...f, nombre })} />
        <Input id="program-code" label="Código corto (2 a 8 letras o números)" value={f.code} minLength={2} maxLength={8}
          placeholder="WEB" onChange={(code) => setF({ ...f, code: asCode(code) })} />
      </CreateForm>
    </Card>
  )
}

function NewCall({ programs, canPublish, onSaved }: {
  programs: Setup['programs']
  canPublish: boolean
  onSaved: () => Promise<void>
}) {
  const empty = { program_id: '', code: '', nombre: '', opens_on: '', closes_on: '', plazas: '25', publish: canPublish }
  const [f, setF] = useState(empty)
  return (
    <Card title="Nueva convocatoria">
      <CreateForm submitLabel="Crear convocatoria" onSaved={() => { setF(empty); void onSaved() }}
        send={() => api.POST('/api/v1/admin/calls', { body: { ...f, plazas: Number(f.plazas) } })}>
        <Field label="Programa" htmlFor="call-program">
          <select id="call-program" className={inputCls} required value={f.program_id}
            onChange={(event) => setF({ ...f, program_id: event.target.value })}>
            <option value="">Elige un programa</option>
            {programs.map((program) => <option key={program.id} value={program.id}>{program.nombre}</option>)}
          </select>
        </Field>
        <Input id="call-name" label="Nombre de la convocatoria" value={f.nombre} minLength={3} maxLength={160}
          onChange={(nombre) => setF({ ...f, nombre })} />
        <Input id="call-code" label="Código (empieza los códigos de candidatura)" value={f.code} minLength={3} maxLength={10}
          placeholder="IA27B" onChange={(code) => setF({ ...f, code: asCode(code) })} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Input id="call-opens" label="Abre" type="date" value={f.opens_on} onChange={(opens_on) => setF({ ...f, opens_on })} />
          <Input id="call-closes" label="Cierra" type="date" value={f.closes_on} onChange={(closes_on) => setF({ ...f, closes_on })} />
          <Input id="call-places" label="Plazas" type="number" min={1} max={500} value={f.plazas}
            onChange={(plazas) => setF({ ...f, plazas })} />
        </div>
        {canPublish ? (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={f.publish} onChange={(event) => setF({ ...f, publish: event.target.checked })} />
            Publicarla ya: aparece en el catálogo y admite inscripciones
          </label>
        ) : <p className="text-xs text-muted">Se crea como borrador. La publica Administración.</p>}
      </CreateForm>
    </Card>
  )
}

function NewCohort({ callId, onSaved }: { callId: string; onSaved: () => void }) {
  const [f, setF] = useState({ nombre: '', inicio: '', fin: '' })
  return (
    <div className="rounded-lg bg-mist/60 p-3">
      <CreateForm submitLabel="Crear cohorte" onSaved={onSaved}
        send={() => api.POST('/api/v1/admin/cohorts', { body: { call_id: callId, ...f, timezone: 'Europe/Madrid' } })}>
        <Input id={`cohort-name-${callId}`} label="Nombre de la cohorte" value={f.nombre} minLength={3} maxLength={160}
          onChange={(nombre) => setF({ ...f, nombre })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input id={`cohort-start-${callId}`} label="Empieza" type="date" value={f.inicio}
            onChange={(inicio) => setF({ ...f, inicio })} />
          <Input id={`cohort-end-${callId}`} label="Termina" type="date" value={f.fin} onChange={(fin) => setF({ ...f, fin })} />
        </div>
        <p className="text-xs text-muted">Después, asigna su docente en «Personas y accesos».</p>
      </CreateForm>
    </div>
  )
}

/** A new requirement, version 1. Publishing a new version of an existing one is not offered here yet. */
function NewRequirement({ callId, onSaved }: { callId: string; onSaved: () => void }) {
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<'required' | 'recommended'>('required')
  const [reference] = useState(() => `req-${Date.now().toString(36)}`)
  return (
    <div className="rounded-lg bg-mist/60 p-3">
      <CreateForm submitLabel="Publicar requisito" onSaved={onSaved}
        send={() => api.POST('/api/v1/calls/{call_id}/requirements', {
          params: { path: { call_id: callId } },
          body: { ref: reference, code: reference, label, kind, expected_version: 0 },
        })}>
        <Input id={`requirement-label-${callId}`} label="Requisito, sin pedir datos sensibles" value={label} maxLength={200}
          onChange={setLabel} />
        <Field label="Tipo" htmlFor={`requirement-kind-${callId}`}>
          <select id={`requirement-kind-${callId}`} className={inputCls} value={kind}
            onChange={(event) => setKind(event.target.value as typeof kind)}>
            <option value="required">Obligatorio</option>
            <option value="recommended">Recomendado</option>
          </select>
        </Field>
        <p className="text-xs text-muted">Una vez publicado no se edita ni se borra.</p>
      </CreateForm>
    </div>
  )
}
