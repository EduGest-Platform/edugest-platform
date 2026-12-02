import { ENGLISH_ATTENDANCE_RULE } from './attendanceCopy'
import { useTranslation } from '../../components/AppearanceControls'
import type { Schemas } from '../../../shared/api/client'
import { Card, Empty, Metric, Notice } from '../../ui'

export function OverviewAttendanceCard({ attendance }: { attendance: Schemas['OverviewAttendance'] }) {
  const t = useTranslation()
  const locale = t('es-ES', 'en-GB')
  const days = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const rate = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const formatDays = (value: number | null | undefined) => value == null ? t('Sin dato', 'No data') : days.format(value)
  const { totals, date_from: from, date_to: to } = attendance
  const period = [
    from && t(`Desde ${date.format(new Date(from))}`, `From ${date.format(new Date(from))}`),
    to && t(`Hasta ${date.format(new Date(to))}`, `To ${date.format(new Date(to))}`),
  ].filter(Boolean).join(' · ')
  return (
    <Card title={t("Asistencia", "Attendance")}>
      <p className="mb-3 text-sm text-muted">{period || t("Todas las fechas", "All dates")}</p>
      {totals.suppressed || attendance.has_data === null ? (
        <Notice>{t("No se muestran cifras de asistencia por el tamaño del grupo.", "Attendance figures are hidden because the group is too small.")}</Notice>
      ) : attendance.has_data === false ? (
        <Empty>{t("No hay registros de asistencia en este periodo.", "There are no attendance records in this period.")}</Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Metric label={t("Días asistidos", "Days attended")} value={formatDays(totals.attended_days)} />
            <Metric label={t("Días con ausencia justificada", "Days absent with an excuse")} value={formatDays(totals.justified_absence_days)} />
            <Metric label={t("Días con ausencia sin justificar", "Days absent without an excuse")} value={formatDays(totals.unjustified_absence_days)} />
            <Metric label={t("Días sin registrar", "Unrecorded days")} value={formatDays(totals.unrecorded_days)} />
            <Metric label={t("Tasa sobre días registrados", "Attendance rate for recorded days")} value={totals.attendance_rate == null ? t('Sin dato', 'No data') : rate.format(totals.attendance_rate)} />
          </div>
          <p className="mt-4 text-sm text-muted">{t(attendance.rule, ENGLISH_ATTENDANCE_RULE)}</p>
        </>
      )}
    </Card>
  )
}
