import { useEffect, useState } from 'react'
import { api, type Schemas } from '../../../shared/api/client'
import { Button, Notice } from '../../ui'

type Check = Schemas['KnowledgeCheckOut']

/** What the parent form needs to know: the question ids, or null when the course has no test. */
export type CheckState = { status: 'loading' } | { status: 'error' } | { status: 'none' } | { status: 'ready'; questionIds: string[] }

/**
 * Short knowledge check of the chosen course (KAN-42). The server sends the questions without the answers
 * and scores them when the application is sent. The result is orientative and never excludes anyone.
 */
export function KnowledgeCheck({
  callId, answers, onAnswer, onState, error,
}: {
  callId: string
  answers: Record<string, string>
  onAnswer: (questionId: string, optionId: string) => void
  onState: (state: CheckState) => void
  error?: string
}) {
  const [check, setCheck] = useState<Check | null>(null)
  const [state, setState] = useState<CheckState['status']>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!callId) return
    const controller = new AbortController()
    setState('loading')
    setCheck(null)
    onState({ status: 'loading' })
    api
      .GET('/api/v1/public/calls/{call_id}/knowledge-check', { params: { path: { call_id: callId } }, signal: controller.signal })
      .then(({ data, response }) => {
        if (controller.signal.aborted) return
        if (data) {
          setCheck(data)
          setState('ready')
          onState({ status: 'ready', questionIds: data.preguntas.map((q) => q.id) })
        } else if (response.status === 404) {
          setState('none')
          onState({ status: 'none' })
        } else {
          setState('error')
          onState({ status: 'error' })
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setState('error')
        onState({ status: 'error' })
      })
    return () => controller.abort()
    // onState is a setter from the parent; reloading only depends on the course and on «retry».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, attempt])

  if (!callId) return <p className="text-sm text-muted">Elige primero una formación para ver su prueba.</p>
  if (state === 'loading') return <Notice live="polite">Cargando la prueba de nivel…</Notice>
  if (state === 'none') return <p className="text-sm text-muted">Esta formación no tiene prueba de nivel. Puedes enviar tu solicitud sin ella.</p>
  if (state === 'error' || !check)
    return (
      <div className="grid justify-items-start gap-2">
        <Notice tone="warning" live="assertive">No hemos podido cargar la prueba de nivel. Inténtalo de nuevo.</Notice>
        <Button type="button" variant="ghost" onClick={() => setAttempt((n) => n + 1)}>Volver a cargar la prueba</Button>
      </div>
    )

  return (
    <div className="grid gap-4">
      <p className="text-sm">
        Son {check.preguntas.length} preguntas cortas sobre <b>{check.titulo.toLowerCase()}</b>. Nos ayudan a conocer tu punto de partida:
        no es un examen y <b>no sirve para descartar a nadie</b>. Si no sabes una respuesta, elige «Todavía no lo sé».
      </p>
      {check.ejemplo && <p className="text-xs text-muted">Preguntas de ejemplo, pendientes de revisión por el equipo docente.</p>}
      {check.preguntas.map((q, index) => (
        <fieldset key={q.id} className="grid gap-2 rounded-xl border border-line p-3">
          <legend className="px-1 text-sm font-semibold text-ink">
            {index + 1}. {q.texto}
          </legend>
          {q.opciones.map((o) => (
            <label key={o.id} className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input
                type="radio"
                className="mt-0.5 size-4 accent-teal"
                name={`test-${q.id}`}
                value={o.id}
                checked={answers[q.id] === o.id}
                onChange={() => onAnswer(q.id, o.id)}
              />
              {o.texto}
            </label>
          ))}
        </fieldset>
      ))}
      {error && <p className="text-sm font-semibold text-rose-800" role="alert">{error}</p>}
    </div>
  )
}
