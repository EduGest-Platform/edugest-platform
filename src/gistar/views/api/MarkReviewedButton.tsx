import { useRef, useState } from 'react'
import { api } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { Button } from '../../ui'

/**
 * KAN-284 #2: the teacher marks the version they read as reviewed. If the coder sent a newer version meanwhile, or it
 * was already reviewed, the server answers 409 and the message says so; nothing is overwritten.
 */
export function MarkReviewedButton({ submissionId, revision, reviewed }: { submissionId: string; revision: number; reviewed: boolean }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>(reviewed ? 'done' : 'idle')
  const [message, setMessage] = useState('')
  const sending = useRef(false)

  async function mark() {
    if (sending.current) return
    sending.current = true
    setState('busy')
    setMessage('')
    try {
      const { data, error, response } = await api.POST('/api/v1/submissions/{submission_id}/review', {
        params: { path: { submission_id: submissionId } }, body: { expected_revision: revision },
      })
      if (data) setState('done')
      else {
        setState('idle')
        setMessage(problemText(describeApiError(response.status, error)))
      }
    } catch {
      setState('idle')
      setMessage('No se pudo conectar con el servidor. Inténtalo de nuevo.')
    } finally {
      sending.current = false
    }
  }

  if (state === 'done') return <p role="status" className="text-sm font-semibold text-teal-700">Revisada</p>
  return (
    <div className="grid justify-items-end gap-1">
      <Button variant="ghost" disabled={state === 'busy'} onClick={mark}>{state === 'busy' ? 'Guardando…' : 'Marcar como revisada'}</Button>
      {message && <p role="alert" className="max-w-xs text-right text-sm text-warning-text">{message}</p>}
    </div>
  )
}
