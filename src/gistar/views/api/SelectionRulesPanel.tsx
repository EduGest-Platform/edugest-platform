import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import {
  ACCEPTANCE_DAYS_LIMITS, DEFAULT_ACCEPTANCE_DAYS, QUORUM_LIMITS, describeRules, rulesToSend, type SelectionRules,
} from '../../selectionRules'
import { Button, Field, Notice, inputCls } from '../../ui'
import { adminChange } from './adminRequest'
import { SelectionCriteriaEditor } from './SelectionCriteriaEditor'

/** Shows a call's selection rules; administration can change them. Changes only affect new offers. */
export function SelectionRulesPanel({ callId, canChange }: { callId: string; canChange: boolean }) {
  const [rules, setRules] = useState<SelectionRules>()
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let current = true
    api.GET('/api/v1/calls/{call_id}/selection-policy', { params: { path: { call_id: callId } } })
      .then((result) => {
        if (!current) return
        if (result.data) setRules(result.data)
        else setProblem(problemText(describeApiError(result.response.status, result.error)))
      })
      .catch(() => { if (current) setProblem('No se pudo conectar con el servidor.') })
    return () => { current = false }
  }, [callId])

  return (
    <section className="grid gap-2 rounded-lg bg-mist/60 p-3 text-sm" aria-labelledby={`rules-${callId}`}>
      <h4 id={`rules-${callId}`} className="font-semibold">Reglas de selección</h4>
      {problem && <Notice tone="warning" live="assertive">{problem}</Notice>}
      {!rules && !problem && <p role="status">Cargando…</p>}
      {rules && <p>{describeRules(rules)}</p>}
      {rules && canChange && <RulesForm callId={callId} rules={rules} onSaved={setRules} />}
      {rules && !canChange && <p className="text-xs text-muted">Las cambia Administración.</p>}
      <SelectionCriteriaEditor callId={callId} />
    </section>
  )
}

function RulesForm({ callId, rules, onSaved }: {
  callId: string
  rules: SelectionRules
  onSaved: (rules: SelectionRules) => void
}) {
  const [quorum, setQuorum] = useState(String(rules.selection_quorum))
  const [days, setDays] = useState(String(rules.acceptance_days ?? DEFAULT_ACCEPTANCE_DAYS))
  const [problem, setProblem] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setNotice('')
    const checked = rulesToSend(quorum, days)
    if ('problem' in checked) {
      setProblem(checked.problem)
      return
    }
    setBusy(true)
    setProblem('')
    let saved: SelectionRules | undefined
    const failure = await adminChange(async () => {
      const result = await api.PUT('/api/v1/calls/{call_id}/selection-policy', {
        params: { path: { call_id: callId } }, body: checked.body,
      })
      saved = result.data
      return result
    })
    setBusy(false)
    if (failure || !saved) {
      setProblem(failure ?? 'No se pudieron guardar las reglas.')
      return
    }
    onSaved(saved)
    setNotice('Reglas guardadas. Solo afectan a las ofertas de plaza nuevas.')
  }

  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
      <Field label={`Personas que deben coincidir (${QUORUM_LIMITS.min} a ${QUORUM_LIMITS.max})`} htmlFor={`quorum-${callId}`}>
        <input id={`quorum-${callId}`} type="number" inputMode="numeric" required className={`${inputCls} w-24`}
          min={QUORUM_LIMITS.min} max={QUORUM_LIMITS.max} value={quorum} onChange={(event) => setQuorum(event.target.value)} />
      </Field>
      <Field label={`Días para aceptar la plaza (${ACCEPTANCE_DAYS_LIMITS.min} a ${ACCEPTANCE_DAYS_LIMITS.max})`} htmlFor={`days-${callId}`}>
        <input id={`days-${callId}`} type="number" inputMode="numeric" required className={`${inputCls} w-24`}
          min={ACCEPTANCE_DAYS_LIMITS.min} max={ACCEPTANCE_DAYS_LIMITS.max} value={days} onChange={(event) => setDays(event.target.value)} />
      </Field>
      <Button type="submit" size="sm" disabled={busy}>{busy ? 'Guardando…' : 'Guardar reglas'}</Button>
      {problem && <div className="w-full"><Notice tone="warning" live="assertive">{problem}</Notice></div>}
      {notice && <p role="status" className="w-full text-xs">{notice}</p>}
      <p className="w-full text-xs text-muted">Las decisiones y plazos que ya existen no cambian.</p>
    </form>
  )
}
