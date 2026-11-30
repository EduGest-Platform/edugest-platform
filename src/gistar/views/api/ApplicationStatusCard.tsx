import { Check, Circle, CircleDot } from 'lucide-react'
import { STEP_STATE_TEXT, formatStatusDate, type ApplicationStatus, type StatusStep } from '../../applicantStatus'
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
  return (
    <article aria-labelledby={`st-${status.codigo}`} className="grid gap-5 rounded-2xl border border-line bg-white p-5 sm:p-6">
      <div className="grid gap-1">
        <Heading id={`st-${status.codigo}`} className="text-lg font-semibold text-ink">{status.curso}</Heading>
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
          <div><dt className="inline">Código: </dt><dd className="inline font-mono text-ink">{status.codigo}</dd></div>
          <div><dt className="inline">Enviada el </dt><dd className="inline">{formatStatusDate(status.enviada_at)}</dd></div>
          <div><dt className="inline">Última actualización: </dt><dd className="inline">{formatStatusDate(status.actualizada_at)}</dd></div>
        </dl>
      </div>

      <ol aria-label="Pasos de tu solicitud" className="grid gap-3 sm:grid-cols-5 sm:gap-2">
        {status.pasos.map((step) => <Step key={step.id} step={step} />)}
      </ol>

      <Notice live="polite">{status.mensaje}</Notice>
      {status.apoyo && <p className="text-sm text-ink">{status.apoyo}</p>}
      {status.prueba_nivel && (
        <p className="text-sm text-muted">
          <b className="font-semibold text-ink">Prueba de nivel:</b> {levelMessage(status.prueba_nivel)}
        </p>
      )}
      <p className="text-xs text-muted">
        Esta página es solo de consulta. Las decisiones las toma el equipo de la Fundación; si algo no es correcto, escribe al
        equipo de admisión.
      </p>
    </article>
  )
}

function Step({ step }: { step: StatusStep }) {
  const Icon = STEP_ICON[step.estado]
  return (
    <li aria-current={step.estado === 'ahora' ? 'step' : undefined} className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2">
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${STEP_STYLE[step.estado]}`}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="grid text-sm">
        <span className={step.estado === 'pendiente' ? 'text-muted' : 'font-semibold text-ink'}>{step.titulo}</span>
        <span className="text-xs text-muted">{STEP_STATE_TEXT[step.estado]}</span>
      </span>
    </li>
  )
}
