import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { CircleCheck, RefreshCw, Search, Send } from 'lucide-react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { useApiSession } from '../../../shared/api/session'
import { humanize } from '../../config'
import { useGistar } from '../../store'
import { ApplicantSelectionOutcome } from './ApplicantSelectionOutcome'
import { AccessDenied } from '../../components/AccessDenied'
import { Modal } from '../../components/Modal'
import { ServerDiscussions } from './ServerDiscussions'
import { ServerIdentityReview } from './ServerIdentityReview'
import { ServerManualIntake } from './ServerManualIntake'
import { ORIGIN_LABELS } from '../../manualIntake'
import { LearnerAccountPanel } from './LearnerAccountPanel'
import { DossierPhase, DossierProgress } from './DossierPhase'
import { BoardView } from './BoardView'
import { ObservationsPanel } from './ObservationsPanel'
import { dossierPhases, nextStep, type InterviewProgress } from '../../dossierSteps'
import { useDossierLocation } from '../../useDossierLocation'
import { canOfferInvitation } from '../../preselectionInvite'
import { canOfferLearnerAccount } from '../../learnerAccount'
import { ServerRequirementReview } from './ServerRequirementReview'
import { RecruitmentInbox } from './RecruitmentInbox'
import { RecruitmentReminders } from './RecruitmentReminders'
import { ServerSilenceReview } from './ServerSilenceReview'
import { ServerSelection } from './ServerSelection'
import { SelectionAppointments } from './SelectionAppointments'
import { ServerPreselectionInvite } from './ServerPreselectionInvite'
import { inscriptionTarget } from './inscriptionTarget'
import { NextActionFields, NextActionSummary, useCrmOwners } from './ServerNextAction'
import { emptyNextAction, nextActionProblem, nextActionState, teamToday } from '../../nextAction'
import { Button, Card, Empty, Field, Notice, PageTitle, Status, Table, inputCls } from '../../ui'

type Call = Schemas['CallOut']
type Stage = Schemas['ApplicationSummary']['stage']
const STAGES: Stage[] = ['enviada', 'requisitos_en_revision', 'convocada', 'evaluacion_en_curso', 'pendiente_decision_humana', 'admitida', 'lista_espera', 'no_admitida', 'retirada']
const fmt = (iso: string) => new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Madrid' }).format(new Date(iso))

export function ServerBadge() {
  return <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-bold tracking-wide text-teal-800 ring-1 ring-inset ring-teal-600/20">Datos del servidor</span>
}

function useCalls(estado?: 'abierta') {
  const [calls, setCalls] = useState<Call[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function loadCalls() {
      try {
        const { data, error: apiError, response } = await api.GET('/api/v1/calls', {
          signal: controller.signal,
          params: { query: estado ? { estado } : {} },
        })
        if (controller.signal.aborted) return
        setCalls(data ?? [])
        if (!data) setError(problemText(describeApiError(response.status, apiError)))
      } catch {
        if (!controller.signal.aborted) setError('No se pudo conectar con el servidor.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadCalls()
    return () => controller.abort()
  }, [estado, attempt])

  const retry = () => {
    setError(null)
    setLoading(true)
    setAttempt((previous) => previous + 1)
  }

  return { calls, loading, error, retry }
}

/** Public inscription form (also used by a logged-in aspirant). Creates or reuses the Person record. */
export function InscriptionForm({ onViewApplications, initialCallId }: { onViewApplications?: () => void; initialCallId?: string }) {
  const language = useLanguage()
  const t = useTranslation()
  const { me, refresh } = useApiSession()
  const { calls, loading: callsLoading, error: callsError, retry: retryCalls } = useCalls('abierta')
  const empty = () => ({ call_id: initialCallId ?? '', nombre: me?.display_name ?? '', email: me?.email ?? '', motivacion: '', disponibilidad: 'Mañana' as 'Mañana' | 'Tarde' | 'Flexible', acepta: false })
  const [f, setF] = useState(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<Schemas['ApplicationReceipt'] | null>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (receipt || error) feedbackRef.current?.focus()
  }, [receipt, error])

  const target = inscriptionTarget(calls, f.call_id, initialCallId)
  const callId = target.id

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || callsLoading || callsError || !target.available || !f.acepta) return
    setBusy(true)
    setError(null)

    try {
      const { data, error: err, response } = await api.POST('/api/v1/applications', {
        body: { call_id: callId, nombre: f.nombre, email: f.email, motivacion: f.motivacion, disponibilidad: f.disponibilidad, acepta_datos_sinteticos: f.acepta },
      })
      if (err || !data) {
        setError(problemText(describeApiError(response.status, err)))
        return
      }
      setReceipt(data)
      await refresh()
    } catch {
      setError('No se pudo confirmar el envío. Comprueba tu conexión e inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  if (receipt)
    return (
      <div lang={language} className="grid gap-3">
        <div ref={feedbackRef} tabIndex={-1} data-application-feedback>
          <Notice live="polite">
            <CircleCheck className="mr-1 inline size-4 align-[-3px]" aria-hidden />
            {t('Candidatura recibida con el código', 'Application received with code')} <b className="font-mono">{receipt.codigo}</b>. {t('Queda registrada en el historial.', 'The application is recorded in your history.')}
          </Notice>
        </div>
        <div className="flex flex-wrap gap-2">
          {onViewApplications && <Button onClick={onViewApplications}>{t('Ir a Mi candidatura', 'Go to My application')}</Button>}
          <Button
            variant="ghost"
            onClick={() => {
              setReceipt(null)
              setF({ ...empty(), call_id: f.call_id })
            }}
          >
            {t('Enviar otra candidatura', 'Send another application')}
          </Button>
        </div>
      </div>
    )

  return (
    <form lang={language} onSubmit={submit} className="grid gap-4">
      <Field label={t('Convocatoria', 'Intake')} htmlFor="ins-call">
        <select id="ins-call" className={inputCls} value={callId} onChange={(e) => setF({ ...f, call_id: e.target.value })} disabled={callsLoading || !calls.length || !!initialCallId} required>
          {!calls.length && <option value="">{t('Selecciona una convocatoria', 'Select an intake')}</option>}
          {calls.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre} · {c.plazas} {t('plazas', 'places')}
            </option>
          ))}
        </select>
      </Field>
      {callsLoading && <Notice live="polite">{t('Cargando convocatorias…', 'Loading intakes…')}</Notice>}
      {callsError && (
        <div className="grid justify-items-start gap-2">
          <Notice tone="warning" live="assertive"><span lang="es">{callsError}</span></Notice>
          <Button type="button" variant="ghost" onClick={retryCalls}>{t('Volver a cargar convocatorias', 'Reload intakes')}</Button>
        </div>
      )}
      {!callsLoading && !callsError && !calls.length && <Notice live="polite">{t('No hay convocatorias abiertas.', 'There are no open intakes.')}</Notice>}
      {initialCallId && !callsLoading && !callsError && !target.available && <Notice tone="warning" live="assertive">{t('Esta formación ya no admite solicitudes. Vuelve al catálogo para elegir otra; no se enviará la candidatura a una formación diferente.', 'This course is no longer accepting applications. Return to the catalogue to choose another course. Your application will only be sent to the course you select.')}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Nombre (ficticio)', 'Name (fictional)')} htmlFor="ins-name">
          <input id="ins-name" className={inputCls} required minLength={2} maxLength={120} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
        </Field>
        <Field label={t('Correo de demostración', 'Demo email')} htmlFor="ins-email" hint={t('Usa un dominio reservado, p. ej. @example.test', 'Use a reserved domain, such as @example.test')}>
          <input id="ins-email" type="email" className={inputCls} required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
      </div>
      <Field label={t('Motivación', 'Motivation')} htmlFor="ins-mot">
        <textarea id="ins-mot" className={`${inputCls} min-h-24`} required minLength={10} maxLength={2000} value={f.motivacion} onChange={(e) => setF({ ...f, motivacion: e.target.value })} />
      </Field>
      <Field label={t('Disponibilidad', 'Availability')} htmlFor="ins-av">
        <select id="ins-av" className={inputCls} value={f.disponibilidad} onChange={(e) => setF({ ...f, disponibilidad: e.target.value as typeof f.disponibilidad })}>
          <option value="Mañana">{t('Mañana', 'Morning')}</option>
          <option value="Tarde">{t('Tarde', 'Afternoon')}</option>
          <option value="Flexible">Flexible</option>
        </select>
      </Field>
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 accent-teal" required checked={f.acepta} onChange={(e) => setF({ ...f, acepta: e.target.checked })} />
        {t('Entiendo que esta plataforma utiliza exclusivamente datos sintéticos', 'I understand that this platform uses synthetic data only')}
      </label>
      {error && (
        <div ref={feedbackRef} tabIndex={-1} data-application-feedback>
          <Notice tone="warning" live="assertive"><span lang="es">{error}</span></Notice>
        </div>
      )}
      <div>
        <Button type="submit" disabled={busy || callsLoading || !!callsError || !target.available}>
          <Send className="size-4" aria-hidden /> {busy ? t('Enviando…', 'Submitting…') : t('Enviar candidatura', 'Submit application')}
        </Button>
      </div>
    </form>
  )
}

export function ApiInscription() {
  const { navigate } = useGistar()
  return (
    <>
      <PageTitle title="Inscripción" sub="Formulario único de solicitud. Solo se admite una candidatura por correo y convocatoria." />
      <Card title="Solicitud de acceso" action={<ServerBadge />} className="max-w-2xl">
        <InscriptionForm onViewApplications={() => navigate('candidatura')} />
      </Card>
    </>
  )
}

export function ApiMyApplications() {
  const { navigate } = useGistar()
  type Result =
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'ready'; items: Schemas['ApplicationSelfView'][] }
  const [result, setResult] = useState<Result>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function loadApplications() {
      try {
        const { data, error, response } = await api.GET('/api/v1/me/applications', { signal: controller.signal })
        if (controller.signal.aborted) return
        setResult(data
          ? { status: 'ready', items: data }
          : { status: 'error', message: problemText(describeApiError(response.status, error)) })
      } catch {
        if (!controller.signal.aborted) {
          setResult({ status: 'error', message: 'No se pudo conectar con el servidor.' })
        }
      }
    }

    void loadApplications()
    return () => controller.abort()
  }, [attempt])
  return (
    <>
      <PageTitle title="Mi candidatura" sub="Estado de tus solicitudes. La evaluación y la admisión siempre las deciden personas autorizadas." />
      <Card title="Mis solicitudes" action={<ServerBadge />}>
        {result.status === 'loading' ? (
          <p role="status" className="text-sm text-muted">Cargando…</p>
        ) : result.status === 'error' ? (
          <div className="grid justify-items-start gap-3">
            <Notice tone="warning" live="assertive">{result.message}</Notice>
            <Button type="button" variant="ghost" onClick={() => {
              setResult({ status: 'loading' })
              setAttempt((previous) => previous + 1)
            }}>
              Volver a intentar
            </Button>
          </div>
        ) : !result.items.length ? (
          <Empty>
            Aún no has enviado ninguna candidatura.{' '}
            <button type="button" className="cursor-pointer font-semibold text-blue underline" onClick={() => navigate('inscripcion')}>
              Ir a Inscripción
            </button>
          </Empty>
        ) : (
          <ul className="grid gap-3">
            {result.items.map((a) => (
              <li key={a.id} className="grid gap-3 rounded-xl border border-line px-4 py-3">
                <div>
                  <p className="font-medium">{a.call_nombre}</p>
                  <p className="text-xs text-muted">
                    <span className="font-mono">{a.codigo}</span> · enviada {fmt(a.created_at)} · actualizada {fmt(a.updated_at)}
                  </p>
                </div>
                {!['admitida', 'lista_espera', 'no_admitida'].includes(a.stage) && (
                  <div><Status s={a.stage} /></div>
                )}
                <ApplicantSelectionOutcome id={a.id} code={a.codigo} />
              </li>
            ))}
          </ul>
        )}
        <Notice>Aquí puedes consultar el estado de tu solicitud y las decisiones ya aplicadas.</Notice>
      </Card>
    </>
  )
}

const VIEW_KEY = 'edugest-applications-view'
/** Profiles that read dossiers and therefore have the list. Everyone else on the staff works from the board. */
const LIST_ROLES = new Set(['admin', 'captacion', 'seleccion'])

function readViewMode(): 'lista' | 'tablero' {
  try {
    return localStorage.getItem(VIEW_KEY) === 'tablero' ? 'tablero' : 'lista'
  } catch {
    return 'lista'
  }
}

export function ApiApplications() {
  const { role } = useGistar()
  const { me } = useApiSession()
  const hasList = !me || me.roles.some((assignment) => LIST_ROLES.has(assignment.role))
  const [chosenView, setChosenView] = useState(readViewMode)
  const showBoard = !hasList || chosenView === 'tablero'
  function chooseView(next: 'lista' | 'tablero') {
    setChosenView(next)
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      // Only a convenience: without storage the screen opens as a list.
    }
  }
  const [inboxRevision, setInboxRevision] = useState(0)
  const { calls } = useCalls()
  const [callId, setCallId] = useState('')
  const [stage, setStage] = useState<Stage | ''>('')
  const [q, setQ] = useState('')
  const [res, setRes] = useState<{ items: Schemas['ApplicationSummary'][]; total: number } | null>(null)
  const [denied, setDenied] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const dossierDirty = useRef(false)
  const dossier = useDossierLocation(() => !dossierDirty.current || window.confirm('Hay cambios sin guardar. ¿Quieres descartarlos?'))
  const onDossierDirty = useCallback((dirty: boolean) => { dossierDirty.current = dirty }, [])
  // Grows after a manual registration; the list then reloads with whatever filters are on screen at that moment.
  const [registrations, setRegistrations] = useState(0)
  const activeRequest = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    activeRequest.current?.abort()
    const controller = new AbortController()
    activeRequest.current = controller
    setLoadError(null)

    try {
      const { data, error, response } = await api.GET('/api/v1/applications', {
        signal: controller.signal,
        params: { query: { call_id: callId || undefined, stage: stage || undefined, q: q.trim() || undefined, limit: 200 } },
      })
      if (controller.signal.aborted) return
      setDenied(response.status === 403)
      setRes(data ?? null)
      if (!data && response.status !== 403) {
        setLoadError(problemText(describeApiError(response.status, error)))
      }
    } catch {
      if (!controller.signal.aborted) {
        setDenied(false)
        setRes(null)
        setLoadError('No se pudo conectar con el servidor. Usa Actualizar para volver a intentar.')
      }
    }
  }, [callId, stage, q, registrations])

  useEffect(() => {
    const timer = setTimeout(load, 250)
    window.addEventListener('focus', load)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', load)
      activeRequest.current?.abort()
    }
  }, [load])

  const dossierModal = dossier.openId && (
    <ApplicationFile key={dossier.openId} id={dossier.openId} onClose={dossier.close} onDirtyChange={onDossierDirty}
      onChanged={() => { void load(); setInboxRevision(value => value + 1) }} />
  )
  const viewSwitch = hasList && (
    <div className="mb-5 flex gap-2" role="group" aria-label="Modo de vista">
      <Button size="sm" variant={showBoard ? 'ghost' : 'primary'} aria-pressed={!showBoard} onClick={() => chooseView('lista')}>Lista</Button>
      <Button size="sm" variant={showBoard ? 'primary' : 'ghost'} aria-pressed={showBoard} onClick={() => chooseView('tablero')}>Tablero</Button>
    </div>
  )

  if (showBoard)
    return (
      <>
        <PageTitle title="Candidaturas" sub="Tablero compartido del equipo. Ves las tarjetas que tu perfil puede ver: lo filtra la API." />
        {viewSwitch}
        {/* Profiles without the list register candidatures from their own home screen. */}
        {hasList && (
          <div className="mb-5 empty:hidden">
            <ServerManualIntake onRegistered={() => setRegistrations((value) => value + 1)} />
          </div>
        )}
        <BoardView onOpenDossier={dossier.open} />
        {dossierModal}
      </>
    )

  if (denied)
    return (
      <>
        <PageTitle title="Candidaturas" sub="Expedientes de preselección y selección." />
        <AccessDenied reason="Los expedientes de admisión solo están disponibles para algunos perfiles." />
      </>
    )

  return (
    <>
      <PageTitle title="Candidaturas" sub="Expedientes con historial CRM. Solo ves las convocatorias de tu ámbito: lo filtra la API." />
      {viewSwitch}
      <div className="mb-5 empty:hidden">
        <ServerManualIntake onRegistered={() => setRegistrations((value) => value + 1)} />
      </div>
      <Card
        title="Expedientes"
        action={
          <div className="flex items-center gap-2">
            <span role="status" className="text-xs text-muted">{res ? `${res.total} en tu ámbito` : loadError ? '' : 'Cargando…'}</span>
            <Button size="sm" variant="ghost" onClick={load} aria-label="Actualizar">
              <RefreshCw className="size-3.5" aria-hidden />
            </Button>
            <ServerBadge />
          </div>
        }
      >
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <Field label="Buscar expedientes" htmlFor="application-search">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
                <input id="application-search" aria-label="Buscar expedientes" placeholder="Nombre, correo o código" value={q} onChange={(e) => setQ(e.target.value)} className={`${inputCls} pl-9`} />
              </div>
            </Field>
          </div>
          <Field label="Convocatoria" htmlFor="application-call">
            <select id="application-call" className={`${inputCls} w-auto`} value={callId} onChange={(e) => setCallId(e.target.value)}>
              <option value="">Todas las convocatorias</option>
              {calls.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Etapa" htmlFor="application-stage">
            <select id="application-stage" className={`${inputCls} w-auto`} value={stage} onChange={(e) => setStage(e.target.value as Stage | '')}>
              <option value="">Todas las etapas</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {loadError ? (
          <Notice tone="warning" live="assertive">{loadError}</Notice>
        ) : res && !res.items.length ? (
          <Empty>No hay expedientes con estos filtros en tu ámbito.</Empty>
        ) : (
          <Table head={['Código', 'Persona', 'Convocatoria', 'Etapa', 'Recibida', '']}>
            {(res?.items ?? []).map((a) => (
              <tr key={a.id}>
                <td className="pl-2 font-mono text-xs">{a.codigo}</td>
                <td>
                  <p className="font-medium">{a.person.display_name}</p>
                  <p className="text-xs text-muted">{a.person.email}</p>
                </td>
                <td className="text-xs text-muted">{a.call_id}</td>
                <td>
                  <Status s={a.stage} />
                </td>
                <td className="whitespace-nowrap text-xs text-muted">{fmt(a.created_at)}</td>
                <td className="text-right">
                  <Button size="sm" variant="ghost" onClick={() => dossier.open(a.id)}>
                    Abrir ficha
                  </Button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {role === 'fundacion' && <RecruitmentInbox onOpen={dossier.open} revision={inboxRevision} />}
      <ServerSilenceReview callId={callId} onOpen={dossier.open} />
      {dossierModal}
    </>
  )
}

const EXPANDED_KEY = 'edugest-dossier-expanded'

function readExpanded(): boolean {
  try {
    return localStorage.getItem(EXPANDED_KEY) === 'true'
  } catch {
    return false
  }
}

function ApplicationFile({ id, onClose, onChanged, onDirtyChange }: {
  id: string
  onClose: () => void
  onChanged: () => void
  onDirtyChange: (dirty: boolean) => void
}) {
  const [requirementDirty, setRequirementDirty] = useState(false)
  const [observationDirty, setObservationDirty] = useState(false)
  const [expanded, setExpanded] = useState(readExpanded)
  const { me } = useApiSession()
  const [selectionDirty, setSelectionDirty] = useState(false)
  const [appointmentsDirty, setAppointmentsDirty] = useState(false)
  const [discussionDirty, setDiscussionDirty] = useState(false)
  const [identityDirty, setIdentityDirty] = useState(false)
  const [inviteDirty, setInviteDirty] = useState(false)
  // Bumped after an invitation: the appointment and deliberation panels read the new stage from the server again.
  const [invitations, setInvitations] = useState(0)
  const [interview, setInterview] = useState<InterviewProgress>('unknown')
  const { role, toast } = useGistar()
  const [d, setD] = useState<Schemas['ApplicationDetail'] | null>(null)
  const [actorFilter, setActorFilter] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ev, setEv] = useState<{ tipo: 'contacto' | 'nota' | 'recordatorio'; canal: '' | 'email' | 'telefono' | 'presencial' | 'videollamada'; resumen: string }>({ tipo: 'contacto', canal: 'telefono', resumen: '' })
  const [busy, setBusy] = useState(false)
  const [nextAction, setNextAction] = useState(emptyNextAction)
  // Only contacts take a next action; the draft is kept if the type is switched back and forth.
  const sendsNextAction = ev.tipo === 'contacto' && nextActionState(nextAction) !== 'empty'
  const owners = useCrmOwners(id)
  const nextActionError = sendsNextAction ? nextActionProblem(nextAction, owners.items.map((owner) => owner.user_id), teamToday()) : null

  const load = useCallback(async () => {
    const { data, error: err, response } = await api.GET('/api/v1/applications/{application_id}', { params: { path: { application_id: id } } })
    if (err) setError(problemText(describeApiError(response.status, err)))
    setD(data ?? null)
  }, [id])
  useEffect(() => {
    load()
  }, [load])

  /** Used by the invitation panel: keeps what is on screen if the read fails, and says whether it worked. */
  const reread = useCallback(async () => {
    try {
      const { data } = await api.GET('/api/v1/applications/{application_id}', { params: { path: { application_id: id } } })
      if (!data) return false
      setD(data)
      return true
    } catch {
      return false
    }
  }, [id])

  const add = async () => {
    setBusy(true)
    let result
    try {
      result = await api.POST('/api/v1/applications/{application_id}/events', {
        params: { path: { application_id: id } },
        body: { tipo: ev.tipo, canal: ev.canal || null, resumen: ev.resumen, next_action: sendsNextAction ? nextAction : null },
      })
    } catch {
      return toast('No se pudo confirmar el registro. Revisa tu conexión y el historial antes de volver a intentarlo.')
    } finally {
      setBusy(false)
    }
    const { error: err, response } = result
    if (err) {
      // The owner may have lost access since the list was loaded.
      if (sendsNextAction) owners.reload()
      return toast(problemText(describeApiError(response.status, err)))
    }
    setEv({ ...ev, resumen: '' })
    if (sendsNextAction) setNextAction(emptyNextAction)
    toast('Evento registrado en el historial')
    await load()
    onChanged()
  }

  const actorLabel = (actor: string | null | undefined) => actor ?? 'Sistema / formulario'
  const events = d?.events ?? []
  const actors = [...new Set(events.map((event) => actorLabel(event.actor)))].sort((a, b) => a.localeCompare(b, 'es'))
  const visibleEvents = actorFilter ? events.filter((event) => actorLabel(event.actor) === actorFilter) : events

  const dirty = !!ev.resumen.trim() || nextActionState(nextAction) !== 'empty' || selectionDirty || appointmentsDirty
    || discussionDirty || identityDirty || inviteDirty || requirementDirty || observationDirty
  useEffect(() => {
    onDirtyChange(dirty)
    return () => onDirtyChange(false)
  }, [dirty, onDirtyChange])

  function toggleExpanded() {
    setExpanded((value) => {
      try {
        localStorage.setItem(EXPANDED_KEY, String(!value))
      } catch {
        // Only a convenience: without storage the dossier opens in its normal size.
      }
      return !value
    })
  }

  const phases = d ? dossierPhases(d.stage, interview) : []
  const phase = (index: number) => phases[index]
  const roles = me?.roles ?? []
  const hasRole = (...names: string[]) => roles.some((assignment) => names.includes(assignment.role))

  return (
    <Modal
      open
      size={expanded ? 'full' : 'xl'}
      onClose={onClose}
      dirty={dirty}
      title={d ? `${d.person.display_name} · ${d.codigo}` : 'Expediente'}
      subtitle={d ? `${d.call_id} · ${d.person.email}` : undefined}
      footer={(requestClose) => (
        <>
          <Button variant="ghost" onClick={toggleExpanded} aria-pressed={expanded}>
            {expanded ? 'Reducir ventana' : 'Pantalla completa'}
          </Button>
          <Button onClick={requestClose}>Volver a candidaturas</Button>
        </>
      )}
    >
      {error && (
        <Notice tone="warning" live="assertive">
          {error}
        </Notice>
      )}
      {!d ? (
        !error && <p className="text-sm text-muted">Cargando…</p>
      ) : (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Status s={d.stage} />
            {d.legacy_ref && <span className="text-xs text-muted">Ref. dataset {d.legacy_ref}</span>}
          </div>
          <DossierProgress phases={phases} next={nextStep(d.stage, interview)} />
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="grid content-start gap-3">
            <DossierPhase phase={phase(0)} number={1} hasDraft={identityDirty || requirementDirty}>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Motivación</p>
                <p className="mt-1 leading-relaxed">{d.motivacion}</p>
              </div>
              <p>
                <span className="text-muted">Disponibilidad:</span> {d.disponibilidad}
              </p>
              <p>
                <span className="text-muted">Canal de origen:</span> {ORIGIN_LABELS[d.origin_channel]}
                {d.registered_by && ` · registrada por ${d.registered_by}`}
              </p>
              <ServerIdentityReview key={`identity:${d.id}`} applicationId={d.id} onDirty={setIdentityDirty} onResolved={() => { void load(); onChanged() }} />
              {role === 'fundacion' && <RecruitmentReminders key={id} applicationId={id}
                canSimulate={d.stage === 'enviada' || d.stage === 'requisitos_en_revision'} />}
              <ServerRequirementReview key={`${d.id}:${d.call_id}`} applicationId={d.id} callId={d.call_id} onDirty={setRequirementDirty} />
            </DossierPhase>

            <DossierPhase phase={phase(1)} number={2} hasDraft={inviteDirty}>
              {phase(1).state === 'done' && <p>{d.stage === 'retirada' ? 'La preselección está cerrada.' : 'Preselección terminada: la persona fue convocada a selección.'}</p>}
              {phase(1).state === 'current' && !canOfferInvitation(roles, d.stage) && (
                <p>La convocatoria a selección la registra Captación, Selección o Administración.</p>
              )}
              <ServerPreselectionInvite key={`invite:${d.id}`} applicationId={d.id} stage={d.stage} onDirty={setInviteDirty}
                onInvited={() => {
                  toast('Candidatura convocada a selección')
                  setInvitations((count) => count + 1)
                  void load()
                  onChanged()
                }}
                blockedByDraft={selectionDirty}
                onReload={async () => {
                  const read = await reread()
                  if (read) {
                    // The other panels must show the same server state, unless that would discard a draft.
                    if (!selectionDirty) setInvitations((count) => count + 1)
                    onChanged()
                  }
                  return read
                }} />
            </DossierPhase>

            <DossierPhase phase={phase(2)} number={3} hasDraft={appointmentsDirty || observationDirty}>
              {!hasRole('admin', 'seleccion') && <p>Las citas las gestiona Selección o Administración. Tú puedes anotar lo que observes.</p>}
              <SelectionAppointments key={`appointments:${d.id}:${invitations}`} applicationId={d.id} onDirty={setAppointmentsDirty}
                onProgress={setInterview} />
              <ObservationsPanel key={`observations:${d.id}`} applicationId={d.id} onDirty={setObservationDirty} />
            </DossierPhase>

            <DossierPhase phase={phase(3)} number={4} hasDraft={selectionDirty}>
              {!hasRole('admin', 'seleccion', 'coordinacion') && <p>La votación la hacen Selección, Coordinación o Administración.</p>}
              <ServerSelection key={`selection:${d.id}:${invitations}`} applicationId={d.id} callId={d.call_id} onDirty={setSelectionDirty} onChanged={() => { void load(); onChanged() }} />
            </DossierPhase>

            <DossierPhase phase={phase(4)} number={5}>
              {!canOfferLearnerAccount(roles, d.stage) && <p>El alta como coder la hace Administración o Selección.</p>}
              <LearnerAccountPanel key={`account:${d.id}`} applicationId={d.id} stage={d.stage} />
            </DossierPhase>
          </div>

          <div className="grid content-start gap-4">
          <section aria-label="Comentarios del equipo" className="rounded-2xl border border-line p-4 text-sm">
            <ServerDiscussions key={d.id} applicationId={d.id} onDirty={setDiscussionDirty} />
          </section>
          <section className="rounded-2xl border border-line p-4">
            <h3 className="mb-3 text-sm font-semibold">Historial CRM</h3>
            <div className="mb-3 rounded-lg border border-line px-3 py-2 text-sm">
              {d.next_action ? <NextActionSummary action={d.next_action} label="Última próxima acción registrada" /> : <p className="text-muted">Sin próxima acción registrada.</p>}
            </div>
            <div className="mb-3 max-w-xs">
              <Field label="Filtrar por agente" htmlFor="crm-event-actor">
                <select id="crm-event-actor" className={inputCls} value={actorFilter} onChange={(event) => setActorFilter(event.target.value)}>
                  <option value="">Todos los agentes</option>
                  {actors.map((actor) => <option key={actor} value={actor}>{actor}</option>)}
                </select>
              </Field>
            </div>
            <p role="status" className="mb-2 text-sm text-muted">
              {visibleEvents.length ? `${visibleEvents.length} eventos` : 'No hay eventos con este filtro.'}
            </p>
            <ol className="mb-4 grid gap-2">
              {visibleEvents.map((e) => (
                <li key={e.id} className="rounded-lg border border-line px-3 py-2 text-sm">
                  <p className="text-xs text-muted">
                    {fmt(e.occurred_at)} · <b className="font-semibold text-ink/80">{humanize(e.tipo)}</b>
                    {e.canal && ` · ${e.canal}`} · {actorLabel(e.actor)}
                  </p>
                  <p className="mt-0.5">{e.resumen}</p>
                  {e.next_action && <NextActionSummary action={e.next_action} />}
                </li>
              ))}
            </ol>
            <div className="grid gap-2 rounded-xl bg-mist/60 p-3">
              <div className="flex flex-wrap gap-2">
                <select aria-label="Tipo de evento" className={`${inputCls} w-auto py-1.5`} value={ev.tipo} onChange={(e) => setEv({ ...ev, tipo: e.target.value as typeof ev.tipo })}>
                  <option value="contacto">Contacto</option>
                  <option value="nota">Nota</option>
                  <option value="recordatorio">Recordatorio</option>
                </select>
                <select aria-label="Canal" className={`${inputCls} w-auto py-1.5`} value={ev.canal} onChange={(e) => setEv({ ...ev, canal: e.target.value as typeof ev.canal })}>
                  <option value="">Sin canal</option>
                  <option value="telefono">Teléfono</option>
                  <option value="email">Email</option>
                  <option value="presencial">Presencial</option>
                  <option value="videollamada">Videollamada</option>
                </select>
              </div>
              <textarea
                aria-label="Resumen del evento"
                maxLength={500}
                placeholder="Resumen operativo (sin datos de salud ni situación personal)"
                className={`${inputCls} min-h-16`}
                value={ev.resumen}
                onChange={(e) => setEv({ ...ev, resumen: e.target.value })}
              />
              {ev.tipo === 'contacto' && <NextActionFields owners={owners} value={nextAction} problem={nextActionError} disabled={busy} onChange={setNextAction} />}
              {ev.tipo !== 'contacto' && nextActionState(nextAction) !== 'empty' && <p className="text-xs text-muted">Tienes una próxima acción sin guardar. Solo se guarda con un contacto.</p>}
              <div>
                <Button size="sm" disabled={busy || !ev.resumen.trim() || !!nextActionError} onClick={add}>
                  Registrar en el historial
                </Button>
              </div>
            </div>
          </section>
          </div>
          </div>
        </div>
      )}
    </Modal>
  )
}

export function ApiAudit() {
  const [rows, setRows] = useState<Schemas['AuditEventOut'][] | null>(null)
  const [denied, setDenied] = useState(false)
  const load = useCallback(async () => {
    const { data, response } = await api.GET('/api/v1/audit-events', { params: { query: { limit: 200 } } })
    if (response.status === 403) return setDenied(true)
    setRows(data ?? [])
  }, [])
  useEffect(() => {
    load()
  }, [load])
  return (
    <>
      <PageTitle title="Auditoría del servidor" sub="Registro de solo inserción (lo impide un trigger de PostgreSQL). Contiene identificadores y acciones, nunca datos personales ni texto libre." />
      {denied ? (
        <AccessDenied reason="El registro de auditoría solo está disponible para algunos perfiles." />
      ) : (
        <Card
          title="Eventos recientes"
          action={
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={load} aria-label="Actualizar">
                <RefreshCw className="size-3.5" aria-hidden />
              </Button>
              <ServerBadge />
            </div>
          }
        >
          <Table head={['Fecha', 'Roles del actor', 'Acción', 'Objeto', 'Metadatos']}>
            {(rows ?? []).map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-xs tabular-nums text-muted">{fmt(r.at)}</td>
                <td className="text-xs">{r.actor_roles || (r.actor_user_id ? 'persona' : 'anónimo')}</td>
                <td className="font-mono text-xs">{r.action}</td>
                <td className="text-xs">
                  {r.target_type}
                  {r.target_id && <span className="ml-1 font-mono text-muted">{r.target_id.slice(0, 8)}</span>}
                </td>
                <td className="max-w-72 truncate font-mono text-[11px] text-muted">{JSON.stringify(r.meta)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}
