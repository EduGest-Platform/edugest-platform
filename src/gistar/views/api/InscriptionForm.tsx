import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CircleCheck, Send } from 'lucide-react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { useApiSession } from '../../../shared/api/session'
import {
  COMPUTER_OPTIONS, GENDER_OPTIONS, PROVINCES, SITUATION_OPTIONS, applicationBody, birthYears, countryOptions, emptyApplicationForm,
  levelMessage, toggleSituation, validateApplicationForm, type ApplicationFormState,
} from '../../applicationForm'
import { Button, Notice, inputCls } from '../../ui'
import { inscriptionTarget } from './inscriptionTarget'
import { KnowledgeCheck, type CheckState } from './KnowledgeCheck'
import { useCalls } from './useCalls'

/** A numbered part of the form. `fieldset` + `legend` so screen readers announce the group. */
function Section({ step, title, hint, children }: { step: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4 rounded-2xl border border-line p-4 sm:p-5">
      <legend className="px-1 text-base font-semibold text-ink">
        <span className="mr-2 inline-flex size-6 items-center justify-center rounded-full bg-mist text-xs text-navy" aria-hidden>{step}</span>
        {title}
      </legend>
      {hint && <p className="-mt-2 text-sm text-muted">{hint}</p>}
      {children}
    </fieldset>
  )
}

/** A labelled control with its hint and its error, both linked to the control for screen readers. */
function Question({ id, label, required, hint, error, children }: {
  id: string; label: string; required?: boolean; hint?: string; error?: string; children: ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-ink">
        {label} <span className="font-normal text-muted">{required ? '(obligatorio)' : '(opcional)'}</span>
      </label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm font-semibold text-rose-800">{error}</p>}
    </div>
  )
}

/** aria props for a control: links its hint and error, and marks it invalid. */
function describedBy(id: string, hint: boolean, error?: string) {
  const ids = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return { 'aria-describedby': ids || undefined, 'aria-invalid': error ? true : undefined }
}

/** Public application form (KAN-42). Also used by a signed-in applicant. One person per call; a person always decides. */
export function InscriptionForm({ onViewApplications, initialCallId }: { onViewApplications?: () => void; initialCallId?: string }) {
  const { me, refresh } = useApiSession()
  const { calls, loading: callsLoading, error: callsError, retry: retryCalls } = useCalls('abierta')
  const fresh = () => emptyApplicationForm({ call_id: initialCallId ?? '', nombre: me?.display_name ?? '', email: me?.email ?? '' })
  const [f, setF] = useState<ApplicationFormState>(fresh)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [check, setCheck] = useState<CheckState>({ status: 'loading' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  // After the first failed send, messages update while the person corrects the form, so fixed fields stop showing errors.
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<Schemas['PublicApplicationReceipt'] | null>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)
  const countries = useMemo(() => countryOptions(), [])
  const years = useMemo(() => birthYears(), [])

  const target = inscriptionTarget(calls, f.call_id, initialCallId)
  const callId = target.id

  useEffect(() => {
    if (receipt || serverError) feedbackRef.current?.focus()
  }, [receipt, serverError])

  // A new course means a new test: the previous answers belong to another question set.
  useEffect(() => setAnswers({}), [callId])

  const set = <K extends keyof ApplicationFormState>(key: K, value: ApplicationFormState[K]) => setF((prev) => ({ ...prev, [key]: value }))
  const questionIds = check.status === 'ready' ? check.questionIds : null
  const checkBlocks = check.status === 'loading' || check.status === 'error'

  useEffect(() => {
    if (tried) setErrors(validateApplicationForm({ ...f, call_id: callId }, questionIds, answers))
    // questionIds is derived from `check`; recomputing on `check` covers it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tried, f, answers, callId, check])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || callsLoading || callsError || !target.available) return
    const found = validateApplicationForm({ ...f, call_id: callId }, questionIds, answers)
    setTried(true)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(first === 'ins-situation' || first === 'ins-test' ? `${first}-group` : first)?.focus()
      return
    }
    if (checkBlocks) return
    setBusy(true)
    setServerError(null)
    try {
      const { data, error: err, response } = await api.POST('/api/v1/applications', {
        body: applicationBody(f, callId, questionIds ? answers : null),
      })
      if (err || !data) {
        setServerError(problemText(describeApiError(response.status, err)))
        return
      }
      setReceipt(data)
      await refresh()
    } catch {
      setServerError('No se pudo confirmar el envío. Comprueba tu conexión e inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  if (receipt)
    return (
      <div className="grid gap-3">
        <div ref={feedbackRef} tabIndex={-1} data-application-feedback className="grid gap-2">
          <Notice live="polite">
            <CircleCheck className="mr-1 inline size-4 align-[-3px] text-teal-700" aria-hidden />
            Candidatura recibida con el código <b className="font-mono">{receipt.codigo}</b>. Guárdalo para consultar tu estado.
          </Notice>
          {receipt.prueba_nivel && <p className="text-sm">{levelMessage(receipt.prueba_nivel)}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {onViewApplications && <Button onClick={onViewApplications}>Ver el estado de mi solicitud</Button>}
          <Button variant="ghost" onClick={() => { setReceipt(null); setAnswers({}); setErrors({}); setTried(false); setF({ ...fresh(), call_id: f.call_id }) }}>
            Enviar otra candidatura
          </Button>
        </div>
      </div>
    )

  const count = Object.keys(errors).length

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <p className="text-sm text-muted">Tardarás unos 10 minutos. Los campos marcados como obligatorios son necesarios para enviar la solicitud.</p>
      {count > 0 && (
        <Notice tone="warning" live="assertive">
          Revisa {count === 1 ? 'un campo' : `${count} campos`} del formulario. Te indicamos debajo de cada uno qué falta.
        </Notice>
      )}

      <Section step={1} title="La formación" hint="Elige el curso de Somos F5 al que quieres apuntarte.">
        <Question id="ins-call" label="Formación" required error={errors['ins-call']}>
          <select id="ins-call" className={inputCls} value={callId} onChange={(e) => set('call_id', e.target.value)}
            disabled={callsLoading || !calls.length || !!initialCallId} {...describedBy('ins-call', false, errors['ins-call'])}>
            {!callId && <option value="">Elige una formación</option>}
            {calls.map((c) => <option key={c.id} value={c.id}>{c.nombre} · {c.plazas} plazas</option>)}
          </select>
        </Question>
        {callsLoading && <Notice live="polite">Cargando convocatorias…</Notice>}
        {callsError && (
          <div className="grid justify-items-start gap-2">
            <Notice tone="warning" live="assertive">{callsError}</Notice>
            <Button type="button" variant="ghost" onClick={retryCalls}>Volver a cargar convocatorias</Button>
          </div>
        )}
        {!callsLoading && !callsError && !calls.length && <Notice live="polite">No hay convocatorias abiertas.</Notice>}
        {initialCallId && !callsLoading && !callsError && !target.available && (
          <Notice tone="warning" live="assertive">Esta formación ya no admite solicitudes. Vuelve al catálogo para elegir otra.</Notice>
        )}
      </Section>

      <Section step={2} title="Tus datos personales" hint="Este entorno es de pruebas: usa solo datos inventados.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Question id="ins-name" label="Nombre y apellidos" required error={errors['ins-name']}>
            <input id="ins-name" className={inputCls} autoComplete="name" maxLength={120} value={f.nombre} onChange={(e) => set('nombre', e.target.value)} {...describedBy('ins-name', false, errors['ins-name'])} />
          </Question>
          <Question id="ins-email" label="Correo electrónico" required hint="Usa un dominio de prueba, por ejemplo @example.test" error={errors['ins-email']}>
            <input id="ins-email" type="email" autoComplete="email" className={inputCls} value={f.email} onChange={(e) => set('email', e.target.value)} {...describedBy('ins-email', true, errors['ins-email'])} />
          </Question>
          <Question id="ins-phone" label="Teléfono" required hint="Con prefijo internacional, por ejemplo +34 600 000 000" error={errors['ins-phone']}>
            <input id="ins-phone" type="tel" autoComplete="tel" className={inputCls} value={f.telefono} onChange={(e) => set('telefono', e.target.value)} {...describedBy('ins-phone', true, errors['ins-phone'])} />
          </Question>
          <Question id="ins-year" label="Año de nacimiento" required hint="Solo el año. La edad mínima de cada curso la revisa una persona." error={errors['ins-year']}>
            <select id="ins-year" className={inputCls} value={f.anio_nacimiento} onChange={(e) => set('anio_nacimiento', e.target.value)} {...describedBy('ins-year', true, errors['ins-year'])}>
              <option value="">Elige un año</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </Question>
          <Question id="ins-nationality" label="Nacionalidad" required error={errors['ins-nationality']}>
            <select id="ins-nationality" className={inputCls} value={f.nacionalidad} onChange={(e) => set('nacionalidad', e.target.value)} {...describedBy('ins-nationality', false, errors['ins-nationality'])}>
              <option value="">Elige un país</option>
              {countries.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </Question>
          <Question id="ins-birth-country" label="País de nacimiento" required error={errors['ins-birth-country']}>
            <select id="ins-birth-country" className={inputCls} value={f.pais_nacimiento} onChange={(e) => set('pais_nacimiento', e.target.value)} {...describedBy('ins-birth-country', false, errors['ins-birth-country'])}>
              <option value="">Elige un país</option>
              {countries.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </Question>
          <Question id="ins-gender" label="Género" required error={errors['ins-gender']}>
            <select id="ins-gender" className={inputCls} value={f.genero} onChange={(e) => set('genero', e.target.value as ApplicationFormState['genero'])} {...describedBy('ins-gender', false, errors['ins-gender'])}>
              <option value="">Elige una opción</option>
              {GENDER_OPTIONS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </Question>
        </div>
        <p className="text-xs text-muted">Nacionalidad, país de nacimiento y género solo se usan para estadísticas agregadas. Nunca para valorar ni descartar.</p>
      </Section>

      <Section step={3} title="Dónde vives">
        <Question id="ins-province" label="Provincia" required error={errors['ins-province']}>
          <select id="ins-province" className={inputCls} value={f.provincia} onChange={(e) => set('provincia', e.target.value)} {...describedBy('ins-province', false, errors['ins-province'])}>
            <option value="">Elige tu provincia</option>
            {PROVINCES.map((p) => <option key={p}>{p}</option>)}
          </select>
        </Question>
      </Section>

      <Section step={4} title="Tu solicitud">
        <Question id="ins-mot" label="¿Por qué quieres hacer esta formación?" required error={errors['ins-mot']}>
          <textarea id="ins-mot" className={`${inputCls} min-h-24`} maxLength={2000} value={f.motivacion} onChange={(e) => set('motivacion', e.target.value)} {...describedBy('ins-mot', false, errors['ins-mot'])} />
        </Question>
        <Question id="ins-exp" label="¿Tienes experiencia en programación?" hint="Cuéntalo con tus palabras. No escribas datos de salud ni otros datos sensibles.">
          <textarea id="ins-exp" className={`${inputCls} min-h-20`} maxLength={1500} value={f.experiencia_programacion} onChange={(e) => set('experiencia_programacion', e.target.value)} {...describedBy('ins-exp', true)} />
        </Question>
        <div className="grid gap-4 sm:grid-cols-2">
          <Question id="ins-av" label="Horario preferido" required>
            <select id="ins-av" className={inputCls} value={f.disponibilidad} onChange={(e) => set('disponibilidad', e.target.value as ApplicationFormState['disponibilidad'])}>
              <option>Mañana</option>
              <option>Tarde</option>
              <option>Flexible</option>
            </select>
          </Question>
          <Question id="ins-hours" label="Horas por semana" required hint="Las que puedes dedicar a la formación." error={errors['ins-hours']}>
            <input id="ins-hours" type="number" inputMode="numeric" min={1} max={60} className={inputCls} value={f.horas_semanales} onChange={(e) => set('horas_semanales', e.target.value)} {...describedBy('ins-hours', true, errors['ins-hours'])} />
          </Question>
          <Question id="ins-computer" label="Acceso a ordenador">
            <select id="ins-computer" className={inputCls} value={f.acceso_ordenador} onChange={(e) => set('acceso_ordenador', e.target.value as ApplicationFormState['acceso_ordenador'])}>
              <option value="">Prefiero no responder</option>
              {COMPUTER_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </Question>
        </div>
      </Section>

      <Section step={5} title="Tu situación" hint="Nos ayuda a ofrecerte apoyo. Nunca sirve para descartar a nadie.">
        <div id="ins-situation-group" tabIndex={-1} role="group" aria-labelledby="ins-situation-label" {...describedBy('ins-situation', false, errors['ins-situation'])} className="grid gap-2 sm:grid-cols-2">
          <p id="ins-situation-label" className="text-[13px] font-semibold text-ink sm:col-span-2">Marca las que te correspondan <span className="font-normal text-muted">(obligatorio, al menos una)</span></p>
          {SITUATION_OPTIONS.map((o) => (
            <label key={o.id} className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-teal" checked={f.situacion.includes(o.id)} onChange={(e) => set('situacion', toggleSituation(f.situacion, o.id, e.target.checked))} />
              {o.label}
            </label>
          ))}
        </div>
        {errors['ins-situation'] && <p id="ins-situation-error" className="text-sm font-semibold text-rose-800">{errors['ins-situation']}</p>}
      </Section>

      <Section step={6} title="Prueba de nivel">
        <div id="ins-test-group" tabIndex={-1} {...describedBy('ins-test', false, errors['ins-test'])}>
          <KnowledgeCheck
            callId={callId}
            answers={answers}
            onAnswer={(q, o) => setAnswers((prev) => ({ ...prev, [q]: o }))}
            onState={setCheck}
            error={errors['ins-test']}
          />
        </div>
      </Section>

      <Section step={7} title="Condiciones">
        <label className="flex items-start gap-2.5 text-sm">
          <input id="ins-terms" type="checkbox" className="mt-0.5 size-4 accent-teal" checked={f.acepta_terminos} onChange={(e) => set('acepta_terminos', e.target.checked)} {...describedBy('ins-terms', false, errors['ins-terms'])} />
          <span>
            Acepto los términos de uso y que la Fundación trate estos datos solo para gestionar mi solicitud, según su política de privacidad. <span className="text-muted">(obligatorio)</span>
          </span>
        </label>
        {errors['ins-terms'] && <p id="ins-terms-error" className="text-sm font-semibold text-rose-800">{errors['ins-terms']}</p>}
        <label className="flex items-start gap-2.5 text-sm">
          <input id="ins-synthetic" type="checkbox" className="mt-0.5 size-4 accent-teal" checked={f.acepta_datos_sinteticos} onChange={(e) => set('acepta_datos_sinteticos', e.target.checked)} {...describedBy('ins-synthetic', false, errors['ins-synthetic'])} />
          <span>Entiendo que esta plataforma utiliza exclusivamente datos sintéticos. <span className="text-muted">(obligatorio)</span></span>
        </label>
        {errors['ins-synthetic'] && <p id="ins-synthetic-error" className="text-sm font-semibold text-rose-800">{errors['ins-synthetic']}</p>}
        <p className="text-xs text-muted">El texto legal definitivo de los términos y de la política de privacidad lo facilita la Fundación.</p>
      </Section>

      {serverError && (
        <div ref={feedbackRef} tabIndex={-1} data-application-feedback>
          <Notice tone="warning" live="assertive">{serverError}</Notice>
        </div>
      )}
      <div>
        <Button type="submit" disabled={busy || callsLoading || !!callsError || !target.available || check.status === 'loading'}>
          <Send className="size-4" aria-hidden /> {busy ? 'Enviando…' : 'Enviar candidatura'}
        </Button>
      </div>
    </form>
  )
}
