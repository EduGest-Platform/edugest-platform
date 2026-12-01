import { useEffect, useState } from 'react'
import { api, errorMessage, type Schemas } from '../../../shared/api/client'
import { Button, Card, Notice } from '../../ui'

type PendingAlerts = { data: Schemas['RiskAlertList'] } | { error: string }

export function OverviewRiskCard({ cohortId, onReview }: { cohortId: string; onReview: () => void }) {
  const [result, setResult] = useState<PendingAlerts>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void api.GET('/api/v1/cohorts/{cohort_id}/risk-alerts', {
      params: { path: { cohort_id: cohortId }, query: { state: 'pending', limit: 1 } },
      signal: controller.signal,
    }).then(({ data, error }) => {
      if (controller.signal.aborted) return
      setResult(data ? { data } : { error: errorMessage(error, 'No se pudieron consultar las alertas de apoyo.') })
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ error: 'No se pudo consultar el servidor de alertas.' })
    })
    return () => controller.abort()
  }, [cohortId, attempt])

  const data = result && 'data' in result ? result.data : undefined
  return (
    <Card title="Prevención del abandono" action={
      <Button variant="ghost" onClick={onReview}>Revisar alertas de esta cohorte</Button>
    }>
      <div className="space-y-2">
        <p className="text-sm text-muted">Evidencia sintética para revisión docente. Las intervenciones se registran manualmente.</p>
        {!result && <p role="status">Consultando señales de apoyo…</p>}
        {result && 'error' in result && <>
          <Notice tone="warning" live="polite">{result.error}</Notice>
          <Button variant="ghost" onClick={() => { setResult(undefined); setAttempt(value => value + 1) }}>Reintentar</Button>
        </>}
        {data && (data.total > 0
          ? <p>Alertas pendientes de primera revisión: <strong>{data.total}</strong>
              {data.items[0] && <span className="text-sm text-muted"> · Último corte pendiente: {data.items[0].cutoff}</span>}
            </p>
          : <p>No hay alertas sintéticas pendientes. Consulta el historial para ver alertas en revisión o cerradas.</p>)}
      </div>
    </Card>
  )
}
