import { useCallback, useEffect, useState } from 'react'
import { FilePlus2 } from 'lucide-react'
import { api } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { readStatusKey, statusKeyHash, type ApplicationStatus } from '../../applicantStatus'
import { Button, Empty, Notice } from '../../ui'
import { useTranslation } from '../../components/AppearanceControls'
import { ApplicationStatusCard } from './ApplicationStatusCard'
import { ApplicationStatusLookup } from './ApplicationStatusLookup'

const INVALID_LINK = ['Este enlace ha caducado o ya no es válido. Pide uno nuevo con tu código y tu correo.',
  'This link has expired or is no longer valid. Ask for a new one with your code and your email.'] as const

type Load<T> = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; value: T }

/** Applications of the signed-in person, each with its read-only status. */
export function OwnApplications({ onApply }: { onApply: () => void }) {
  const t = useTranslation()
  const [load, setLoad] = useState<Load<ApplicationStatus[]>>({ state: 'loading' })

  const fetchAll = useCallback(async () => {
    setLoad({ state: 'loading' })
    const { data: own, error, response } = await api.GET('/api/v1/me/applications')
    if (!own) return setLoad({ state: 'error', message: problemText(describeApiError(response.status, error)) })
    const replies = await Promise.all(own.map((a) => api.GET('/api/v1/me/applications/{application_id}/status', {
      params: { path: { application_id: a.id } },
    })))
    const statuses: ApplicationStatus[] = []
    for (const reply of replies) {
      if (!reply.data) return setLoad({ state: 'error', message: problemText(describeApiError(reply.response.status, reply.error)) })
      statuses.push(reply.data)
    }
    setLoad({ state: 'ready', value: statuses })
  }, [])

  useEffect(() => { void fetchAll() }, [fetchAll])

  if (load.state === 'loading') return <p className="text-sm text-muted" role="status">{t('Cargando tus solicitudes…', 'Loading your applications…')}</p>
  if (load.state === 'error')
    return (
      <div className="grid gap-3">
        <Notice tone="warning" live="assertive">{load.message}</Notice>
        <div><Button variant="ghost" onClick={() => void fetchAll()}>{t('Volver a intentarlo', 'Try again')}</Button></div>
      </div>
    )
  if (!load.value.length)
    return (
      <Empty>
        <span className="grid justify-items-center gap-3">
          {t('Aún no has enviado ninguna solicitud.', 'You have not sent any application yet.')}
          <Button onClick={onApply}><FilePlus2 className="size-4" aria-hidden /> {t('Solicitar plaza', 'Apply for a course')}</Button>
        </span>
      </Empty>
    )
  return (
    <section aria-label={t('Tus solicitudes', 'Your applications')} className="grid gap-4">
      {load.value.map((status) => <ApplicationStatusCard key={status.codigo} status={status} />)}
      <div><Button variant="ghost" onClick={onApply}><FilePlus2 className="size-4" aria-hidden /> {t('Solicitar plaza en otra formación', 'Apply for another course')}</Button></div>
    </section>
  )
}

/** Opens the status with the key in the address fragment, or asks for code + email to get a new link. */
export function PrivateLinkStatus() {
  const t = useTranslation()
  const [key, setKey] = useState(() => readStatusKey(window.location.hash))
  const [load, setLoad] = useState<Load<ApplicationStatus> | null>(null)

  useEffect(() => {
    const follow = () => setKey(readStatusKey(window.location.hash))
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])

  useEffect(() => {
    if (!key) return setLoad(null)
    let current = true
    setLoad({ state: 'loading' })
    void api.POST('/api/v1/public/application-status/view', { body: { clave: key } }).then(({ data, error, response }) => {
      if (!current) return
      if (data) return setLoad({ state: 'ready', value: data })
      const message = response.status === 410 ? t(...INVALID_LINK) : problemText(describeApiError(response.status, error))
      setLoad({ state: 'error', message })
    })
    return () => { current = false }
  }, [key])

  function openKey(next: string) {
    window.location.hash = statusKeyHash(next)
  }

  if (load?.state === 'loading') return <p className="text-sm text-muted" role="status">{t('Cargando el estado de tu solicitud…', 'Loading your application status…')}</p>
  if (load?.state === 'ready')
    return (
      <div className="grid gap-3">
        <ApplicationStatusCard status={load.value} />
        <p className="text-xs text-muted">{t('El enlace es personal y caduca en 24 horas. No lo compartas.', 'The link is personal and expires in 24 hours. Do not share it.')}</p>
      </div>
    )
  return (
    <section aria-labelledby="st-lookup" className="grid gap-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h2 id="st-lookup" className="text-lg font-semibold text-ink">{t('Consultar mi solicitud', 'Check my application')}</h2>
      {load?.state === 'error' && <Notice tone="warning" live="assertive">{load.message}</Notice>}
      <ApplicationStatusLookup onOpenKey={openKey} />
    </section>
  )
}
