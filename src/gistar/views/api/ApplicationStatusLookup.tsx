import { useRef, useState, type FormEvent } from 'react'
import { KeyRound, Search } from 'lucide-react'
import { api } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { validateLookup, type LookupErrors } from '../../applicantStatus'
import { Button, Notice, inputCls } from '../../ui'

type Sent = { message: string; demoKey: string | null }

/**
 * Code + email form. The server answers the same whether or not they match, so this page never says which one is
 * wrong. Until email sending exists (KAN-277), the local demo shows the private link on screen, clearly labelled.
 */
export function ApplicationStatusLookup({ onOpenKey }: { onOpenKey: (key: string) => void }) {
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<LookupErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<Sent | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const found = validateLookup(code, email)
    setErrors(found)
    setServerError(null)
    const first = Object.keys(found)[0]
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
      return
    }
    setBusy(true)
    const { data, error, response } = await api.POST('/api/v1/public/application-status/requests', {
      body: { codigo: code.trim(), email: email.trim() },
    })
    setBusy(false)
    if (error || !data) {
      setServerError(problemText(describeApiError(response.status, error)))
      return
    }
    setSent({ message: data.mensaje, demoKey: data.clave_demo ?? null })
  }

  if (sent)
    return (
      <div className="grid gap-4">
        <Notice live="polite">{sent.message}</Notice>
        {sent.demoKey && (
          <div className="grid gap-3 rounded-xl border border-dashed border-[#c9a24a] bg-[#fff8e6] p-4">
            <p className="text-sm text-[#5c4410]">
              <b className="font-semibold">Solo en la demo local:</b> todavía no enviamos correos, así que te mostramos aquí el
              enlace que recibirías. En el entorno real solo llega a tu correo.
            </p>
            <div>
              <Button onClick={() => onOpenKey(sent.demoKey!)}>
                <KeyRound className="size-4" aria-hidden /> Abrir el enlace de mi solicitud
              </Button>
            </div>
          </div>
        )}
        <div>
          <Button variant="ghost" onClick={() => setSent(null)}>Probar con otro código</Button>
        </div>
      </div>
    )

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-4">
      <p className="text-sm text-muted">
        Escribe el código que recibiste al enviar la solicitud y el correo que usaste. Te enviaremos un enlace privado para ver
        su estado.
      </p>
      <LookupField id="st-code" label="Código de la solicitud" error={errors['st-code']} hint="Por ejemplo: IA27A-0042">
        <input id="st-code" className={`${inputCls} font-mono uppercase`} autoComplete="off" value={code}
          aria-invalid={!!errors['st-code']} aria-describedby={errors['st-code'] ? 'st-code-error st-code-hint' : 'st-code-hint'}
          onChange={(e) => setCode(e.target.value)} />
      </LookupField>
      <LookupField id="st-email" label="Correo electrónico" error={errors['st-email']}>
        <input id="st-email" type="email" className={inputCls} autoComplete="email" value={email}
          aria-invalid={!!errors['st-email']} aria-describedby={errors['st-email'] ? 'st-email-error' : undefined}
          onChange={(e) => setEmail(e.target.value)} />
      </LookupField>
      {serverError && <Notice tone="warning" live="assertive">{serverError}</Notice>}
      <div>
        <Button type="submit" disabled={busy}>
          <Search className="size-4" aria-hidden /> {busy ? 'Enviando…' : 'Consultar mi solicitud'}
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
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label} <span className="font-normal text-muted">(obligatorio)</span></label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm font-medium text-[#8a2a10]">{error}</p>}
    </div>
  )
}
