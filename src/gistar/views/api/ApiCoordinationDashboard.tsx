import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { ArrowRight, CalendarDays } from 'lucide-react'
import { useGistar } from '../../store'
import { useEffect, useState } from 'react'
import { api, errorMessage, type Schemas } from '../../../shared/api/client'
import { humanize } from '../../config'
import { Button, Card, Empty, Field, Kpi, Notice, PageTitle, inputCls } from '../../ui'
import { PlacesKpis } from './RoleIndicators'
import { ServerManualIntake } from './ServerManualIntake'

type Call = Schemas['CallOut']
type CallSummary = Schemas['CallSummaryOut']

const EN_STAGE: Partial<Record<CallSummary['by_stage'][number]['stage'], string>> = {
  enviada: 'Submitted',
  requisitos_en_revision: 'Requirements under review',
  convocada: 'Invited',
  evaluacion_en_curso: 'Assessment in progress',
  pendiente_decision_humana: 'Awaiting human decision',
  admitida: 'Admitted',
  lista_espera: 'Waitlisted',
  no_admitida: 'Not admitted',
  retirada: 'Withdrawn',
}
type LoadState<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string }

/** `revision` grows after a manual registration, so the totals are asked for again. */
function CoordinationSummary({ call, revision }: { call: Call; revision: number }) {
  const t = useTranslation()
  const [summary, setSummary] = useState<LoadState<CallSummary> | { status: 'denied' }>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void api.GET('/api/v1/calls/{call_id}/summary', {
      params: { path: { call_id: call.id } },
      signal: controller.signal,
    }).then(({ data, error, response }) => {
      if (controller.signal.aborted) return
      if (response.status === 403) setSummary({ status: 'denied' })
      else if (data?.call_id === call.id) setSummary({ status: 'ready', data })
      else setSummary({ status: 'error', message: errorMessage(error, 'No se pudo consultar el resumen.') })
    }).catch(() => {
      if (!controller.signal.aborted) setSummary({ status: 'error', message: 'No se pudo conectar con el servidor.' })
    })
    return () => controller.abort()
  }, [call.id, attempt, revision])

  return (
    <Card title={call.nombre} action={
      <Button variant="ghost" onClick={() => {
        setSummary({ status: 'loading' })
        setAttempt(value => value + 1)
      }}>{t('Actualizar indicadores', 'Refresh metrics')}</Button>
    }>
      {summary.status === 'loading' && <p role="status">{t('Cargando indicadores…', 'Loading metrics…')}</p>}
      {summary.status === 'denied' && (
        <Notice tone="warning" live="assertive">{t('Tu cuenta no tiene permiso para consultar los indicadores de esta convocatoria.', 'Your account does not have permission to view metrics for this intake.')}</Notice>
      )}
      {summary.status === 'error' && <Notice tone="warning" live="assertive"><span lang="es">{summary.message}</span></Notice>}
      {summary.status === 'ready' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Kpi label={t('Plazas ofertadas', 'Places offered')} value={call.plazas} />
            <Kpi label={t('Candidaturas totales', 'Total applications')} value={summary.data.total ?? t('Ocultas', 'Hidden')} />
            {!summary.data.suppressed && summary.data.by_stage.some(({ stage, count }) => stage === 'admitida' && count != null) && (
              <PlacesKpis callId={call.id} />
            )}
          </div>
          {summary.data.suppressed ? (
            <Notice live="polite">{t(`El total y el desglose se ocultan si hay menos de ${summary.data.min_group_size} candidaturas.`, `Totals and breakdowns are hidden when there are fewer than ${summary.data.min_group_size} applications.`)}</Notice>
          ) : (
            <>
              <h3 className="font-semibold text-ink">{t('Candidaturas por etapa', 'Applications by stage')}</h3>
              <p className="text-sm text-muted">{t(`Cada etapa forma parte del total de la convocatoria. Las cifras positivas inferiores a ${summary.data.min_cell_size} se ocultan.`, `Each stage contributes to the intake total. Positive counts below ${summary.data.min_cell_size} are hidden.`)}</p>
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {summary.data.by_stage.map(({ stage, count }) => (
                  <div key={stage} className="flex items-baseline justify-between gap-3 border-b border-line py-2">
                    <dt className="text-sm">{t(humanize(stage), EN_STAGE[stage] ?? humanize(stage))}</dt>
                    <dd className="text-sm font-semibold tabular-nums">{count ?? t('Oculta', 'Hidden')}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
      )}
    </Card>
  )
}

export function ApiCoordinationDashboard() {
  const language = useLanguage()
  const t = useTranslation()
  const { navigate } = useGistar()
  const [calls, setCalls] = useState<LoadState<Call[]>>({ status: 'loading' })
  const [programId, setProgramId] = useState('')
  const [callId, setCallId] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [registrations, setRegistrations] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void api.GET('/api/v1/calls', { signal: controller.signal }).then(({ data, error }) => {
      if (controller.signal.aborted) return
      if (data) setCalls({ status: 'ready', data })
      else setCalls({ status: 'error', message: errorMessage(error, 'No se pudieron cargar las convocatorias.') })
    }).catch(() => {
      if (!controller.signal.aborted) setCalls({ status: 'error', message: 'No se pudo conectar con el servidor.' })
    })
    return () => controller.abort()
  }, [attempt])

  const available = calls.status === 'ready' ? calls.data : []
  const programs = new Map(available.map(call => [call.program_id, call.program_nombre]))
  const visible = programId ? available.filter(call => call.program_id === programId) : available
  const call = visible.find(item => item.id === callId) ?? visible[0]

  return (
    <div lang={language} className="space-y-5">
      <PageTitle title={t('Seguimiento de convocatorias', 'Admissions dashboard')} />
      <Card title={t('Calendario', 'Calendar')} action={<CalendarDays className="size-5 text-blue" aria-hidden />}>
        <p className="mb-3 text-sm text-muted">{t('Consulta las sesiones de tus cohortes.', 'Browse the sessions for your cohorts.')}</p>
        <Button variant="ghost" onClick={() => navigate('calendario')}>
          {t('Abrir calendario', 'Open calendar')} <ArrowRight className="size-4" aria-hidden />
        </Button>
      </Card>

      <ServerManualIntake onRegistered={() => setRegistrations(value => value + 1)} />
      {calls.status === 'loading' && <p role="status">{t('Cargando convocatorias…', 'Loading intakes…')}</p>}
      {calls.status === 'error' && (
        <div>
          <Notice tone="warning" live="assertive"><span lang="es">{calls.message}</span></Notice>
          <Button variant="ghost" onClick={() => {
            setCalls({ status: 'loading' })
            setAttempt(value => value + 1)
          }}>{t('Reintentar convocatorias', 'Retry loading intakes')}</Button>
        </div>
      )}
      {calls.status === 'ready' && !available.length && <Empty>{t('No hay convocatorias publicadas.', 'There are no published intakes.')}</Empty>}
      {Boolean(available.length) && (
        <Card title={t('Filtros del seguimiento', 'Dashboard filters')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Programa', 'Programme')} htmlFor="coordination-program">
              <select id="coordination-program" className={inputCls} value={programId} onChange={event => {
                setProgramId(event.target.value)
                setCallId('')
              }}>
                <option value="">{t('Todos los programas', 'All programmes')}</option>
                {[...programs].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </Field>
            <Field label={t('Convocatoria', 'Intake')} htmlFor="coordination-call">
              <select id="coordination-call" className={inputCls} value={call?.id ?? ''} onChange={event => setCallId(event.target.value)}>
                {visible.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
              </select>
            </Field>
          </div>
        </Card>
      )}
      {call && <CoordinationSummary key={call.id} call={call} revision={registrations} />}
    </div>
  )
}
