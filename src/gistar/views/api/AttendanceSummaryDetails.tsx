import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { ENGLISH_ATTENDANCE_RULE } from './attendanceCopy'

export function AttendanceSummaryDetails({ rule, dateFrom, dateTo }: {
  rule: string
  dateFrom?: string | null
  dateTo?: string | null
}) {
  const language = useLanguage()
  const t = useTranslation()
  const date = new Intl.DateTimeFormat(t('es-ES', 'en-GB'), { dateStyle: 'medium', timeZone: 'UTC' })
  const from = dateFrom ? date.format(new Date(dateFrom)) : null
  const to = dateTo ? date.format(new Date(dateTo)) : null
  const period = [
    from && t(`Desde ${from}`, `From ${from}`),
    to && t(`Hasta ${to}`, `Through ${to}`),
  ].filter(Boolean).join(' · ')

  return (
    <div lang={language} className="space-y-1 text-sm text-muted">
      <p><strong>{t('Periodo consultado', 'Reporting period')}</strong> · {period || t('Todas las fechas con sesiones celebradas', 'All dates with completed sessions')}</p>
      <p>{t(rule, ENGLISH_ATTENDANCE_RULE)}</p>
    </div>
  )
}
