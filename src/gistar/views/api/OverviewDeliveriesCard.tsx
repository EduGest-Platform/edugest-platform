import { useTranslation } from '../../components/AppearanceControls'
import type { Schemas } from '../../../shared/api/client'
import { Card, Empty, Notice, Table } from '../../ui'

export function OverviewDeliveriesCard({
  submissions,
  timezone,
}: {
  submissions: Schemas['OverviewSubmissions']
  timezone: string
}) {
  const t = useTranslation()
  const formatDeadline = new Intl.DateTimeFormat(t('es-ES', 'en-GB'), { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone })
  return (
    <Card title={t("Entregas", "Submissions")}>
      {submissions.suppressed || submissions.has_data === null ? (
        <Notice>{t("No se muestran cifras de entregas por el tamaño del grupo.", "Submission figures are hidden because the group is too small.")}</Notice>
      ) : submissions.has_data === false || submissions.assignments.length === 0 ? (
        <Empty>{t("No hay datos de entregas para las actividades publicadas de esta cohorte.", "There are no submission figures for this cohort’s published activities.")}</Empty>
      ) : (
        <>
          <Table head={[t("Actividad publicada", "Published activity"), t("Plazo", "Deadline"), t("A tiempo", "On time"), t("Tarde", "Late"), t("Pendientes", "Pending"), t("Vencidas", "Overdue"), t("Revisadas", "Reviewed")]}>
            {submissions.assignments.map(assignment => (
              <tr key={assignment.assignment_id}>
                <td className="font-medium">{assignment.title}</td>
                <td className="whitespace-nowrap">{formatDeadline.format(new Date(assignment.due_at))}</td>
                {assignment.counts ? (
                  <>
                    <td>{assignment.counts.on_time}</td>
                    <td>{assignment.counts.late}</td>
                    <td>{assignment.counts.pending}</td>
                    <td>{assignment.counts.overdue}</td>
                    <td>{assignment.counts.reviewed}</td>
                  </>
                ) : <td colSpan={5}>{t("Sin cifras disponibles", "No figures available")}</td>}
              </tr>
            ))}
          </Table>
          <p className="mt-4 text-sm text-muted">{t(`${submissions.rule} Las revisadas ya se incluyen en las entregadas.`, 'Counts are based on published activities at the time of this report. Reviewed submissions are already included in the submitted totals.')}</p>
        </>
      )}
    </Card>
  )
}
