import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { useApiSession } from '../../../shared/api/session'
import { MANUAL_ORIGINS, ORIGIN_LABELS, emptyManualIntake, manualApplication, mayRegisterApplications, sendManualApplication, type IntakeOutcome, type ManualIntakeDraft, type ManualOrigin } from '../../manualIntake'
import { Button, Card, Field, Notice, inputCls } from '../../ui'

type IntakeCall = Schemas['ManualIntakeCallOut']
const EN_ORIGINS: Record<ManualOrigin, string> = {
  correo: 'Email',
  telefono: 'Phone',
  derivacion: 'Referral',
  registro_manual: 'Manual entry',
  redes: 'Social media',
}

/** KAN-275: staff register applications that arrive by phone, email and so on. */
export function ServerManualIntake({ onRegistered }: { onRegistered?: () => void }) {
  const language = useLanguage()
  const t = useTranslation()
  const { me } = useApiSession()
  const [open, setOpen] = useState(false)
  const [opened, setOpened] = useState(false)
  if (!mayRegisterApplications(me?.roles ?? [])) return null

  return (
    <div lang={language}>
      <Card title={t('Alta manual de candidaturas', 'Manual application entry')} action={<Button size="sm" variant="ghost" aria-expanded={open} onClick={() => { setOpen(!open); setOpened(true) }}>{open ? t('Ocultar', 'Hide') : t('Registrar candidatura', 'Register application')}</Button>}>
        <p className="text-sm text-muted">{t('Para solicitudes que llegan fuera del formulario. Quedan tu cuenta, la fecha y el canal de origen.', 'For applications received outside the public form. The entry records your account, date and source.')}</p>
        {/* Not rendered until first opened; afterwards hidden rather than unmounted, so collapsing keeps the draft. */}
        {opened && (
          <div hidden={!open}>
            <ManualIntakeForm active={open} onRegistered={onRegistered} />
          </div>
        )}
      </Card>
    </div>
  )
}

function useIntakeCalls(active: boolean) {
  const [calls, setCalls] = useState<IntakeCall[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pending = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    const { signal } = controller
    setError(null)
    try {
      const { data, error: apiError, response } = await api.GET('/api/v1/manual-intake/calls', { signal })
      if (signal.aborted) return
      setCalls(data ?? null)
      if (!data) setError(problemText(describeApiError(response.status, apiError)))
    } catch {
      if (!signal.aborted) setError('No se pudieron cargar las convocatorias. Revisa tu conexión.')
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }, [])

  useEffect(() => {
    if (active) void load()
    return () => pending.current?.abort()
  }, [active, load])

  return { calls, error, load }
}

function ManualIntakeForm({ active, onRegistered }: { active: boolean; onRegistered?: () => void }) {
  const { calls, error: callsError, load } = useIntakeCalls(active)
  const [chosenCall, setChosenCall] = useState('')
  const [draft, setDraft] = useState<ManualIntakeDraft>(emptyManualIntake)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<IntakeOutcome | null>(null)
  // A call that stopped being offered never stays selected.
  const callId = calls?.some((call) => call.id === chosenCall) ? chosenCall : ''
  const body = manualApplication(draft, callId)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !body) return
    setBusy(true)
    setOutcome(null)
    const result = await sendManualApplication(() => api.POST('/api/v1/manual-intake/applications', { body }))
    setOutcome(result)
    setBusy(false)
    if (result.kind === 'registered') setDraft(emptyManualIntake)
    // An unconfirmed send may have been saved, so what the screen shows is read again too.
    if (result.kind !== 'rejected') onRegistered?.()
    // The call may have closed, or the permission may have been removed.
    if (result.kind === 'rejected') void load()
  }

  return (
    <ManualIntakeFields
      calls={calls} callsError={callsError} onReloadCalls={() => void load()}
      callId={callId} onCallChange={setChosenCall}
      draft={draft} onChange={(values) => setDraft((previous) => ({ ...previous, ...values }))}
      busy={busy} canSubmit={!!body} outcome={outcome} onSubmit={submit}
    />
  )
}

type FieldsProps = {
  calls: IntakeCall[] | null
  callsError: string | null
  onReloadCalls: () => void
  callId: string
  onCallChange: (callId: string) => void
  draft: ManualIntakeDraft
  onChange: (values: Partial<ManualIntakeDraft>) => void
  busy: boolean
  canSubmit: boolean
  outcome: IntakeOutcome | null
  onSubmit: (event: FormEvent) => void
}

/** What the form shows. It holds no state, so each situation can be rendered and tested on its own. */
export function ManualIntakeFields({ calls, callsError, onReloadCalls, callId, onCallChange, draft, onChange, busy, canSubmit, outcome, onSubmit }: FieldsProps) {
  const language = useLanguage()
  const t = useTranslation()
  const resultRef = useRef<HTMLDivElement>(null)
  // Locking the form drops keyboard focus, so it moves to the result once the form is usable again.
  useEffect(() => {
    if (outcome && !busy) resultRef.current?.focus()
  }, [outcome, busy])

  return (
    <form lang={language} onSubmit={onSubmit} className="mt-4 max-w-2xl" aria-busy={busy}>
      {/* Locked while sending: a successful answer clears the draft, so nothing typed meanwhile may be lost. */}
      <fieldset disabled={busy} className="grid gap-4">
        {callsError && (
          <div className="grid justify-items-start gap-2">
            <Notice tone="warning" live="assertive"><span lang="es">{callsError}</span></Notice>
            <Button type="button" size="sm" variant="ghost" onClick={onReloadCalls}>{t('Volver a cargar convocatorias', 'Reload intakes')}</Button>
          </div>
        )}
        {calls && !calls.length && <Notice live="polite">{t('No tienes convocatorias abiertas en las que registrar candidaturas.', 'You have no open intakes where you can register applications.')}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Convocatoria', 'Intake')} htmlFor="manual-call">
            <select id="manual-call" className={inputCls} required value={callId} onChange={(e) => onCallChange(e.target.value)}>
              <option value="">{calls || callsError ? t('Elige una convocatoria', 'Select an intake') : t('Cargando…', 'Loading…')}</option>
              {calls?.map((call) => <option key={call.id} value={call.id}>{call.nombre}</option>)}
            </select>
          </Field>
          <Field label={t('Canal de origen', 'Source')} htmlFor="manual-origin">
            <select id="manual-origin" className={inputCls} required value={draft.origin_channel} onChange={(e) => onChange({ origin_channel: e.target.value as ManualOrigin | '' })}>
              <option value="">{t('Elige un canal', 'Select a source')}</option>
              {MANUAL_ORIGINS.map((origin) => <option key={origin} value={origin}>{t(ORIGIN_LABELS[origin], EN_ORIGINS[origin])}</option>)}
            </select>
          </Field>
          <Field label={t('Nombre (ficticio)', 'Name (fictional)')} htmlFor="manual-name">
            <input id="manual-name" className={inputCls} required minLength={2} maxLength={120} value={draft.nombre} onChange={(e) => onChange({ nombre: e.target.value })} />
          </Field>
          <Field label={t('Correo de demostración', 'Demo email')} htmlFor="manual-email" hint={t('Usa un dominio reservado, p. ej. @example.test', 'Use a reserved domain, such as @example.test')}>
            <input id="manual-email" type="email" className={inputCls} required value={draft.email} onChange={(e) => onChange({ email: e.target.value })} />
          </Field>
        </div>
        <Field label={t('Motivación', 'Motivation')} htmlFor="manual-motivation" hint={t('Sin datos de salud ni situación personal.', 'Keep health details and personal circumstances out of this field.')}>
          <textarea id="manual-motivation" className={`${inputCls} min-h-24`} required minLength={10} maxLength={2000} value={draft.motivacion} onChange={(e) => onChange({ motivacion: e.target.value })} />
        </Field>
        <Field label={t('Disponibilidad', 'Availability')} htmlFor="manual-availability">
          <select id="manual-availability" className={inputCls} value={draft.disponibilidad} onChange={(e) => onChange({ disponibilidad: e.target.value as ManualIntakeDraft['disponibilidad'] })}>
            <option value="Mañana">{t('Mañana', 'Morning')}</option>
            <option value="Tarde">{t('Tarde', 'Afternoon')}</option>
            <option>Flexible</option>
          </select>
        </Field>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-teal" required checked={draft.confirmed} onChange={(e) => onChange({ confirmed: e.target.checked })} />
          {t('Confirmo que son datos sintéticos. No es el consentimiento de la persona ni permite registrar datos reales.', 'I confirm that this is synthetic data. This confirmation does not constitute consent to record personal data.')}
        </label>
        {outcome && (
          <div ref={resultRef} tabIndex={-1} data-intake-result>
            {outcome.kind === 'registered'
              ? <Notice live="polite">{t('Candidatura registrada con el código', 'Application registered with code')} <b className="font-mono">{outcome.code}</b>.</Notice>
              : <Notice tone="warning" live="assertive"><span lang="es">{outcome.message}</span></Notice>}
          </div>
        )}
        <div>
          <Button type="submit" disabled={busy || !canSubmit}>{busy ? t('Registrando…', 'Registering…') : t('Registrar', 'Register')}</Button>
        </div>
      </fieldset>
    </form>
  )
}
