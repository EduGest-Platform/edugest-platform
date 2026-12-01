import { useEffect, useState } from 'react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'

type Call = Schemas['CallOut']

export function useCalls(estado?: 'abierta') {
  const [calls, setCalls] = useState<Call[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function loadCalls() {
      try {
        const { data, error: apiError, response } = await api.GET('/api/v1/calls', {
          signal: controller.signal,
          params: { query: estado ? { estado } : {} },
        })
        if (controller.signal.aborted) return
        setCalls(data ?? [])
        if (!data) setError(problemText(describeApiError(response.status, apiError)))
      } catch {
        if (!controller.signal.aborted) setError('No se pudo conectar con el servidor.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadCalls()
    return () => controller.abort()
  }, [estado, attempt])

  const retry = () => {
    setError(null)
    setLoading(true)
    setAttempt((previous) => previous + 1)
  }

  return { calls, loading, error, retry }
}
