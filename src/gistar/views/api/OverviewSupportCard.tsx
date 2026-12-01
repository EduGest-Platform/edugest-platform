import { useEffect, useState } from 'react'
import { api, errorMessage, type Schemas } from '../../../shared/api/client'
import { useTranslation } from '../../components/AppearanceControls'
import { LoadingSkeleton } from '../../components/LoadingSkeleton'
import { Button, Card, Notice } from '../../ui'

type OpenState = Extract<Schemas['RiskAlertOut']['review_state'], 'pending' | 'in_review'>
type Summary = { pending: number; inReview: number } | { error: string }

export function OverviewSupportCard({ cohortId, onReview }: { cohortId: string; onReview: () => void }) {
  const t = useTranslation()
  const [summary, setSummary] = useState<Summary>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const fetchTotal = (state: OpenState) =>
      api.GET('/api/v1/cohorts/{cohort_id}/risk-alerts', {
        params: { path: { cohort_id: cohortId }, query: { state, limit: 1 } },
        signal: controller.signal,
      })

    void Promise.all([fetchTotal('pending'), fetchTotal('in_review')]).then(([pending, inReview]) => {
      if (controller.signal.aborted) return
      if (pending.data && inReview.data) {
        setSummary({ pending: pending.data.total, inReview: inReview.data.total })
      } else {
        setSummary({ error: errorMessage(pending.error ?? inReview.error, '') })
      }
    }).catch(() => {
      if (!controller.signal.aborted) setSummary({ error: '' })
    })
    return () => controller.abort()
  }, [cohortId, attempt])

  return (
    <Card title={t('Alertas de apoyo', 'Support alerts')}>
      <div className="grid gap-3">
        <p className="text-sm text-muted">
          {t('Evidencia sintética para revisión docente. Las alertas no cambian la matrícula.',
            'Synthetic evidence for teacher review. Alerts do not change enrollment.')}
        </p>
        {!summary && <LoadingSkeleton label={t('Cargando resumen de alertas…', 'Loading alert summary…')} rows={1} />}
        {summary && ('error' in summary ? (
          <div>
            <Notice tone="warning" live="polite">
              {summary.error || t('No se pudo cargar el resumen de alertas.', 'Could not load the alert summary.')}
            </Notice>
            <Button variant="ghost" onClick={() => {
              setSummary(undefined)
              setAttempt(value => value + 1)
            }}>{t('Reintentar resumen de alertas', 'Retry alert summary')}</Button>
          </div>
        ) : summary.pending + summary.inReview === 0 ? (
          <p className="text-sm">{t('Esta cohorte no tiene alertas pendientes ni en revisión.',
            'This cohort has no pending alerts or alerts under review.')}</p>
        ) : (
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-line p-3">
              <dt className="text-sm text-muted">{t('Pendientes', 'Pending')}</dt>
              <dd className="text-lg font-semibold tabular-nums text-ink">{summary.pending}</dd>
            </div>
            <div className="rounded-xl border border-line p-3">
              <dt className="text-sm text-muted">{t('En revisión', 'Under review')}</dt>
              <dd className="text-lg font-semibold tabular-nums text-ink">{summary.inReview}</dd>
            </div>
          </dl>
        ))}
        <Button className="justify-self-start" variant="ghost" onClick={onReview}>
          {t('Revisar alertas de esta cohorte', 'Review alerts for this cohort')}
        </Button>
      </div>
    </Card>
  )
}
