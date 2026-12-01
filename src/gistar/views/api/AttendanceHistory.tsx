import { useEffect, useState } from "react"
import { api, errorMessage, type Schemas } from "../../../shared/api/client"
import { Button, Notice, Table } from "../../ui"

type Revision = Schemas["RevisionOut"]
type History = { items: Revision[] } | { error: string }

const statuses: Record<Revision["status"], string> = {
  presente: "Presente",
  retraso: "Retraso",
  ausente: "Ausente",
}
const modalities = { presencial: "Presencial", online: "Online" }
const justifications = { justificada: "Justificada", no_justificada: "No justificada" }

function RevisionList({ recordId, timezone }: { recordId: string; timezone: string }) {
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
        : { error: errorMessage(error, "No se pudo consultar el historial de asistencia.") })
    }).catch(() => {
      if (!controller.signal.aborted) setHistory({ error: "No se pudo conectar con el servidor." })
    })
    return () => controller.abort()
  }, [recordId, attempt])

  if (!history) return <p role="status">Cargando historial…</p>
  if ("error" in history) return (
    <div className="space-y-2">
      <Notice tone="warning" live="polite">{history.error}</Notice>
      <Button variant="ghost" onClick={() => { setHistory(undefined); setAttempt(value => value + 1) }}>
        Reintentar historial
      </Button>
    </div>
  )
  if (!history.items.length) return <p>No hay versiones registradas.</p>

  const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short", timeZone: timezone })
  return (
    <Table head={["Versión", "Fecha", "Estado", "Modalidad", "Justificación", "Registrado por", "Motivo"]}>
      {history.items.map(item => (
        <tr key={item.version}>
          <td>{item.version}</td>
          <td><time dateTime={item.changed_at}>{date.format(new Date(item.changed_at))}</time></td>
          <td>{statuses[item.status]}</td>
          <td>{item.modality ? modalities[item.modality] : "—"}</td>
          <td>{item.justification ? justifications[item.justification] : "—"}</td>
          <td>{item.changed_by ?? "Sin dato"}</td>
          <td className="break-words">{item.reason ?? "—"}</td>
        </tr>
      ))}
    </Table>
  )
}

export function AttendanceHistory({ recordId, timezone }: { recordId: string; timezone: string }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="rounded-xl border border-line p-3" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Historial de asistencia</summary>
      {open && <div className="mt-3"><RevisionList recordId={recordId} timezone={timezone} /></div>}
    </details>
  )
}
