import { Check, Circle, CircleDot } from 'lucide-react'
import { STEP_STATE_TEXT, STEP_TITLE_EN, formatStatusDate, type ApplicationStatus, type StatusStep } from '../../applicantStatus'
import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { levelMessage } from '../../applicationForm'
import { Notice } from '../../ui'

const STEP_ICON = { hecho: Check, ahora: CircleDot, pendiente: Circle } as const
const STEP_STYLE = {
  hecho: 'bg-teal-700 text-white',
  ahora: 'bg-navy text-white',
  pendiente: 'border border-line bg-white text-muted',
} as const

/** Read-only view of one application: the steps, the public message and the orientative test level. */
export function ApplicationStatusCard({ status, headingLevel = 2 }: { status: ApplicationStatus; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const language = useLanguage()
  const t = useTranslation()
  return (
    <article aria-labelledby={`st-${status.codigo}`} className="grid gap-5 rounded-2xl border border-line bg-white p-5 sm:p-6">
      <div className="grid gap-1">
        <Heading id={`st-${status.codigo}`} lang="es" className="text-lg font-semibold text-ink">{status.curso}</Heading>
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
          <div><dt className="inline">{t('Código: ', 'Code: ')}</dt><dd className="inline font-mono text-ink">{status.codigo}</dd></div>
          <div><dt className="inline">{t('Enviada el ', 'Sent on ')}</dt><dd className="inline">{formatStatusDate(status.enviada_at, language)}</dd></div>
          <div><dt className="inline">{t('Última actualización: ', 'Last update: ')}</dt><dd className="inline">{formatStatusDate(status.actualizada_at, language)}</dd></div>
        </dl>
      </div>

      <ol aria-label={t('Pasos de tu solicitud', 'Steps of your application')} className="grid gap-3 sm:grid-cols-5 sm:gap-2">
        {status.pasos.map((step) => <Step key={step.id} step={step} />)}
      </ol>

      <Notice live="polite"><span lang="es">{status.mensaje}</span></Notice>
      {status.apoyo && <p lang="es" className="text-sm text-ink">{status.apoyo}</p>}
      {status.prueba_nivel && (
        <p className="text-sm text-muted">
          <b className="font-semibold text-ink">{t('Prueba de nivel:', 'Level check:')}</b> {levelMessage(status.prueba_nivel, t)}
        </p>
      )}
      <p className="text-xs text-muted">
        {t('Esta página es solo de consulta. Las decisiones las toma el equipo de la Fundación; si algo no es correcto, escribe al equipo de admisión.',
          'This page is read-only. The Foundation team makes the decisions; if something is wrong, write to the admissions team.')}
      </p>
    </article>
  )
}

function Step({ step }: { step: StatusStep }) {
  const language = useLanguage()
  const Icon = STEP_ICON[step.estado]
  return (
    <li aria-current={step.estado === 'ahora' ? 'step' : undefined} className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2">
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${STEP_STYLE[step.estado]}`}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="grid text-sm">
        <span className={step.estado === 'pendiente' ? 'text-muted' : 'font-semibold text-ink'}>{language === 'en' ? STEP_TITLE_EN[step.id] : step.titulo}</span>
        <span className="text-xs text-muted">{STEP_STATE_TEXT[step.estado][language]}</span>
      </span>
    </li>
  )
}
