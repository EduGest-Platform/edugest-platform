import { useRef, useState, type FormEvent } from 'react'
import { KeyRound, Search } from 'lucide-react'
import { api } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { validateLookup, type LookupErrors } from '../../applicantStatus'
import { Button, Notice, inputCls } from '../../ui'
import { useTranslation } from '../../components/AppearanceControls'

type Sent = { message: string; demoKey: string | null }

/**
 * Code + email form. The server answers the same whether or not they match, so this page never says which one is
 * wrong. Until email sending exists (KAN-277), the local demo shows the private link on screen, clearly labelled.
 */
export function ApplicationStatusLookup({ onOpenKey }: { onOpenKey: (key: string) => void }) {
  const t = useTranslation()
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<LookupErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<Sent | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const found = validateLookup(code, email, t)
    setErrors(found)
    setServerError(null)
    const first = Object.keys(found)[0]
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
      return
    }
    setBusy(true)
    try {
      const { data, error, response } = await api.POST('/api/v1/public/application-status/requests', {
        body: { codigo: code.trim(), email: email.trim() },
      })
      if (error || !data) {
        setServerError(problemText(describeApiError(response.status, error)))
        return
      }
      setSent({ message: data.mensaje, demoKey: data.clave_demo ?? null })
    } catch {
      setServerError(t('No se pudo conectar. Comprueba tu conexión e inténtalo de nuevo.',
        'Could not connect. Check your connection and try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (sent)
    return (
      <div className="grid gap-4">
        <Notice live="polite"><span lang="es">{sent.message}</span></Notice>
        {sent.demoKey && (
          <div className="grid gap-3 rounded-xl border border-dashed border-warning-line bg-warning-surface p-4">
            <p className="text-sm text-warning-text">
              <b className="font-semibold">{t('Solo en la demo local:', 'Local demo only:')}</b>{' '}
              {t('el enlace se muestra aquí. El envío por correo todavía no está habilitado.',
                'the link is shown here. Email delivery is not enabled yet.')}
            </p>
            <div>
              <Button onClick={() => onOpenKey(sent.demoKey!)}>
                <KeyRound className="size-4" aria-hidden /> {t('Abrir el enlace de mi solicitud', 'Open my application link')}
              </Button>
            </div>
          </div>
        )}
        <div>
          <Button variant="ghost" onClick={() => setSent(null)}>{t('Probar con otro código', 'Try another code')}</Button>
        </div>
      </div>
    )

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-4">
      <p className="text-sm text-muted">
        {t('Escribe el código que recibiste al enviar la solicitud y el correo que usaste. La demo local permite abrir un enlace privado. El envío por correo todavía no está disponible.',
          'Write the code you got when you sent the application and the email you used. The local demo lets you open a private link. Email delivery is not available yet.')}
      </p>
      <LookupField id="st-code" label={t('Código de la solicitud', 'Application code')} error={errors['st-code']} hint={t('Por ejemplo: IA27A-0042', 'For example: IA27A-0042')}>
        <input id="st-code" className={`${inputCls} font-mono uppercase`} autoComplete="off" value={code}
          aria-invalid={!!errors['st-code']} aria-describedby={errors['st-code'] ? 'st-code-error st-code-hint' : 'st-code-hint'}
          onChange={(e) => setCode(e.target.value)} />
      </LookupField>
      <LookupField id="st-email" label={t('Correo electrónico', 'Email')} error={errors['st-email']}>
        <input id="st-email" type="email" className={inputCls} autoComplete="email" value={email}
          aria-invalid={!!errors['st-email']} aria-describedby={errors['st-email'] ? 'st-email-error' : undefined}
          onChange={(e) => setEmail(e.target.value)} />
      </LookupField>
      {serverError && <Notice tone="warning" live="assertive">{serverError}</Notice>}
      <div>
        <Button type="submit" disabled={busy}>
          <Search className="size-4" aria-hidden /> {busy ? t('Enviando…', 'Sending…') : t('Consultar mi solicitud', 'Check my application')}
        </Button>
      </div>
    </form>
  )
}

function LookupField({ id, label, hint, error, children }: {
  id: string
  label: string
  hint?: string
  error?: string
  children: React.ReactNode
}) {
  const t = useTranslation()
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label} <span className="font-normal text-muted">{t('(obligatorio)', '(required)')}</span></label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm font-medium text-warning-text">{error}</p>}
    </div>
  )
}
