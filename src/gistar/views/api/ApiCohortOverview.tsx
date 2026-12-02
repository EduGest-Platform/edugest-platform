import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { LoadingSkeleton } from '../../components/LoadingSkeleton'
import { useEffect, useState, type FormEvent } from 'react'
import { api, errorMessage, type Schemas } from '../../../shared/api/client'
import { Button, Card, Empty, Field, Notice, PageTitle, inputCls } from '../../ui'
import { useGistar } from '../../store'
import { useAcademicCohorts } from './ApiCohorts'
import { OverviewAttendanceCard } from './OverviewAttendanceCard'
import { OverviewCompetenciesCard } from './OverviewCompetenciesCard'
import { OverviewDeliveriesCard } from './OverviewDeliveriesCard'
import { OverviewSupportCard } from './OverviewSupportCard'

type Overview = Schemas['CohortProgressOverview']
type OverviewState = { data: Overview } | { error: string } | null
type AttendancePeriod = { attendance_from?: string; attendance_to?: string }

function OverviewForCohort({ cohortId }: { cohortId: string }) {
  const t = useTranslation()
  const [state, setState] = useState<OverviewState>(null)
  const [period, setPeriod] = useState<AttendancePeriod>({})
  const [invalidPeriod, setInvalidPeriod] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    void api.GET('/api/v1/cohorts/{cohort_id}/progress-overview', {
      params: { path: { cohort_id: cohortId }, query: period },
      signal: controller.signal,
    }).then(({ data, error }) => {
      if (controller.signal.aborted) return
      if (data?.cohort_id === cohortId) setState({ data })
      else setState({ error: errorMessage(error, t("No se pudo cargar el progreso de esta cohorte.", "Could not load this cohort’s progress.")) })
    }).catch(() => {
      if (!controller.signal.aborted) setState({ error: t("No se pudo conectar con la API.", "Could not connect to the API.") })
    })
    return () => controller.abort()
  }, [cohortId, period, t])

  function loadPeriod(next: AttendancePeriod) {
    setState(null)
    setPeriod(next)
  }

  function applyPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const from = String(fields.get('attendance_from') ?? '')
    const to = String(fields.get('attendance_to') ?? '')
    if (from && to && from > to) {
      setInvalidPeriod(true)
      return
    }
    setInvalidPeriod(false)
    loadPeriod({ attendance_from: from || undefined, attendance_to: to || undefined })
  }

  const data = state && 'data' in state ? state.data : null
  const updated = data ? new Intl.DateTimeFormat(
    t('es-ES', 'en-GB'), { dateStyle: 'medium', timeStyle: 'short', timeZone: data.timezone },
  ).format(new Date(data.generated_at)) : null

  return (
    <>
      <Card title={t("Resumen académico", "Academic overview")}>
        <form className="flex flex-wrap items-end gap-3" onSubmit={applyPeriod} onChange={() => setInvalidPeriod(false)}>
          <Field label={t("Asistencia desde", "Attendance from")} htmlFor="overview-attendance-from">
            <input id="overview-attendance-from" name="attendance_from" className={inputCls} type="date"
              aria-invalid={invalidPeriod || undefined} aria-describedby={invalidPeriod ? 'overview-period-error' : undefined} />
          </Field>
          <Field label={t("Asistencia hasta", "Attendance to")} htmlFor="overview-attendance-to">
            <input id="overview-attendance-to" name="attendance_to" className={inputCls} type="date"
              aria-invalid={invalidPeriod || undefined} aria-describedby={invalidPeriod ? 'overview-period-error' : undefined} />
          </Field>
          <Button type="submit">{t("Aplicar periodo", "Apply date range")}</Button>
        </form>
        {invalidPeriod && <p id="overview-period-error" role="alert" className="mt-3 text-sm text-amber-800">
          {t('La fecha de inicio debe ser anterior o igual a la fecha final.', 'The start date must be on or before the end date.')}
        </p>}
        {!state && <LoadingSkeleton label={t("Cargando resumen académico…", "Loading academic overview…")} />}
        {state && 'error' in state && (
          <div className="mt-4 space-y-3">
            <Notice tone="warning" live="polite">{state.error}</Notice>
            <Button variant="ghost" onClick={() => loadPeriod({ ...period })}>{t("Reintentar", "Retry")}</Button>
          </div>
        )}
        {updated && <p className="mt-4 text-sm text-muted">{t(`Consulta generada el ${updated} (${data?.timezone}).`, `Report generated on ${updated} (${data?.timezone}).`)}</p>}
      </Card>
      {data && <OverviewAttendanceCard attendance={data.attendance} />}
      {data && <OverviewDeliveriesCard submissions={data.submissions} timezone={data.timezone} />}
      {data && <OverviewCompetenciesCard competencies={data.competencies} />}
    </>
  )
}

export function ApiCohortOverview() {
  const t = useTranslation()
  const language = useLanguage()
  const { cohorts, loading, error, retry } = useAcademicCohorts()
  const { role, navigate, teacherCohort, setTeacherCohort } = useGistar()
  const [selected, setSelected] = useState('')
  const cohort = cohorts.find(item => item.id === (role === 'docente' ? teacherCohort : selected)) ?? cohorts[0]
  return (
    <div lang={language} className="space-y-5">
      <PageTitle title={t("Analítica del grupo", "Group analytics")} sub={t("Consulta el progreso agregado de tus cohortes.", "View aggregate progress for your cohorts.")} />
      <Card title={t("Cohorte", "Cohort")}>
        {loading && <LoadingSkeleton label={t("Cargando cohortes…", "Loading cohorts…")} rows={1} />}
        {error && (
          <div className="space-y-3">
            <Notice tone="warning" live="polite">{error}</Notice>
            <Button variant="ghost" onClick={retry}>{t("Reintentar", "Retry")}</Button>
          </div>
        )}
        {!loading && !error && !cohort && <Empty>{t("No hay cohortes con acceso académico en tu cuenta.", "Your account has no cohorts with academic access.")}</Empty>}
        {cohort && !loading && !error && (
          <div className="grid justify-items-start gap-3">
            <Field label={t("Seleccionar cohorte", "Select a cohort")} htmlFor="overview-cohort">
              <select id="overview-cohort" className={`${inputCls} max-w-md`} value={cohort.id}
                onChange={event => (role === 'docente' ? setTeacherCohort : setSelected)(event.target.value)}>
                {cohorts.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
              </select>
            </Field>
          </div>
        )}
      </Card>
      {cohort && !loading && !error && <OverviewForCohort key={cohort.id} cohortId={cohort.id} />}
      {cohort && !loading && !error && role === 'docente' && (
        <OverviewSupportCard key={`support:${cohort.id}`} cohortId={cohort.id} onReview={() => {
          setTeacherCohort(cohort.id)
          navigate('alertas')
        }} />
      )}
    </div>
  )
}
