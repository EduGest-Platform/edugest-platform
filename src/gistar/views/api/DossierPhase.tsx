import { useEffect, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Lock } from 'lucide-react'
import type { NextStep, Phase, PhaseState } from '../../dossierSteps'

const STATE_TEXT: Record<PhaseState, string> = { done: 'Hecho', current: 'Ahora', available: 'Disponible', locked: 'Bloqueado' }
const FRAME: Record<PhaseState, string> = {
  done: 'border-line',
  current: 'border-action-primary ring-2 ring-action-primary/25',
  available: 'border-line',
  locked: 'border-dashed border-line opacity-70',
}

/** Where the dossier is and who acts next. */
export function DossierProgress({ phases, next }: { phases: Phase[]; next: NextStep }) {
  return (
    <div className="grid gap-3">
      <ol className="flex flex-wrap gap-2" aria-label="Fases de la candidatura">
        {phases.map((phase, index) => (
          <li key={phase.id} aria-current={phase.state === 'current' ? 'step' : undefined}
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
              phase.state === 'current' ? 'border-action-primary bg-action-primary text-action-solid-text'
                : phase.state === 'done' ? 'border-line bg-mist text-ink' : 'border-line text-muted'}`}>
            <span aria-hidden>{phase.state === 'done' ? <Check className="size-3.5" /> : index + 1}</span>
            <span>{phase.title}</span>
            <span className="sr-only">: {STATE_TEXT[phase.state]}</span>
          </li>
        ))}
      </ol>
      <div className="rounded-xl border-l-4 border-action-primary bg-mist px-4 py-3">
        <p className="text-sm font-semibold">Siguiente paso: {next.text}</p>
        <p className="text-xs text-muted">Le toca a: {next.who}</p>
      </div>
    </div>
  )
}

/**
 * One foldable phase. Its content stays mounted while folded, so folding never discards what someone was writing.
 * A locked phase shows only why it is locked.
 */
export function DossierPhase({ phase, number, hasDraft = false, children }: {
  phase: Phase
  number: number
  hasDraft?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(phase.state === 'current')
  // When the stage moves on, the new current phase opens by itself and a finished one folds, unless it holds a draft.
  useEffect(() => {
    if (phase.state === 'current') setOpen(true)
    // The interview stays open after saving the attendance: the observations are written right then.
    else if (!hasDraft && phase.id !== 'interview') setOpen(false)
    // hasDraft is read only when the state changes: typing must not fold or unfold anything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase.state])
  const locked = phase.state === 'locked'
  const panelId = `dossier-phase-${phase.id}`
  return (
    <section className={`rounded-2xl border bg-white ${FRAME[phase.state]}`} data-phase={phase.id} data-state={phase.state}>
      <h3>
        <button type="button" disabled={locked} aria-expanded={!locked && open} aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left disabled:cursor-default">
          <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-mist text-xs font-bold">
            {locked ? <Lock className="size-3.5" /> : phase.state === 'done' ? <Check className="size-3.5" /> : number}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-ink">{phase.title}</span>
            {(locked || hasDraft) && (
              <span className="block text-xs text-muted">{locked ? phase.note : 'Tiene texto sin guardar'}</span>
            )}
          </span>
          <span className="rounded-md border border-line px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-muted">
            {STATE_TEXT[phase.state]}
          </span>
          {!locked && <ChevronDown className={`size-4 shrink-0 text-muted ${open ? 'rotate-180' : ''}`} aria-hidden />}
        </button>
      </h3>
      {!locked && (
        <div id={panelId} hidden={!open} className="grid gap-3 border-t border-line px-4 py-4 text-sm">
          {children}
        </div>
      )}
    </section>
  )
}
