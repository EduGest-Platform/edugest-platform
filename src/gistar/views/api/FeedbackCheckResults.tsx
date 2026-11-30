import type { FormEvent } from 'react'
import type { Schemas } from '../../../shared/api/client'
import { Button, Field, inputCls } from '../../ui'

type CheckResults = Schemas['CheckResults']

/** What the teacher has typed, before it is a valid result. */
export type ResultsDraft = { passed: string; total: string }
export const emptyResultsDraft: ResultsDraft = { passed: '', total: '' }
export const hasTypedResults = (draft: ResultsDraft) => draft.passed !== '' || draft.total !== ''
/** Same limit as the API. */
export const MAX_CHECKS = 10000

const WHOLE_NUMBER = /^\d+$/

export function parseCheckResults(draft: ResultsDraft): CheckResults | null {
  if (!WHOLE_NUMBER.test(draft.passed) || !WHOLE_NUMBER.test(draft.total)) return null
  const passed = Number(draft.passed)
  const total = Number(draft.total)
  return total >= 1 && total <= MAX_CHECKS && passed <= total ? { passed, total } : null
}

/** A feedback version stays usable only while it describes the results the delivery has now. */
export function describesResults(version: Schemas['FeedbackDraftOut']['check_results'], current: CheckResults | null | undefined): boolean {
  return version.passed === current?.passed && version.total === current?.total
}

type Props = {
  current: CheckResults | null | undefined
  draft: ResultsDraft
  disabled: boolean
  /** False once the delivery is reviewed: its results are closed. */
  editable: boolean
  /** True when the delivery changed after these numbers were typed, so they may describe other work. */
  outdated: boolean
  onDiscard: () => void
  onChange: (draft: ResultsDraft) => void
  onSave: (results: CheckResults) => void
}

export function FeedbackCheckResults({ current, draft, disabled, editable, outdated, onDiscard, onChange, onSave }: Props) {
  const results = outdated ? null : parseCheckResults(draft)
  const typed = draft.passed !== '' && draft.total !== ''

  function submit(event: FormEvent) {
    event.preventDefault()
    if (results && editable && !disabled) onSave(results)
  }

  return (
    <section className="grid gap-2 rounded-xl border border-line p-3" aria-label="Resultados de las pruebas">
      <h3 className="font-medium">Resultados de las pruebas</h3>
      <p className="text-sm">
        {current ? `Registrados: ${current.passed} de ${current.total} superadas.`
          : editable ? 'Sin resultados. Regístralos antes de generar un borrador.' : 'Sin resultados.'}
      </p>
      {!editable && <p className="text-sm">La entrega ya está revisada: sus resultados no se pueden cambiar.</p>}
      <p className="text-sm text-muted">Los escribe el equipo docente. EduGest no ejecuta el código de la entrega.</p>
      {outdated && (
        <div role="alert" className="grid gap-2 text-sm">
          <p>La entrega cambió después de escribir estos números. Revisa la entrega nueva antes de registrar resultados.</p>
          <Button type="button" variant="ghost" className="justify-self-start" onClick={onDiscard}>Descartar los números</Button>
        </div>
      )}
      {editable && <form className="grid gap-2" onSubmit={submit}>
        <fieldset className="grid min-w-0 grid-cols-2 gap-2" disabled={disabled || outdated}>
          <Field label="Pruebas superadas" htmlFor="check-results-passed">
            <input id="check-results-passed" className={inputCls} type="number" inputMode="numeric" min={0} max={MAX_CHECKS}
              value={draft.passed} onChange={(event) => onChange({ ...draft, passed: event.target.value })} />
          </Field>
          <Field label="Pruebas en total" htmlFor="check-results-total">
            <input id="check-results-total" className={inputCls} type="number" inputMode="numeric" min={1} max={MAX_CHECKS}
              value={draft.total} onChange={(event) => onChange({ ...draft, total: event.target.value })} />
          </Field>
        </fieldset>
        {typed && !results && !outdated && (
          <p role="alert" className="text-sm">
            Usa números enteros: el total entre 1 y {MAX_CHECKS}, y las superadas sin pasar del total.
          </p>
        )}
        <Button type="submit" variant="ghost" className="justify-self-start" disabled={disabled || !results}>
          {current ? 'Corregir resultados' : 'Registrar resultados'}
        </Button>
      </form>}
    </section>
  )
}
