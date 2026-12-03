import { useEffect, useRef, useState, type FormEvent } from "react"
import { api, errorMessage, type Schemas } from "../../../shared/api/client"
import { useApiSession } from "../../../shared/api/session"
import { Button, Field, Notice, inputCls } from "../../ui"
import { SelectionScoringPanel, type ScoringState } from "./SelectionScoringPanel"
import { VotingStatus } from "./VotingStatus"
import { vacancyLine } from "../../withdrawal"

type History = Schemas["SelectionDecisionList"]
type Vote = Schemas["SelectionApprovalOut"]

export function SelectionEvidence({ history }: { history: History }) {
  const votes = (items: Vote[]) => (
    <ul>
      {items.map((v, i) => (
        <li key={i}>
          {v.actor ?? "Autor no disponible"} · {v.decision} · {v.reason} ·{" "}
          {v.occurred_at}
        </li>
      ))}
    </ul>
  )
  return (
    <div className="grid gap-3 text-sm">
      <p>
        Quórum actual: {history.quorum} personas. No reconstruye la política
        histórica.
      </p>
      <h4 className="font-semibold">Votos pendientes</h4>
      {history.pending_votes.length ? (
        votes(history.pending_votes)
      ) : (
        <p>No hay votos pendientes.</p>
      )}
      <h4 className="font-semibold">Decisiones aplicadas</h4>
      {history.items.length ? (
        history.items.map((d) => (
          <section key={d.id} className="rounded-lg border border-line p-3">
            <p>
              {d.decision} · {d.reason} · {d.occurred_at}
            </p>
            {d.votes?.length ? (
              votes(d.votes)
            ) : (
              <p>Sin evidencia de votos vinculada.</p>
            )}
          </section>
        ))
      ) : (
        <p>No hay decisiones aplicadas.</p>
      )}
    </div>
  )
}

export function ServerSelection({
  applicationId,
  callId,
  onChanged,
  onDirty,
  refreshVersion = 0,
}: {
  applicationId: string
  callId: string
  onChanged: () => void
  onDirty: (dirty: boolean) => void
  refreshVersion?: number
}) {
  const { me } = useApiSession()
  const allowed = !!me?.roles.some((r) =>
    ["admin", "seleccion", "coordinacion"].includes(r.role),
  )
  const [history, setHistory] = useState<History | null>(null)
  const [overview, setOverview] = useState<Schemas["SelectionOverview"] | null>(
    null,
  )
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [attempt, setAttempt] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  // Empty on purpose: a decision about a person is never preselected.
  const [decision, setDecision] = useState<
    Schemas["SelectionDecisionWrite"]["decision"] | ""
  >("")
  const [reason, setReason] = useState("")
  const [cohort, setCohort] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [scoring, setScoring] = useState<ScoringState>({ required: false, complete: true })
  // The vote waits for the evaluator's scores when the call has criteria (KAN-48); the server checks it again.
  const scoresMissing = scoring.required && !scoring.complete
  const lock = useRef(false)
  const lifetime = useRef(0)
  useEffect(() => {
    onDirty(!!reason.trim())
  }, [reason, onDirty])
  useEffect(() => {
    const generation = ++lifetime.current
    setHistory(null)
    setOverview(null)
    return () => { if (lifetime.current === generation) lifetime.current++ }
  }, [applicationId, callId, allowed])
  useEffect(() => {
    const controller = new AbortController()
    setError("")
    setRefreshing(allowed)
    if (allowed)
      void (async () => {
        try {
          const [h, o] = await Promise.all([
            api.GET(
              "/api/v1/applications/{application_id}/selection-decisions",
              {
                params: { path: { application_id: applicationId } },
                signal: controller.signal,
              },
            ),
            api.GET("/api/v1/calls/{call_id}/selection-overview", {
              params: { path: { call_id: callId } },
              signal: controller.signal,
            }),
          ])
          if (controller.signal.aborted) return
          if (!h.data || !o.data) {
            setError(errorMessage(h.error ?? o.error))
            return
          }
          setHistory(h.data)
          setOverview(o.data)
        } catch {
          if (!controller.signal.aborted)
            setError("No se pudo cargar la selección. Reintenta.")
        } finally {
          if (!controller.signal.aborted) setRefreshing(false)
        }
      })()
    return () => {
      controller.abort()
    }
  }, [applicationId, callId, allowed, attempt, refreshVersion])
  if (!allowed) return null
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (lock.current || scoresMissing || refreshing || error || !history || !overview || !decision || !confirmed || !reason.trim()) return
    lock.current = true
    setBusy(true)
    setError("")
    setNotice("")
    const generation = lifetime.current
    try {
      const result = await api.POST(
        "/api/v1/applications/{application_id}/selection-decisions",
        {
          params: { path: { application_id: applicationId } },
          body: {
            decision,
            reason: reason.trim(),
            cohort_id: decision === "admitida" ? targetCohort : null,
          },
        },
      )
      if (generation !== lifetime.current) return
      if (!result.data) {
        setError(errorMessage(result.error))
        return
      }
      setNotice(
        result.response.status === 202
          ? "Voto registrado; la decisión sigue pendiente de acuerdo humano."
          : "Decisión registrada.",
      )
      setReason("")
      setConfirmed(false)
      setAttempt((x) => x + 1)
      onChanged()
    } catch {
      if (generation === lifetime.current) {
        setError(
          "No se pudo confirmar el voto. Recarga antes de volver a enviarlo.",
        )
        setAttempt((x) => x + 1)
      }
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  // With a single cohort there is nothing to choose or to type.
  const onlyCohort = overview?.cohorts.length === 1 ? overview.cohorts[0].id : ""
  const targetCohort = cohort || onlyCohort
  const alreadyVoted = !!history?.my_vote_pending
  return (
    <section data-tour="selection-deliberation" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">Deliberación humana</h4>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => setAttempt((x) => x + 1)}
        >
          Actualizar selección
        </Button>
      </div>
      {error && (
        <Notice live="assertive" tone="warning">
          {error}
        </Notice>
      )}
      {notice && <Notice live="polite">{notice}</Notice>}
      {refreshing && <p role="status">Actualizando selección y plazas…</p>}
      {history && overview && (
        <VotingStatus history={history} voters={overview.voters} />
      )}
      {overview && (
        <p className="text-xs text-muted">
          Plazas: {overview.plazas} · Ocupadas: {overview.occupied} · Libres:{" "}
          {overview.free_places}
        </p>
      )}
      {overview && overview.vacancies.length > 0 && (
        <div className="text-sm">
          <h5 className="font-medium">Plazas liberadas</h5>
          <ul>
            {overview.vacancies.map((notice) => (
              <li key={`${notice.application_id}:${notice.occurred_at}`}>{vacancyLine(notice)}</li>
            ))}
          </ul>
          <p className="text-xs text-muted">Un aviso no promociona a nadie: ocupar la plaza es una decisión humana.</p>
        </div>
      )}
      {alreadyVoted && (
        <p className="text-sm font-medium">
          Tu voto ya está registrado. La decisión necesita a otra persona.
        </p>
      )}
      {history && !alreadyVoted && (
        <SelectionScoringPanel key={`${applicationId}:${attempt}`} applicationId={applicationId} onState={setScoring} />
      )}
      {history && !alreadyVoted && (
        <form onSubmit={submit} data-tour="selection-vote" className="grid gap-3 rounded-xl bg-mist/60 p-3">
          <p className="font-semibold">Tu voto</p>
          <Field label="Propuesta humana" htmlFor="selection-decision">
            <select
              id="selection-decision"
              className={inputCls}
              value={decision}
              disabled={busy}
              onChange={(e) => {
                setDecision(e.target.value as typeof decision)
                setConfirmed(false)
              }}
            >
              <option value="" disabled>
                Elige una propuesta
              </option>
              <option value="admitida">Admitida</option>
              <option value="lista_espera">Lista de espera</option>
              <option value="no_admitida">No admitida</option>
            </select>
          </Field>
          {decision === "admitida" && (
            <Field label="Cohorte de destino" htmlFor="selection-cohort">
              <select
                id="selection-cohort"
                className={inputCls}
                value={targetCohort}
                required
                disabled={busy}
                onChange={(e) => {
                  setCohort(e.target.value)
                  setConfirmed(false)
                }}
              >
                {!onlyCohort && <option value="">Elige la cohorte</option>}
                {(overview?.cohorts ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} ({c.id})
                  </option>
                ))}
              </select>
              {overview && overview.cohorts.length === 0 && (
                <p className="text-xs">
                  Esta convocatoria no tiene cohorte. Administración tiene que crearla.
                </p>
              )}
            </Field>
          )}
          <Field
            label="Motivo operativo, sin datos personales sensibles"
            htmlFor="selection-reason"
          >
            <textarea
              id="selection-reason"
              className={inputCls}
              value={reason}
              maxLength={500}
              required
              disabled={busy}
              onChange={(e) => {
                setReason(e.target.value)
                setConfirmed(false)
              }}
            />
          </Field>
          <label className="text-sm">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{" "}
            Confirmo que he revisado esta propuesta y quiero registrar mi voto.
          </label>
          {scoresMissing && (
            <p className="text-sm font-medium">Puntúa todos los criterios de evaluación para poder votar.</p>
          )}
          <Button
            type="submit"
            disabled={
              scoresMissing ||
              busy ||
              refreshing || !!error ||
              !decision ||
              !confirmed ||
              !reason.trim() ||
              (decision === "admitida" && !targetCohort)
            }
          >
            Registrar mi voto
          </Button>
          <p className="text-xs">
            Un voto pendiente no equivale a admisión. El servidor comprueba
            permisos, etapa, cupo y que sean personas distintas.
          </p>
        </form>
      )}
      {history && (
        <details className="rounded-xl border border-line p-3">
          <summary className="cursor-pointer font-medium">
            Historial y otras candidaturas en selección
          </summary>
          <div className="mt-2 grid gap-3">
            <SelectionEvidence history={history} />
            {overview && (
              <ul className="text-sm">
                {overview.candidates.map((c) => (
                  <li key={c.application_id}>
                    {c.codigo} · {c.stage_label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
      )}
    </section>
  )
}
