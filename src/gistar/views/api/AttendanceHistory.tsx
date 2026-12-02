import { useTranslation } from '../../components/AppearanceControls'
import { useEffect, useState } from "react"
import { api, errorMessage, type Schemas } from "../../../shared/api/client"
import { Button, Notice, Table } from "../../ui"

type Revision = Schemas["RevisionOut"]
type History = { items: Revision[] } | { error: string }

function RevisionList({ recordId, timezone }: { recordId: string; timezone: string }) {
  const t = useTranslation()
  const [history, setHistory] = useState<History>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void api.GET("/api/v1/attendance-records/{record_id}/revisions", {
      params: { path: { record_id: recordId } },
      signal: controller.signal,
    }).then(({ data, error }) => {
      if (controller.signal.aborted) return
      setHistory(data?.record_id === recordId
        ? { items: data.items }
        : { error: errorMessage(error, t("No se pudo consultar el historial de asistencia.", "Could not load attendance history.")) })
    }).catch(() => {
      if (!controller.signal.aborted) setHistory({ error: t("No se pudo conectar con el servidor.", "Could not connect to the server.") })
    })
    return () => controller.abort()
  }, [recordId, attempt, t])

  if (!history) return <p role="status">{t("Cargando historial…", "Loading history…")}</p>
  if ("error" in history) return (
    <div className="space-y-2">
      <Notice tone="warning" live="polite">{history.error}</Notice>
      <Button variant="ghost" onClick={() => { setHistory(undefined); setAttempt(value => value + 1) }}>
        {t('Reintentar historial', 'Retry history')}
      </Button>
    </div>
  )
  if (!history.items.length) return <p>{t("No hay versiones registradas.", "No revisions have been recorded.")}</p>

  const statuses: Record<Revision["status"], string> = {
    presente: t("Presente", "Present"),
    retraso: t("Retraso", "Late"),
    ausente: t("Ausente", "Absent"),
  }
  const modalities = { presencial: t("Presencial", "In person"), online: "Online" }
  const justifications = { justificada: t("Justificada", "Excused"), no_justificada: t("No justificada", "Unexcused") }
  const date = new Intl.DateTimeFormat(t("es-ES", "en-GB"), { dateStyle: "short", timeStyle: "short", timeZone: timezone })
  return (
    <Table head={[t("Versión", "Version"), t("Fecha", "Date"), t("Estado", "Status"), t("Modalidad", "Mode"), t("Justificación", "Excuse status"), t("Registrado por", "Recorded by"), t("Motivo", "Reason")]}>
      {history.items.map(item => (
        <tr key={item.version}>
          <td>{item.version}</td>
          <td><time dateTime={item.changed_at}>{date.format(new Date(item.changed_at))}</time></td>
          <td>{statuses[item.status]}</td>
          <td>{item.modality ? modalities[item.modality] : "—"}</td>
          <td>{item.justification ? justifications[item.justification] : "—"}</td>
          <td>{item.changed_by ?? t("Sin dato", "No data")}</td>
          <td className="break-words">{item.reason ?? "—"}</td>
        </tr>
      ))}
    </Table>
  )
}

export function AttendanceHistory({ recordId, timezone }: { recordId: string; timezone: string }) {
  const t = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <details className="rounded-xl border border-line p-3" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">{t("Historial de asistencia", "Attendance history")}</summary>
      {open && <div className="mt-3"><RevisionList recordId={recordId} timezone={timezone} /></div>}
    </details>
  )
}
