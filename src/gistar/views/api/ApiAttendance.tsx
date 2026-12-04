import { AttendanceSummaryDetails } from './AttendanceSummaryDetails'
import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { useEffect, useRef, useState, type FormEvent } from "react"
import { api, errorMessage, type Schemas } from "../../../shared/api/client"
import {
  Button,
  Card,
  Field,
  Notice,
  PageTitle,
  Table,
  inputCls,
} from "../../ui"
import { useAcademicCohorts, type AcademicCohort } from "./ApiCohorts"
import { ZoomMeeting } from "./ZoomMeeting"
import { AttendanceHistory } from "./AttendanceHistory"
import { attendanceDraft } from './attendanceDraft'
import { useGistar, type AttendanceTarget } from '../../store'

export function AttendanceTotals({
  summary,
}: {
  summary: Schemas["AttendanceSummary"]
}) {
  const t = useTranslation()
  const totals = summary.cohort_totals
  return (
    <div className="grid gap-3 text-sm">
      <AttendanceSummaryDetails rule={summary.rule} dateFrom={summary.date_from} dateTo={summary.date_to} />
      {totals.suppressed ? (
        <Notice>
          {t("Agregado oculto por tamaño mínimo del grupo. No equivale a cero.", "Totals are hidden because the group is too small. This does not mean zero.")}
        </Notice>
      ) : (
        <p>
          {t("Asistidos", "Attended")}: {totals.attended_days ?? t("Sin dato", "No data")} · {t('Ausencia justificada', 'Excused absence')}: {totals.justified_absence_days ?? t("Sin dato", "No data")} · {t("No justificada", "Unexcused")}: {totals.unjustified_absence_days ?? t("Sin dato", "No data")} · {t('Sin registrar', 'Unrecorded')}: {totals.unrecorded_days ?? t("Sin dato", "No data")}
        </p>
      )}
      {!!summary.items.length && (
        <Table
          head={[
            t("Matrícula", "Enrolment"),
            t("Asistidos", "Attended"),
            t("Retraso", "Late"),
            t("Justificada", "Excused"),
            t("No justificada", "Unexcused"),
            t("Sin dato", "No data"),
            t("Tasa registrada", "Recorded attendance rate"),
          ]}
        >
          {summary.items.map((item) => (
            <tr key={item.enrollment_id}>
              <td className="font-mono text-xs">{item.enrollment_id}</td>
              <td>{item.attended_days}</td>
              <td>{item.late_days}</td>
              <td>{item.justified_absence_days}</td>
              <td>{item.unjustified_absence_days}</td>
              <td>{item.unrecorded_days}</td>
              <td>
                {item.attendance_rate === null
                  ? t("Sin registros", "No records")
                  : `${(100 * item.attendance_rate).toFixed(1)} %`}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  )
}

function CohortAttendance({ cohort, target }: { cohort: AcademicCohort; target?: AttendanceTarget }) {
  const t = useTranslation()
  const [summary, setSummary] = useState<Schemas["AttendanceSummary"] | null>(
    null,
  )
  const [sessions, setSessions] = useState<Schemas["SessionOut"][]>([])
  const [roster, setRoster] = useState<Schemas["CompetencyLearner"][]>([])
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const shiftLabels = { completa: t('Completa', 'Full day'), manana: t('Mañana', 'Morning'), tarde: t('Tarde', 'Afternoon') }
  const duration = new Intl.NumberFormat(t('es-ES', 'en-GB'))
  const lock = useRef(false)
  const alive = useRef(true)
  const [sessionId, setSessionId] = useState(target?.sessionId ?? "")
  const [enrollmentId, setEnrollmentId] = useState("")
  const [status, setStatus] =
    useState<Schemas["RecordWrite"]["status"]>("presente")
  const [modality, setModality] = useState<"presencial" | "online">(
    "presencial",
  )
  const [justification, setJustification] =
    useState<"justificada" | "no_justificada">("no_justificada")
  const [reason, setReason] = useState("")
  const [date, setDate] = useState(target?.date ?? "")
  const focusDate = useRef<HTMLInputElement>(null)
  const focusLearner = useRef<HTMLSelectElement>(null)
  const initialFocus = useRef(!!target)
  useEffect(() => {
    if (loading || error || !initialFocus.current) return
    initialFocus.current = false
    const input = target?.sessionId ? focusLearner.current : focusDate.current
    input?.focus()
  }, [loading, error, target])
  useEffect(() => {
    if (!cohort.can_record_attendance) return
    const controller = new AbortController()
    void api.GET("/api/v1/cohorts/{cohort_id}/competency-roster", {
      params: { path: { cohort_id: cohort.id } }, signal: controller.signal,
    }).then(result => {
      if (!controller.signal.aborted && result.data) setRoster(result.data.items)
    }).catch(() => { /* Keep the enrolment ID available if names cannot be loaded. */ })
    return () => controller.abort()
  }, [cohort.id, cohort.can_record_attendance])
  const [shift, setShift] =
    useState<Schemas["SessionWrite"]["shift"]>("completa")
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError("")
    setSummary(null)
    setSessions([])
    void (async () => {
      try {
        const totals = await api.GET(
          "/api/v1/cohorts/{cohort_id}/attendance-summary",
          {
            params: { path: { cohort_id: cohort.id } },
            signal: controller.signal,
          },
        )
        if (controller.signal.aborted) return
        if (!totals.data) {
          setError(errorMessage(totals.error))
          return
        }
        setSummary(totals.data)
        if (cohort.can_record_attendance) {
          const result = await api.GET(
            "/api/v1/cohorts/{cohort_id}/attendance-sessions",
            {
              params: { path: { cohort_id: cohort.id } },
              signal: controller.signal,
            },
          )
          if (controller.signal.aborted) return
          if (result.data) setSessions(result.data.items)
          else {
            setSummary(null)
            setError(errorMessage(result.error))
          }
        }
      } catch {
        if (!controller.signal.aborted)
          setError("No se pudo cargar la asistencia.")
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [cohort.id, cohort.can_record_attendance, attempt])
  const selectedSession = sessions.find((s) => s.id === sessionId)
  const learnerNames = new Map(roster.map(item => [item.enrollment_id, item.display_name]))
  const selectedRecord = selectedSession?.records.find(
    (r) => r.enrollment_id === enrollmentId,
  )
  const correction = !!selectedRecord
  const editorKey = JSON.stringify([sessionId, enrollmentId, selectedRecord?.id, selectedRecord?.version])
  const [draftKey, setDraftKey] = useState('')
  useEffect(() => {
    const next = attendanceDraft(selectedRecord)
    setStatus(next.status)
    setModality(next.modality)
    setJustification(next.justification)
    setReason(next.reason)
    setDraftKey(editorKey)
  }, [selectedRecord, editorKey])
  const save = async (event: FormEvent, create: boolean) => {
    event.preventDefault()
    if (lock.current) return
    if (
      !create &&
      (draftKey !== editorKey || !selectedSession?.held ||
        !summary?.items.some((i) => i.enrollment_id === enrollmentId))
    )
      return
    lock.current = true
    setBusy(true)
    setError("")
    setNotice("")
    try {
      const result = create
        ? await api.POST("/api/v1/cohorts/{cohort_id}/attendance-sessions", {
            params: { path: { cohort_id: cohort.id } },
            body: { session_date: date, shift },
          })
        : await api.PUT(
            "/api/v1/attendance-sessions/{session_id}/records/{enrollment_id}",
            {
              params: {
                path: { session_id: sessionId, enrollment_id: enrollmentId },
              },
              body: {
                status,
                modality: status === "ausente" ? null : modality,
                justification: status === "ausente" ? justification : null,
                reason: reason.trim() || null,
              },
            },
          )
      if (!alive.current) return
      if (!result.data) {
        setError(errorMessage(result.error))
        return
      }
      setReason("")
      setNotice(
        create
          ? t("Sesión creada.", "Session created.")
          : t("Asistencia registrada.", "Attendance recorded."),
      )
      setAttempt((x) => x + 1)
    } catch {
      if (alive.current)
        setError(
          t("No se pudo confirmar la operación. Actualiza antes de repetirla.", "Could not confirm the operation. Refresh before trying again."),
        )
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  return (
    <Card
      tour="attendance-summary"
      title={cohort.nombre}
      action={
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => setAttempt((x) => x + 1)}
        >
          {t("Actualizar asistencia", "Refresh attendance")}
        </Button>
      }
    >
      <p className="text-xs">{t("Zona horaria de la cohorte", "Cohort time zone")}: {cohort.timezone}</p>
      {loading && <Notice live="polite">{t("Cargando asistencia…", "Loading attendance…")}</Notice>}
      {error && (
        <Notice tone="warning" live="assertive">
          {error === "No se pudo cargar la asistencia." ? t(error, "Could not load attendance.") : error}
        </Notice>
      )}
      {notice && <Notice live="polite">{notice}</Notice>}
      {!loading && !error && summary && <AttendanceTotals summary={summary} />}
      {cohort.can_record_attendance && !loading && !error && summary && (
        <div className="mt-6 grid gap-6">
          <form onSubmit={(e) => void save(e, true)} className="grid gap-3">
            <h3 className="font-semibold">{t("Crear sesión", "Create session")}</h3>
            <Field label={t("Fecha local de la cohorte", "Date in the cohort’s time zone")} htmlFor="attendance-date">
              <input
                id="attendance-date"
                ref={focusDate}
                type="date"
                className={inputCls}
                value={date}
                min={cohort.inicio}
                max={cohort.fin}
                required
                disabled={busy}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
            <Field label={t("Jornada", "Session duration")} htmlFor="attendance-shift">
              <select
                id="attendance-shift"
                className={inputCls}
                value={shift}
                disabled={busy}
                onChange={(e) => setShift(e.target.value as typeof shift)}
              >
                <option value="completa">{t("Completa · 1", "Full day · 1")}</option>
                <option value="manana">{t("Mañana · 0,5", "Morning · 0.5")}</option>
                <option value="tarde">{t("Tarde · 0,5", "Afternoon · 0.5")}</option>
              </select>
            </Field>
            <Button type="submit" disabled={busy}>
              {t("Crear sesión", "Create session")}
            </Button>
          </form>
          <form onSubmit={(e) => void save(e, false)} className="grid gap-3">
            <h3 className="font-semibold">{t("Registrar o corregir asistencia", "Record or correct attendance")}</h3>
            <Field label={t("Sesión celebrada", "Completed session")} htmlFor="attendance-session">
              <select
                id="attendance-session"
                className={inputCls}
                value={sessionId}
                required
                disabled={busy}
                onChange={(e) => {
                  setSessionId(e.target.value)
                  setReason("")
                }}
              >
                <option value="">{t("Selecciona una sesión", "Select a session")}</option>
                {sessions
                  .filter((s) => s.held)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.session_date} · {shiftLabels[s.shift]} · {duration.format(s.duration_fraction)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={t("Matrícula", "Enrolment")} htmlFor="attendance-enrollment">
              <select
                id="attendance-enrollment"
                ref={focusLearner}
                className={inputCls}
                value={enrollmentId}
                required
                disabled={busy}
                onChange={(e) => {
                  setEnrollmentId(e.target.value)
                  setReason("")
                }}
              >
                <option value="">{t("Selecciona una matrícula", "Select an enrolment")}</option>
                {summary.items.map((i) => (
                  <option key={i.enrollment_id} value={i.enrollment_id}>
                    {learnerNames.get(i.enrollment_id) ? `${learnerNames.get(i.enrollment_id)} · ${i.enrollment_id.slice(0, 8)}` : i.enrollment_id}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("Estado observado", "Observed status")} htmlFor="attendance-status">
              <select
                id="attendance-status"
                className={inputCls}
                value={status}
                disabled={busy}
                onChange={(e) => setStatus(e.target.value as typeof status)}
              >
                <option value="presente">{t("Presente", "Present")}</option>
                <option value="retraso">{t("Retraso", "Late")}</option>
                <option value="ausente">{t("Ausente", "Absent")}</option>
              </select>
            </Field>
            {status === "ausente" ? (
              <Field label={t("Justificación", "Excuse status")} htmlFor="attendance-justification">
                <select
                  id="attendance-justification"
                  className={inputCls}
                  value={justification}
                  disabled={busy}
                  onChange={(e) =>
                    setJustification(e.target.value as typeof justification)
                  }
                >
                  <option value="justificada">{t("Justificada", "Excused")}</option>
                  <option value="no_justificada">{t("No justificada", "Unexcused")}</option>
                </select>
              </Field>
            ) : (
              <Field label={t("Modalidad", "Mode")} htmlFor="attendance-modality">
                <select
                  id="attendance-modality"
                  className={inputCls}
                  value={modality}
                  disabled={busy}
                  onChange={(e) =>
                    setModality(e.target.value as typeof modality)
                  }
                >
                  <option value="presencial">{t("Presencial", "In person")}</option>
                  <option value="online">Online</option>
                </select>
              </Field>
            )}
            <Field
              label={
                correction
                  ? t("Motivo de corrección obligatorio (sin datos de salud)", "Correction reason required (no health information)")
                  : t("Motivo operativo opcional (sin datos de salud)", "Optional reason (no health information)")
              }
              htmlFor="attendance-reason"
            >
              <input
                id="attendance-reason"
                className={inputCls}
                value={reason}
                required={correction}
                maxLength={300}
                disabled={busy}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <Button
              type="submit"
              disabled={
                busy ||
                draftKey !== editorKey ||
                !selectedSession?.held ||
                !enrollmentId ||
                (correction && !reason.trim())
              }
            >
              {t("Guardar asistencia", "Save attendance")}
            </Button>
          </form>
          {selectedRecord && (
            <AttendanceHistory key={`${selectedRecord.id}:${selectedRecord.version}`}
              recordId={selectedRecord.id} timezone={cohort.timezone} />
          )}
          {cohort.can_manage_zoom && sessions.length > 0 && <ZoomMeeting sessions={sessions} />}
        </div>
      )}
    </Card>
  )
}

export function ApiAttendance() {
  const t = useTranslation()
  const language = useLanguage()
  const { attendanceTarget, navigate } = useGistar()
  const { cohorts, loading, error, retry } = useAcademicCohorts()
  const [selected, setSelected] = useState(attendanceTarget?.cohortId ?? "")
  const cohort = cohorts.find((c) => c.id === selected) ?? cohorts[0]
  return (
    <div lang={language}>
      <PageTitle
        title={t("Asistencia", "Attendance")}
        sub={t("Jornada completa = 1 · media jornada = 0,5. Sin registro no cuenta como ausencia.", "Full day = 1 · half day = 0.5. A missing record is not an absence.")}
      />
      {/* Same layout as the other cohort screens: the cohort choice sits in its own card above the content. */}
      <div className="grid gap-4">
        <Card action={<Button variant="ghost" onClick={() => navigate("calendario")}>{t("Abrir calendario", "Open calendar")}</Button>}>
          {loading && <Notice live="polite">{t("Cargando cohortes…", "Loading cohorts…")}</Notice>}
          {error && (
            <Notice tone="warning" live="assertive">
              {error}
              <Button onClick={retry}>{t("Reintentar", "Retry")}</Button>
            </Notice>
          )}
          {!loading && !error && !cohort && (
            <Notice>{t("No hay cohortes académicas autorizadas.", "You do not have access to any academic cohorts.")}</Notice>
          )}
          {cohort && (
            <Field label={t("Cohorte", "Cohort")} htmlFor="attendance-cohort">
              <select
                id="attendance-cohort"
                className={inputCls}
                value={cohort.id}
                onChange={(e) => setSelected(e.target.value)}
              >
                {cohorts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </Card>
        {cohort && (
          <CohortAttendance key={cohort.id} cohort={cohort} target={attendanceTarget?.cohortId === cohort.id ? attendanceTarget : undefined} />
        )}
      </div>
    </div>
  )
}
