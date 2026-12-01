import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CircleCheck, Send } from 'lucide-react'
import { api, type Schemas } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { useApiSession } from '../../../shared/api/session'
import { useLanguage, useTranslation } from '../../components/AppearanceControls'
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
  const t = useTranslation()
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-ink">
        {label} <span className="font-normal text-muted">{required ? t('(obligatorio)', '(required)') : t('(opcional)', '(optional)')}</span>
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
/**
 * After an application without an account, the local demo asks for the private status link straight away, so the
 * applicant can follow it from the thank-you message. Outside the demo the API gives no link (email delivery is pending).
 */
async function demoStatusKey(codigo: string, email: string): Promise<string | null> {
  try {
    const { data } = await api.POST('/api/v1/public/application-status/requests', { body: { codigo, email } })
    return data?.clave_demo ?? null
  } catch {
    return null
  }
}

/** Public application form (KAN-42). `onViewApplications` opens the read-only status page, with the private key if there is one. */
export function InscriptionForm({ onViewApplications, initialCallId }: { onViewApplications?: (statusKey?: string) => void; initialCallId?: string }) {
  const language = useLanguage()
  const t = useTranslation()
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
  const [statusKey, setStatusKey] = useState<string | null>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)
  const countries = useMemo(() => countryOptions(language), [language])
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
    if (tried) setErrors(validateApplicationForm({ ...f, call_id: callId }, questionIds, answers, t))
    // questionIds is derived from `check`; recomputing on `check` covers it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tried, f, answers, callId, check, t])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || callsLoading || callsError || !target.available) return
    const found = validateApplicationForm({ ...f, call_id: callId }, questionIds, answers, t)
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
      setStatusKey(me ? null : await demoStatusKey(data.codigo, f.email.trim()))
      setReceipt(data)
      await refresh()
    } catch {
      setServerError(t('No se pudo confirmar el envío. Comprueba tu conexión e inténtalo de nuevo.', 'We could not confirm the submission. Check your connection and try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (receipt)
    return (
      <div lang={language} className="grid gap-3">
        <div ref={feedbackRef} tabIndex={-1} data-application-feedback className="grid gap-2">
          <Notice live="polite">
            <CircleCheck className="mr-1 inline size-4 align-[-3px] text-teal-700" aria-hidden />
            <b>{t('¡Gracias por tu solicitud!', 'Thank you for applying!')}</b>{' '}
            {t('Candidatura recibida con el código', 'Application received with code')} <b className="font-mono">{receipt.codigo}</b>. {t('Guárdalo para consultar tu estado.', 'Keep it to check your status.')}
          </Notice>
          {receipt.prueba_nivel && <p className="text-sm">{levelMessage(receipt.prueba_nivel, t)}</p>}
          {me ? (
            <p className="text-sm">{t('Puedes seguir el estado de tu solicitud cuando quieras desde tu cuenta.', 'You can follow your application status at any time from your account.')}</p>
          ) : statusKey ? (
            <p className="text-sm">
              {t('Puedes seguir el estado de tu solicitud con el enlace de abajo. Es personal y caduca en 24 horas.',
                'You can follow your application status with the link below. It is personal and expires in 24 hours.')}{' '}
              <span className="text-muted">{t('Demo local: todavía no enviamos correos, por eso te lo damos aquí.', 'Local demo: we do not send emails yet, so we give it to you here.')}</span>
            </p>
          ) : (
            <p className="text-sm text-muted">{t('El envío del enlace de seguimiento por correo todavía no está disponible. Guarda tu código.',
              'Emailing the follow-up link is not available yet. Keep your code.')}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {onViewApplications && (me || statusKey) && (
            <Button onClick={() => onViewApplications(statusKey ?? undefined)}>{t('Ver el estado de mi solicitud', 'See my application status')}</Button>
          )}
          <Button variant="ghost" onClick={() => { setReceipt(null); setStatusKey(null); setAnswers({}); setErrors({}); setTried(false); setF({ ...fresh(), call_id: f.call_id }) }}>
            {t('Enviar otra candidatura', 'Send another application')}
          </Button>
        </div>
      </div>
    )

  const count = Object.keys(errors).length

  return (
    <form lang={language} onSubmit={submit} noValidate className="grid gap-5">
      <p className="text-sm text-muted">{t('Tardarás unos 10 minutos. Los campos marcados como obligatorios son necesarios para enviar la solicitud.', 'It takes about 10 minutes. Fields marked as required are needed to send the application.')}</p>
      {count > 0 && (
        <Notice tone="warning" live="assertive">
          {t(`Revisa ${count === 1 ? 'un campo' : `${count} campos`} del formulario. Te indicamos debajo de cada uno qué falta.`,
            `Check ${count === 1 ? 'one field' : `${count} fields`} in the form. Each one says below what is missing.`)}
        </Notice>
      )}

      <Section step={1} title={t('La formación', 'The course')} hint={t('Elige el curso de Somos F5 al que quieres apuntarte.', 'Choose the Somos F5 course you want to apply for.')}>
        <Question id="ins-call" label={t('Formación', 'Course')} required error={errors['ins-call']}>
          <select id="ins-call" className={inputCls} value={callId} onChange={(e) => set('call_id', e.target.value)}
            disabled={callsLoading || !calls.length || !!initialCallId} {...describedBy('ins-call', false, errors['ins-call'])}>
            {!callId && <option value="">{t('Elige una formación', 'Choose a course')}</option>}
            {calls.map((c) => <option key={c.id} value={c.id}>{c.nombre} · {c.plazas} {t('plazas', 'places')}</option>)}
          </select>
        </Question>
        {callsLoading && <Notice live="polite">{t('Cargando convocatorias…', 'Loading intakes…')}</Notice>}
        {callsError && (
          <div className="grid justify-items-start gap-2">
            <Notice tone="warning" live="assertive"><span lang="es">{callsError}</span></Notice>
            <Button type="button" variant="ghost" onClick={retryCalls}>{t('Volver a cargar convocatorias', 'Reload intakes')}</Button>
          </div>
        )}
        {!callsLoading && !callsError && !calls.length && <Notice live="polite">{t('No hay convocatorias abiertas.', 'There are no open intakes.')}</Notice>}
        {initialCallId && !callsLoading && !callsError && !target.available && (
          <Notice tone="warning" live="assertive">{t('Esta formación ya no admite solicitudes. Vuelve al catálogo para elegir otra.', 'This course is no longer accepting applications. Go back to the catalogue to choose another.')}</Notice>
        )}
      </Section>

      <Section step={2} title={t('Tus datos personales', 'About you')} hint={t('Este entorno es de pruebas: usa solo datos inventados.', 'This is a test environment: use made-up data only.')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Question id="ins-name" label={t('Nombre y apellidos', 'Full name')} required error={errors['ins-name']}>
            <input id="ins-name" className={inputCls} autoComplete="name" maxLength={120} value={f.nombre} onChange={(e) => set('nombre', e.target.value)} {...describedBy('ins-name', false, errors['ins-name'])} />
          </Question>
          <Question id="ins-email" label={t('Correo de demostración', 'Demo email')} required hint={t('Usa un dominio de prueba, por ejemplo @example.test', 'Use a test domain, for example @example.test')} error={errors['ins-email']}>
            <input id="ins-email" type="email" autoComplete="email" className={inputCls} value={f.email} onChange={(e) => set('email', e.target.value)} {...describedBy('ins-email', true, errors['ins-email'])} />
          </Question>
          <Question id="ins-phone" label={t('Teléfono', 'Phone')} required hint={t('Con prefijo internacional, por ejemplo +34 600 000 000', 'With the country code, for example +34 600 000 000')} error={errors['ins-phone']}>
            <input id="ins-phone" type="tel" autoComplete="tel" className={inputCls} value={f.telefono} onChange={(e) => set('telefono', e.target.value)} {...describedBy('ins-phone', true, errors['ins-phone'])} />
          </Question>
          <Question id="ins-year" label={t('Año de nacimiento', 'Year of birth')} required hint={t('Solo el año. La edad mínima de cada curso la revisa una persona.', 'Only the year. A person checks the minimum age of each course.')} error={errors['ins-year']}>
            <select id="ins-year" className={inputCls} value={f.anio_nacimiento} onChange={(e) => set('anio_nacimiento', e.target.value)} {...describedBy('ins-year', true, errors['ins-year'])}>
              <option value="">{t('Elige un año', 'Choose a year')}</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </Question>
          <Question id="ins-nationality" label={t('Nacionalidad', 'Nationality')} required error={errors['ins-nationality']}>
            <select id="ins-nationality" className={inputCls} value={f.nacionalidad} onChange={(e) => set('nacionalidad', e.target.value)} {...describedBy('ins-nationality', false, errors['ins-nationality'])}>
              <option value="">{t('Elige un país', 'Choose a country')}</option>
              {countries.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </Question>
          <Question id="ins-birth-country" label={t('País de nacimiento', 'Country of birth')} required error={errors['ins-birth-country']}>
            <select id="ins-birth-country" className={inputCls} value={f.pais_nacimiento} onChange={(e) => set('pais_nacimiento', e.target.value)} {...describedBy('ins-birth-country', false, errors['ins-birth-country'])}>
              <option value="">{t('Elige un país', 'Choose a country')}</option>
              {countries.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </Question>
          <Question id="ins-gender" label={t('Género', 'Gender')} required error={errors['ins-gender']}>
            <select id="ins-gender" className={inputCls} value={f.genero} onChange={(e) => set('genero', e.target.value as ApplicationFormState['genero'])} {...describedBy('ins-gender', false, errors['ins-gender'])}>
              <option value="">{t('Elige una opción', 'Choose an option')}</option>
              {GENDER_OPTIONS.map((g) => <option key={g.id} value={g.id}>{t(g.label, g.en)}</option>)}
            </select>
          </Question>
        </div>
        <p className="text-xs text-muted">{t('Nacionalidad, país de nacimiento y género solo se usan para estadísticas agregadas. Nunca para valorar ni descartar.', 'Nationality, country of birth and gender are only used for aggregated statistics. Never to assess or rule anyone out.')}</p>
      </Section>

      <Section step={3} title={t('Dónde vives', 'Where you live')}>
        <Question id="ins-province" label={t('Provincia', 'Province')} required error={errors['ins-province']}>
          <select id="ins-province" className={inputCls} value={f.provincia} onChange={(e) => set('provincia', e.target.value)} {...describedBy('ins-province', false, errors['ins-province'])}>
            <option value="">{t('Elige tu provincia', 'Choose your province')}</option>
            {PROVINCES.map((p) => <option key={p} value={p}>{p === 'Fuera de España' ? t(p, 'Outside Spain') : p}</option>)}
          </select>
        </Question>
      </Section>

      <Section step={4} title={t('Tu solicitud', 'Your application')}>
        <Question id="ins-mot" label={t('¿Por qué quieres hacer esta formación?', 'Why do you want to take this course?')} required error={errors['ins-mot']}>
          <textarea id="ins-mot" className={`${inputCls} min-h-24`} maxLength={2000} value={f.motivacion} onChange={(e) => set('motivacion', e.target.value)} {...describedBy('ins-mot', false, errors['ins-mot'])} />
        </Question>
        <Question id="ins-exp" label={t('¿Tienes experiencia en programación?', 'Do you have programming experience?')} hint={t('Cuéntalo con tus palabras. No escribas datos de salud ni otros datos sensibles.', 'Tell us in your own words. Do not write health or other sensitive data.')}>
          <textarea id="ins-exp" className={`${inputCls} min-h-20`} maxLength={1500} value={f.experiencia_programacion} onChange={(e) => set('experiencia_programacion', e.target.value)} {...describedBy('ins-exp', true)} />
        </Question>
        <div className="grid gap-4 sm:grid-cols-2">
          <Question id="ins-av" label={t('Horario preferido', 'Preferred schedule')} required>
            <select id="ins-av" className={inputCls} value={f.disponibilidad} onChange={(e) => set('disponibilidad', e.target.value as ApplicationFormState['disponibilidad'])}>
              <option value="Mañana">{t('Mañana', 'Morning')}</option>
              <option value="Tarde">{t('Tarde', 'Afternoon')}</option>
              <option value="Flexible">{t('Flexible', 'Flexible')}</option>
            </select>
          </Question>
          <Question id="ins-hours" label={t('Horas por semana', 'Hours per week')} required hint={t('Las que puedes dedicar a la formación.', 'The time you can give to the course.')} error={errors['ins-hours']}>
            <input id="ins-hours" type="number" inputMode="numeric" min={1} max={60} className={inputCls} value={f.horas_semanales} onChange={(e) => set('horas_semanales', e.target.value)} {...describedBy('ins-hours', true, errors['ins-hours'])} />
          </Question>
          <Question id="ins-computer" label={t('Acceso a ordenador', 'Access to a computer')}>
            <select id="ins-computer" className={inputCls} value={f.acceso_ordenador} onChange={(e) => set('acceso_ordenador', e.target.value as ApplicationFormState['acceso_ordenador'])}>
              <option value="">{t('Prefiero no responder', 'I prefer not to answer')}</option>
              {COMPUTER_OPTIONS.map((o) => <option key={o.id} value={o.id}>{t(o.label, o.en)}</option>)}
            </select>
          </Question>
        </div>
      </Section>

      <Section step={5} title={t('Tu situación', 'Your situation')} hint={t('Nos ayuda a ofrecerte apoyo. Nunca sirve para descartar a nadie.', 'It helps us offer you support. It never rules anyone out.')}>
        <div id="ins-situation-group" tabIndex={-1} role="group" aria-labelledby="ins-situation-label" {...describedBy('ins-situation', false, errors['ins-situation'])} className="grid gap-2 sm:grid-cols-2">
          <p id="ins-situation-label" className="text-[13px] font-semibold text-ink sm:col-span-2">{t('Marca las que te correspondan', 'Tick the ones that apply to you')} <span className="font-normal text-muted">{t('(obligatorio, al menos una)', '(required, at least one)')}</span></p>
          {SITUATION_OPTIONS.map((o) => (
            <label key={o.id} className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-teal" checked={f.situacion.includes(o.id)} onChange={(e) => set('situacion', toggleSituation(f.situacion, o.id, e.target.checked))} />
              {t(o.label, o.en)}
            </label>
          ))}
        </div>
        {errors['ins-situation'] && <p id="ins-situation-error" className="text-sm font-semibold text-rose-800">{errors['ins-situation']}</p>}
      </Section>

      <Section step={6} title={t('Prueba de nivel', 'Level check')}>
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

      <Section step={7} title={t('Condiciones', 'Terms')}>
        <label className="flex items-start gap-2.5 text-sm">
          <input id="ins-terms" type="checkbox" className="mt-0.5 size-4 accent-teal" checked={f.acepta_terminos} onChange={(e) => set('acepta_terminos', e.target.checked)} {...describedBy('ins-terms', false, errors['ins-terms'])} />
          <span>
            {t('Acepto los términos de uso y que la Fundación trate estos datos solo para gestionar mi solicitud, según su política de privacidad.', 'I accept the terms of use and that the Foundation processes this data only to manage my application, under its privacy policy.')} <span className="text-muted">{t('(obligatorio)', '(required)')}</span>
          </span>
        </label>
        {errors['ins-terms'] && <p id="ins-terms-error" className="text-sm font-semibold text-rose-800">{errors['ins-terms']}</p>}
        <label className="flex items-start gap-2.5 text-sm">
          <input id="ins-synthetic" type="checkbox" className="mt-0.5 size-4 accent-teal" checked={f.acepta_datos_sinteticos} onChange={(e) => set('acepta_datos_sinteticos', e.target.checked)} {...describedBy('ins-synthetic', false, errors['ins-synthetic'])} />
          <span>{t('Entiendo que esta plataforma utiliza exclusivamente datos sintéticos.', 'I understand that this platform uses synthetic data only.')} <span className="text-muted">{t('(obligatorio)', '(required)')}</span></span>
        </label>
        {errors['ins-synthetic'] && <p id="ins-synthetic-error" className="text-sm font-semibold text-rose-800">{errors['ins-synthetic']}</p>}
        <p className="text-xs text-muted">{t('El texto legal definitivo de los términos y de la política de privacidad lo facilita la Fundación.', 'The Foundation provides the final legal text of the terms and the privacy policy.')}</p>
      </Section>

      {serverError && (
        <div ref={feedbackRef} tabIndex={-1} data-application-feedback>
          <Notice tone="warning" live="assertive">{serverError}</Notice>
        </div>
      )}
      <div>
        <Button type="submit" disabled={busy || callsLoading || !!callsError || !target.available || check.status === 'loading'}>
          <Send className="size-4" aria-hidden /> {busy ? t('Enviando…', 'Submitting…') : t('Enviar candidatura', 'Submit application')}
        </Button>
      </div>
    </form>
  )
}
