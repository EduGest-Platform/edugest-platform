import { useEffect, useState, type FormEvent } from 'react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { Button, Notice, inputCls } from '../../ui'

type Row = { id?: string; name: string; description: string }

const MAX_CRITERIA = 10

/**
 * The evaluation criteria of a call (KAN-48). Everybody who reads the call sees them; administration changes them.
 * A removed criterion is retired by the server, so the scores already given keep their meaning.
 */
export function SelectionCriteriaEditor({ callId }: { callId: string }) {
  const [data, setData] = useState<Schemas['CriteriaOut']>()
  const [rows, setRows] = useState<Row[]>([])
  const [problem, setProblem] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  function show(next: Schemas['CriteriaOut']) {
    setData(next)
    setRows(next.criteria.map(({ id, name, description }) => ({ id, name, description })))
  }

  useEffect(() => {
    const controller = new AbortController()
    api.GET('/api/v1/calls/{call_id}/selection-criteria', { params: { path: { call_id: callId } }, signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        if (result.data) show(result.data)
        else setProblem(problemText(describeApiError(result.response.status, result.error)))
      })
      .catch(() => { if (!controller.signal.aborted) setProblem('No se pudieron cargar los criterios.') })
    return () => controller.abort()
  }, [callId])

  if (problem && !data) return <Notice tone="warning" live="polite">{problem}</Notice>
  if (!data) return <p role="status">Cargando criterios…</p>

  const change = (index: number, patch: Partial<Row>) => {
    setNotice('')
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (rows.some((row) => !row.name.trim())) return setProblem('Cada criterio necesita un nombre.')
    setBusy(true)
    setProblem('')
    try {
      const result = await api.PUT('/api/v1/calls/{call_id}/selection-criteria', {
        params: { path: { call_id: callId } },
        body: { criteria: rows.map((row) => ({ id: row.id ?? null, name: row.name.trim(), description: row.description.trim() })) },
      })
      if (!result.data) return setProblem(problemText(describeApiError(result.response.status, result.error)))
      show(result.data)
      setNotice('Criterios guardados. Las puntuaciones ya dadas se conservan.')
    } catch {
      setProblem('No se pudieron guardar los criterios. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const scale = data.scale.map((level) => `${level.value} ${level.label}`).join(' · ')
  return (
    <div className="grid gap-2">
      <h5 className="font-semibold">Criterios de evaluación</h5>
      <p className="text-xs text-muted">Escala: {scale}. Quien vota puntúa todos los criterios antes de votar.</p>
      {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
      {notice && <p role="status" className="text-xs">{notice}</p>}
      {!data.can_edit ? (
        <ol className="grid list-decimal gap-1 pl-5">
          {data.criteria.map((criterion) => (
            <li key={criterion.id}><b>{criterion.name}</b>{criterion.description && <span className="text-muted"> — {criterion.description}</span>}</li>
          ))}
        </ol>
      ) : (
        <form className="grid gap-2" onSubmit={save}>
          {rows.map((row, index) => (
            <fieldset key={row.id ?? `new-${index}`} className="grid gap-1.5 rounded-lg bg-white p-2 sm:grid-cols-[1fr_2fr_auto]" disabled={busy}>
              <legend className="sr-only">Criterio {index + 1}</legend>
              <input aria-label={`Nombre del criterio ${index + 1}`} className={inputCls} maxLength={80} required value={row.name}
                onChange={(event) => change(index, { name: event.target.value })} />
              <input aria-label={`Descripción del criterio ${index + 1}`} className={inputCls} maxLength={300} placeholder="Qué se valora"
                value={row.description} onChange={(event) => change(index, { description: event.target.value })} />
              <Button size="sm" variant="ghost" disabled={rows.length === 1}
                aria-label={`Quitar el criterio ${row.name || index + 1}`}
                onClick={() => setRows((current) => current.filter((_, i) => i !== index))}>Quitar</Button>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" disabled={busy || rows.length >= MAX_CRITERIA}
              onClick={() => setRows((current) => [...current, { name: '', description: '' }])}>Añadir criterio</Button>
            <Button type="submit" size="sm" disabled={busy}>{busy ? 'Guardando…' : 'Guardar criterios'}</Button>
          </div>
          <p className="text-xs text-muted">Un criterio quitado se retira: sus puntuaciones se conservan en el historial.</p>
        </form>
      )}
    </div>
  )
}
