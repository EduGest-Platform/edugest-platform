import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MessageSquareText, Send, Sparkles, Square, X } from 'lucide-react'
import type { Schemas } from '../../shared/api/client'
import { AssistantStreamError, streamAssistant } from '../../shared/api/assistantStream'
import { useApiSession } from '../../shared/api/session'
import type { Role } from '../types'
import { listAssistantCohorts } from '../views/api/askAssistant'
import { DocumentAnswer, historyFrom } from '../views/api/ApiAssistant'

type Exchange = { question: string; result: Schemas['AskOut'] }

/** KAN-63: a few questions to start with, so nobody has to guess what the assistant can answer. */
const EXAMPLES: Partial<Record<Role, string[]>> = {
  coder: ['¿Qué días tengo clase presencial?', '¿Cómo justifico una falta?', '¿Qué puedes hacer?'],
  docente: ['¿Qué nivel necesita un coder para aprobar?', '¿En cuántos días hay que dar el feedback?', '¿Qué puedes hacer?'],
}
const STAFF_EXAMPLES = ['¿Qué puedes hacer?', '¿Cuándo es el demo day?', '¿Cómo se evalúan las competencias?']

export function AssistantWidget({ role }: { role: Role }) {
  const { me } = useApiSession()
  const [question, setQuestion] = useState('')
  const [cohort, setCohort] = useState('')
  const [cohorts, setCohorts] = useState<Schemas['AcademicCohortOut'][]>([])
  const [cohortStatus, setCohortStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [cohortAttempt, setCohortAttempt] = useState(0)
  const [messages, setMessages] = useState<Exchange[]>([])
  const [waiting, setWaiting] = useState('')
  const [partial, setPartial] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const pending = useRef<AbortController | null>(null)
  // Coders read their documents through an enrollment; staff through their cohorts. Others have none yet (KAN-63).
  const noDocuments = cohortStatus !== 'loading' && !cohorts.length && !me?.enrollments.length

  useEffect(() => () => {
    const controller = pending.current
    pending.current = null
    controller?.abort()
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    setCohortStatus('loading')
    void listAssistantCohorts(controller.signal).then(({ data }) => {
      if (controller.signal.aborted) return
      setCohorts(data ?? [])
      setCohortStatus(data ? 'ready' : 'error')
    }).catch(() => {
      if (!controller.signal.aborted) setCohortStatus('error')
    })
    return () => controller.abort()
  }, [cohortAttempt])
  useEffect(() => {
    if (dialog.current?.open) end.current?.scrollIntoView({
      block: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }, [messages, waiting, partial, error])

  function stop() {
    const controller = pending.current
    if (!controller) return
    pending.current = null
    controller.abort()
    setQuestion(waiting)
    setWaiting('')
    setPartial('')
    setError('')
    setStatus('Consulta detenida.')
    input.current?.focus()
  }

  function clear(restoreFocus = false) {
    const controller = pending.current
    pending.current = null
    controller?.abort()
    setStatus('')
    setMessages([])
    setWaiting('')
    setPartial('')
    setQuestion('')
    setError('')
    if (restoreFocus) input.current?.focus()
  }

  async function ask(event: FormEvent) {
    event.preventDefault()
    const text = question.trim()
    if (pending.current || text.length < 3 || text.length > 500) return
    const controller = new AbortController()
    pending.current = controller
    input.current?.focus()
    setStatus('')
    setWaiting(text)
    setPartial('')
    setQuestion('')
    setError('')
    try {
      const result = await streamAssistant({ question: text, cohort_id: cohort.trim() || null, history: historyFrom(messages) }, controller.signal, {
        onPhase: () => {},
        onDelta: delta => {
          if (pending.current === controller) setPartial(previous => previous + delta)
        },
      })
      if (pending.current !== controller) return
      setMessages(previous => [...previous.slice(-9), { question: text, result }])
    } catch (cause) {
      if (pending.current === controller) {
        setError(cause instanceof AssistantStreamError ? cause.message : 'No se pudo consultar el asistente. Inténtalo de nuevo.')
        setQuestion(text)
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setWaiting('')
        setPartial('')
      }
    }
  }

  return (
    <>
      <button ref={launcher} type="button" data-tour="assistant" aria-label="Abrir asistente EduGest" aria-haspopup="dialog"
        onClick={() => { dialog.current?.showModal(); input.current?.focus() }}
        className="fixed bottom-4 right-4 z-40 flex size-12 items-center justify-center gap-2 rounded-full bg-navy font-semibold text-white shadow-xl motion-safe:transition-transform motion-safe:hover:-translate-y-1 sm:bottom-5 sm:right-5 sm:size-auto sm:px-4 sm:py-3">
        {/* On phones only the icon shows, so the button covers less of the page; its name stays in aria-label. */}
        <MessageSquareText className="size-5 text-gold" aria-hidden /> <span className="hidden sm:inline">Asistente</span>
      </button>
      <dialog ref={dialog} aria-labelledby="floating-assistant-title" onCancel={stop} onClose={() => {
        // A close event can be delivered after the same dialog has reopened.
        if (dialog.current?.open) return
        stop()
        launcher.current?.focus()
      }}
        className="fixed inset-auto bottom-3 right-3 m-0 w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-2xl border border-line bg-white text-ink shadow-2xl backdrop:bg-navy/25 sm:bottom-6 sm:right-6 motion-safe:open:animate-[assistant-enter_200ms_ease-out]">
        <div className="flex h-[min(680px,calc(100dvh-1.5rem))] flex-col">
          <header className="flex shrink-0 items-center gap-3 bg-navy p-4 text-white">
            <Sparkles className="size-6 text-gold" aria-hidden />
            <div className="min-w-0 flex-1">
              <h2 id="floating-assistant-title" className="font-bold">Asistente EduGest</h2>
              <p className="text-xs text-gold">Documentación y registros</p>
            </div>
            <button type="button" aria-label="Cerrar asistente" onClick={() => { stop(); dialog.current?.close() }} className="rounded-lg p-2 hover:bg-white/10 focus-visible:outline-gold">
              <X className="size-5" aria-hidden />
            </button>
          </header>
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2 text-xs">
            <span>Tus cohortes</span>
            <button type="button" onClick={() => clear(true)} className="font-semibold text-blue hover:underline">Limpiar conversación</button>
          </div>
          <div className="shrink-0 border-b border-line px-4 py-2">
            <label htmlFor="floating-assistant-cohort" className="block text-xs font-semibold text-muted">Cohorte (opcional)</label>
            <select id="floating-assistant-cohort" value={cohort} disabled={!!waiting || cohortStatus !== 'ready'}
              onChange={event => { clear(); setCohort(event.target.value) }}
              className="mt-1 w-full rounded-lg border border-line px-2 py-1.5 text-sm">
              <option value="">Ámbito autorizado</option>
              {cohorts.map(item => <option key={item.id} value={item.id}>{item.nombre} · {item.id}</option>)}
            </select>
            {cohortStatus === 'loading' && <p role="status" className="mt-1 text-xs text-muted">Cargando cohortes…</p>}
            {cohortStatus === 'error' && <p role="status" className="mt-1 text-xs text-muted">No se pudo cargar la lista de cohortes. Puedes preguntar igualmente. <button type="button" disabled={!!waiting} onClick={() => setCohortAttempt(n => n + 1)} className="font-semibold text-blue underline disabled:opacity-40">Reintentar carga</button></p>}
          </div>
          <div role="log" aria-label="Conversación del asistente" aria-live="polite" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-canvas p-4">
            <p className="mr-6 rounded-2xl rounded-tl-sm border border-line bg-white p-3 text-sm">¡Hola! Pregúntame lo que necesites sobre los documentos de tu formación. Te responderé con mis palabras y siempre con la fuente.</p>
            {noDocuments ? (
              <p role="status" className="mr-6 rounded-lg border border-line bg-white p-3 text-sm">Todavía no hay documentos del asistente para tu perfil. Cuando el equipo los añada, podrás consultarlos aquí.</p>
            ) : !messages.length && !waiting && (
              <div className="flex flex-wrap gap-2" aria-label="Preguntas de ejemplo">
                {(EXAMPLES[role] ?? STAFF_EXAMPLES).map(example => (
                  <button key={example} type="button" onClick={() => { setQuestion(example); input.current?.focus() }}
                    className="rounded-full border border-blue bg-white px-3 py-1.5 text-xs font-semibold text-blue hover:bg-blue/5">
                    {example}
                  </button>
                ))}
              </div>
            )}
            {messages.map((message, index) => (
              <article key={index} className="grid gap-2 break-words">
                <p className="ml-8 justify-self-end whitespace-pre-wrap rounded-2xl rounded-br-sm bg-navy px-4 py-3 text-white">{message.question}</p>
                <div className="mr-3 rounded-2xl rounded-tl-sm border border-line bg-white p-3"><DocumentAnswer result={message.result} /></div>
              </article>
            ))}
            {waiting && <>
              <p className="ml-8 whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-navy px-4 py-3 text-white">{waiting}</p>
              {partial && <p className="mr-3 whitespace-pre-wrap break-words rounded-2xl border border-line bg-white p-3 text-sm">{partial}</p>}
              <div role="status" className="flex items-center gap-2 text-sm text-muted">
                <span aria-hidden className="flex gap-1">{[0, 1, 2].map(i => <span key={i} className="size-2 rounded-full bg-blue motion-safe:animate-pulse" style={{ animationDelay: `${i * 150}ms` }} />)}</span>
                {partial ? 'Recibiendo respuesta…' : 'Consultando fuentes…'}
              </div>
            </>}
            {error && <p role="alert" className="rounded-lg border border-line bg-white p-3 text-sm">{error}</p>}
            <div ref={end} />
          </div>
          <p role="status" className="sr-only">{status}</p>
          <form onSubmit={event => void ask(event)} className="shrink-0 border-t border-line p-3">
            <div className="flex items-end gap-2 rounded-xl border border-line p-2 focus-within:border-blue">
              <textarea ref={input} aria-label="Pregunta al asistente" aria-describedby="assistant-question-length" placeholder="Escribe tu pregunta…" rows={2} maxLength={500} value={question}
                readOnly={!!waiting} disabled={noDocuments}
                onChange={event => setQuestion(event.target.value)}
                onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!pending.current) event.currentTarget.form?.requestSubmit() } }}
                className="min-w-0 flex-1 resize-none bg-transparent p-1 text-sm" />
              {waiting ? (
                <button type="button" aria-label="Detener consulta" onClick={stop} className="rounded-xl bg-navy p-3 text-white">
                  <Square className="size-4" aria-hidden />
                </button>
              ) : (
                <button type="submit" aria-label="Enviar pregunta" disabled={noDocuments || question.trim().length < 3} className="rounded-xl bg-blue p-3 text-white disabled:opacity-40">
                  <Send className="size-4" aria-hidden />
                </button>
              )}
            </div>
            <p id="assistant-question-length" className="mt-1 text-right text-xs text-muted">{question.length}/500 caracteres</p>
            <p className="mt-2 text-xs text-muted">No incluyas datos personales. Recuerdo los últimos mensajes para entenderte; no se guardan en el servidor.</p>
          </form>
        </div>
      </dialog>
    </>
  )
}
