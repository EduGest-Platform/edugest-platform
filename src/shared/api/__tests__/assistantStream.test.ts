import { describe, expect, it, vi } from 'vitest'
import { readAssistantStream } from '../assistantStream'

const encoder = new TextEncoder()

describe('assistant SSE reader', () => {
  it('dispatches progress before the answer, even with split UTF-8 and CRLF frames', async () => {
    let writer!: ReadableStreamDefaultController<Uint8Array>
    const stream = new ReadableStream<Uint8Array>({ start: controller => { writer = controller } })
    const onPhase = vi.fn()
    const onDelta = vi.fn()
    const answer = readAssistantStream(stream, { onPhase, onDelta })
    const progress = encoder.encode('event: phase\r\ndata: {"source_kind":"documents"}\r\n\r\n'
      + 'event: delta\r\ndata: {"text":"sí"}\r\n\r\n')
    for (const byte of progress) writer.enqueue(Uint8Array.of(byte))
    await vi.waitFor(() => expect(onDelta).toHaveBeenCalledWith('sí'))
    expect(onPhase).toHaveBeenCalledWith('documents')

    writer.enqueue(encoder.encode('event: answer\ndata: {"answer":"sí","status":"answered","source_kind":"documents","mode":"extractive","retrieval":"keyword","as_of":"2026-11-26","citations":[],"scope_cohorts":[]}\n\n'))
    await expect(answer).resolves.toMatchObject({ answer: 'sí', status: 'answered' })
  })

  it('accepts answers written by the AI and conversation replies (KAN-63)', async () => {
    const stream = new ReadableStream<Uint8Array>({ start(controller) {
      controller.enqueue(encoder.encode('event: phase\ndata: {"source_kind":"conversation"}\n\n'
        + 'event: answer\ndata: {"answer":"Hola","status":"answered","source_kind":"conversation","mode":"generated","retrieval":null,"as_of":"2026-11-30","citations":[],"scope_cohorts":[],"model":"gemini-test"}\n\n'))
      controller.close()
    } })
    const onPhase = vi.fn()
    await expect(readAssistantStream(stream, { onPhase, onDelta: vi.fn() })).resolves.toMatchObject({ mode: 'generated' })
    expect(onPhase).toHaveBeenCalledWith('conversation')
  })

  it('rejects a connection that closes without a terminal answer', async () => {
    const stream = new ReadableStream<Uint8Array>({ start(controller) {
      controller.enqueue(encoder.encode('event: delta\ndata: {"text":"Incompleta"}\n\n'))
      controller.close()
    } })
    await expect(readAssistantStream(stream, { onPhase: vi.fn(), onDelta: vi.fn() }))
      .rejects.toThrow('respuesta completa')
  })
})


it.each(['not-json', 'null', '{}', '{"answer":"sí","status":"answered"}', '{"answer":"sí","status":"unknown"}'])('rejects invalid terminal payload %s and releases the reader', async payload => {
  const cancel = vi.fn()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(encoder.encode('event: answer\ndata: ' + payload + '\n\n')) },
    cancel,
  })
  await expect(readAssistantStream(stream, { onPhase: vi.fn(), onDelta: vi.fn() })).rejects.toThrow('no es válida')
  expect(cancel).toHaveBeenCalled()
  expect(stream.locked).toBe(false)
})


it('ignores unknown events and rejects server errors without leaking their payload', async () => {
  const cancel = vi.fn()
  const onDelta = vi.fn()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('event: extension\ndata: not-json\n\nevent: delta\ndata: {"text":"partial"}\n\nevent: error\ndata: {"detail":"private-provider-detail"}\n\n'))
    },
    cancel,
  })
  await expect(readAssistantStream(stream, { onPhase: vi.fn(), onDelta })).rejects.not.toThrow('private-provider-detail')
  expect(onDelta).toHaveBeenCalledWith('partial')
  expect(cancel).toHaveBeenCalled()
  expect(stream.locked).toBe(false)
})


it('ignores malformed progress fields and cancels after a valid terminal answer', async () => {
  const cancel = vi.fn()
  const onPhase = vi.fn()
  const onDelta = vi.fn()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('event: phase\ndata: {"source_kind":"unknown"}\n\n'
        + 'event: delta\ndata: {"text":42}\n\n'
        + 'event: answer\ndata: {"answer":"Sin fuente","status":"no_source","source_kind":"documents","mode":"extractive","retrieval":null,"as_of":"2026-11-26","citations":[],"scope_cohorts":[]}\n\n'))
    },
    cancel,
  })
  await expect(readAssistantStream(stream, { onPhase, onDelta })).resolves.toMatchObject({ status: 'no_source' })
  expect(onPhase).not.toHaveBeenCalled()
  expect(onDelta).not.toHaveBeenCalled()
  expect(cancel).toHaveBeenCalledOnce()
  expect(stream.locked).toBe(false)
})
