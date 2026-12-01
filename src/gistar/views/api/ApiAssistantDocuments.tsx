import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import {
  ACCEPT_ATTRIBUTE, ORIGIN_TEXT, STATUS_TEXT, TITLE_MAX, emptyUploadForm, formatDay, readFileAsBase64, searchText,
  titleFromFileName, uploadBody, uploadedText, validateUpload, type KnowledgeDocument, type UploadFormState,
} from '../../assistantDocuments'
import { Button, Card, Field, Notice, PageTitle, Table, inputCls } from '../../ui'
import { useAcademicCohorts } from './ApiCohorts'

type DocumentList = Schemas['KnowledgeDocumentList']
/** What the upload form is for: a new document, or a new version of one uploaded from the web. */
type UploadTarget = { kind: 'new' } | { kind: 'version'; doc: KnowledgeDocument }

/**
 * KAN-63 (T60): «Documentos del asistente». Teachers upload, retire and delete the documents of their cohorts;
 * coordination only reads the list. The server checks permissions, formats and personal data on every request.
 */
export function ApiAssistantDocuments() {
  const { cohorts, loading, error, retry } = useAcademicCohorts()
  const [selected, setSelected] = useState('')
  const cohort = cohorts.find((item) => item.id === selected) ?? cohorts[0]
  return (
    <div className="grid gap-4">
      <PageTitle
        title="Documentos del asistente"
        sub="Los documentos de la cohorte con los que responde el asistente. Solo el equipo docente los sube y los retira."
      />
      {loading && <p role="status">Cargando cohortes…</p>}
      {error && (
        <>
          <Notice tone="warning" live="assertive">{error}</Notice>
          <div><Button onClick={retry}>Volver a cargar</Button></div>
        </>
      )}
      {!loading && !error && !cohort && <p>No hay cohortes disponibles en tu ámbito.</p>}
      {cohort && (
        <>
          <Card>
            <Field label="Cohorte" htmlFor="doc-cohort">
              <select id="doc-cohort" className={inputCls} value={cohort.id} onChange={(event) => setSelected(event.target.value)}>
                {cohorts.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
              </select>
            </Field>
          </Card>
          <CohortDocuments key={cohort.id} cohortId={cohort.id} />
        </>
      )}
    </div>
  )
}

function CohortDocuments({ cohortId }: { cohortId: string }) {
  const [list, setList] = useState<DocumentList>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [target, setTarget] = useState<UploadTarget | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    api.GET('/api/v1/cohorts/{cohort_id}/knowledge-documents', { params: { path: { cohort_id: cohortId } }, signal: controller.signal })
      .then(({ data, error: problem, response }) => {
        if (controller.signal.aborted) return
        if (data) setList(data)
        else setError(problemText(describeApiError(response.status, problem)))
      })
      .catch(() => { if (!controller.signal.aborted) setError('No se pudo conectar con el servidor.') })
    return () => controller.abort()
  }, [cohortId, attempt])

  const reload = (text: string) => {
    setMessage(text)
    setTarget(null)
    setAttempt((value) => value + 1)
  }

  return (
    <Card
      title="Documentos de la cohorte"
      action={list?.can_upload && !target && (
        <Button variant="ghost" onClick={() => { setTarget({ kind: 'new' }); setMessage('') }}>Subir documento</Button>
      )}
    >
      <p className="mb-3 text-sm text-muted">
        El asistente solo usa los documentos vigentes y cita cada uno con su clave. Retirar un documento hace que deje de usarlo
        al momento; borrarlo solo es posible cuando ya está retirado. Los documentos del repositorio se gestionan en el repositorio.
      </p>
      {message && <Notice live="polite">{message}</Notice>}
      {target && <UploadForm cohortId={cohortId} target={target} onDone={reload} onCancel={() => setTarget(null)} />}
      {error && (
        <div className="grid justify-items-start gap-2">
          <Notice tone="warning" live="assertive">{error}</Notice>
          <Button variant="ghost" onClick={() => setAttempt((value) => value + 1)}>Volver a cargar</Button>
        </div>
      )}
      {!list && !error && <p role="status">Cargando documentos…</p>}
      {list && !list.items.length && <p className="text-sm text-muted">Esta cohorte todavía no tiene documentos para el asistente.</p>}
      {list && list.items.length > 0 && (
        <DocumentTable items={list.items} canUpload={list.can_upload} onNewVersion={(doc) => { setTarget({ kind: 'version', doc }); setMessage('') }}
          onChanged={reload} />
      )}
    </Card>
  )
}

export function DocumentTable({ items, canUpload, onNewVersion, onChanged }: {
  items: KnowledgeDocument[]
  canUpload: boolean
  onNewVersion: (doc: KnowledgeDocument) => void
  onChanged: (message: string) => void
}) {
  return (
    <Table head={['Clave', 'Documento', 'Vigencia', 'Estado', 'Acciones']}>
      {items.map((doc) => (
        <tr key={doc.id}>
          <td className="font-mono text-xs">{doc.source_key} · {doc.version}</td>
          <td>
            <p className="font-medium text-ink">{doc.title}</p>
            <p className="text-xs text-muted">{ORIGIN_TEXT[doc.origin]} · {doc.chunks} fragmentos · {searchText(doc)}</p>
          </td>
          <td className="text-sm">{formatDay(doc.valid_from)} – {formatDay(doc.valid_until)}</td>
          <td><span className={`text-sm font-semibold ${doc.status === 'vigente' ? 'text-teal-700' : 'text-muted'}`}>{STATUS_TEXT[doc.status]}</span></td>
          <td>
            <div className="flex flex-wrap gap-2">
              {canUpload && doc.can_retire && <Button size="sm" variant="ghost" onClick={() => onNewVersion(doc)}>Subir versión nueva</Button>}
              {doc.can_retire && <DocumentAction doc={doc} action="retire" onDone={onChanged} />}
              {doc.can_delete && <DocumentAction doc={doc} action="delete" onDone={onChanged} />}
              {!doc.can_retire && !doc.can_delete && <span className="text-xs text-muted">Sin acciones</span>}
            </div>
          </td>
        </tr>
      ))}
    </Table>
  )
}

const ACTION_TEXT = {
  retire: {
    button: 'Retirar', confirm: 'Confirmar retirada', busy: 'Retirando…',
    question: 'El asistente dejará de usarlo al momento. ¿Lo retiras?',
    done: (doc: KnowledgeDocument) => `«${doc.title}» (${doc.version}) retirado. El asistente ya no lo usa.`,
  },
  delete: {
    button: 'Borrar', confirm: 'Confirmar borrado', busy: 'Borrando…',
    question: 'Se borra con todos sus fragmentos y no se puede deshacer. Queda constancia en la auditoría. ¿Lo borras?',
    done: (doc: KnowledgeDocument) => `«${doc.title}» (${doc.version}) borrado.`,
  },
} as const

/** Retire or delete after an explicit confirmation step. A second click while sending does nothing. */
function DocumentAction({ doc, action, onDone }: { doc: KnowledgeDocument; action: 'retire' | 'delete'; onDone: (message: string) => void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const sending = useRef(false)
  const text = ACTION_TEXT[action]

  async function run() {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setProblem('')
    try {
      const path = { params: { path: { document_id: doc.id } } }
      const { error, response } = action === 'retire'
        ? await api.POST('/api/v1/knowledge-documents/{document_id}/retire', path)
        : await api.DELETE('/api/v1/knowledge-documents/{document_id}', path)
      if (response.ok) onDone(text.done(doc))
      else setProblem(problemText(describeApiError(response.status, error)))
    } catch {
      setProblem('No se pudo conectar con el servidor. Inténtalo de nuevo.')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  if (!confirming) return <Button size="sm" variant="ghost" onClick={() => setConfirming(true)}>{text.button}</Button>
  return (
    <div className="grid max-w-xs gap-1.5" role="group" aria-label={`${text.button} ${doc.title}`}>
      <p className="text-xs font-semibold">{text.question}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={run}>{busy ? text.busy : text.confirm}</Button>
        <Button size="sm" variant="subtle" disabled={busy} onClick={() => { setConfirming(false); setProblem('') }}>Cancelar</Button>
      </div>
      {problem && <p role="alert" className="text-xs text-warning-text">{problem}</p>}
    </div>
  )
}

function UploadForm({ cohortId, target, onDone, onCancel }: {
  cohortId: string
  target: UploadTarget
  onDone: (message: string) => void
  onCancel: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [form, setForm] = useState<UploadFormState>(() => emptyUploadForm(target.kind === 'version' ? target.doc.title : ''))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const set = <K extends keyof UploadFormState>(key: K, value: UploadFormState[K]) => setForm((prev) => ({ ...prev, [key]: value }))

  useEffect(() => { document.getElementById('doc-file')?.focus() }, [])
  useEffect(() => { if (tried) setErrors(validateUpload(file, form)) }, [tried, file, form])

  function choose(chosen: File | null) {
    setFile(chosen)
    if (chosen && !form.title.trim()) set('title', titleFromFileName(chosen.name))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const found = validateUpload(file, form)
    setTried(true)
    setErrors(found)
    setServerError('')
    const first = Object.keys(found)[0]
    if (first || !file) {
      if (first) document.getElementById(first)?.focus()
      return
    }
    if (sending.current) return
    sending.current = true
    setBusy(true)
    try {
      const content = await readFileAsBase64(file)
      const { data, error, response } = await api.POST('/api/v1/cohorts/{cohort_id}/knowledge-documents', {
        params: { path: { cohort_id: cohortId } },
        body: uploadBody(file, content, form, target.kind === 'version' ? target.doc.id : undefined),
      })
      if (data) onDone(uploadedText(data))
      else setServerError(problemText(describeApiError(response.status, error)))
    } catch {
      setServerError('No se pudo leer el archivo o conectar con el servidor. Inténtalo de nuevo.')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  const described = (id: string, hint = false) => ({
    'aria-invalid': errors[id] ? true : undefined,
    'aria-describedby': [hint && `${id}-hint`, errors[id] && `${id}-error`].filter(Boolean).join(' ') || undefined,
  })
  const errorLine = (id: string) => errors[id] && <p id={`${id}-error`} className="text-sm font-semibold text-warning-text">{errors[id]}</p>

  return (
    <form onSubmit={submit} noValidate className="mb-4 grid gap-3 rounded-xl border border-line p-4" aria-label="Subir documento">
      <h3 className="font-semibold">
        {target.kind === 'version' ? `Versión nueva de «${target.doc.title}» (${target.doc.source_key})` : 'Documento nuevo'}
      </h3>
      {target.kind === 'version' && <p className="text-sm text-muted">Al subirla, la versión {target.doc.version} queda retirada.</p>}
      <Field label="Archivo (obligatorio)" htmlFor="doc-file">
        <input id="doc-file" type="file" accept={ACCEPT_ATTRIBUTE} className={inputCls}
          onChange={(event) => choose(event.target.files?.[0] ?? null)} {...described('doc-file', true)} />
        <p id="doc-file-hint" className="text-xs text-muted">
          PDF con texto seleccionable, Markdown (.md) o texto (.txt), hasta 5 MB. Un PDF escaneado no se puede leer.
        </p>
        {errorLine('doc-file')}
      </Field>
      <Field label="Título (obligatorio)" htmlFor="doc-title">
        <input id="doc-title" className={inputCls} maxLength={TITLE_MAX} value={form.title} onChange={(event) => set('title', event.target.value)}
          {...described('doc-title', true)} />
        <p id="doc-title-hint" className="text-xs text-muted">Es el nombre con el que el asistente lo citará.</p>
        {errorLine('doc-title')}
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Vigente desde (opcional)" htmlFor="doc-from">
          <input id="doc-from" type="date" className={inputCls} value={form.validFrom} onChange={(event) => set('validFrom', event.target.value)}
            {...described('doc-from', true)} />
          <p id="doc-from-hint" className="text-xs text-muted">Si lo dejas vacío, desde hoy.</p>
        </Field>
        <Field label="Vigente hasta (opcional)" htmlFor="doc-until">
          <input id="doc-until" type="date" className={inputCls} value={form.validUntil} onChange={(event) => set('validUntil', event.target.value)}
            {...described('doc-until', true)} />
          <p id="doc-until-hint" className="text-xs text-muted">Si lo dejas vacío, no caduca.</p>
          {errorLine('doc-until')}
        </Field>
      </div>
      <div className="grid gap-1">
        <label className="flex items-start gap-2.5 text-sm">
          <input id="doc-synthetic" type="checkbox" className="mt-0.5 size-4 accent-teal" checked={form.syntheticConfirmed}
            onChange={(event) => set('syntheticConfirmed', event.target.checked)} {...described('doc-synthetic')} />
          Confirmo que el documento solo contiene datos ficticios: sin nombres, correos, teléfonos ni documentos de identidad de personas reales.
        </label>
        {errorLine('doc-synthetic')}
      </div>
      {serverError && <Notice tone="warning" live="assertive">{serverError}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{busy ? 'Subiendo y preparando…' : 'Subir documento'}</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Cancelar</Button>
      </div>
    </form>
  )
}
