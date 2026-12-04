import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DemoAccountSwitcherView } from '../views/api/DemoAccountSwitcher'
import { accountLabel, type DemoAccount } from '../../shared/api/demoSwitch'

const staff: DemoAccount = { user_id: 'a', display_name: 'Laura', email: 'laura@gistar.example', roles: ['captacion', 'seleccion'], is_person: false }
const person: DemoAccount = { user_id: 'b', display_name: 'Alex Sintético', email: 'alex@example.test', roles: [], is_person: true }

const render = (over: { currentId?: string; originName?: string | null; accounts?: DemoAccount[]; error?: string } = {}) =>
  renderToStaticMarkup(
    <DemoAccountSwitcherView english={false} accounts={over.accounts ?? [staff, person]} currentId={over.currentId ?? 'a'}
      originName={over.originName ?? null} busy={false} error={over.error ?? ''} onChoose={() => {}} onBack={() => {}} />,
  )

describe('demo account switcher', () => {
  it('shows a short name without the demo tag, keeping the program that tells accounts apart', () => {
    const named = (display_name: string, over: Partial<DemoAccount> = {}) => accountLabel({ ...staff, display_name, ...over })
    expect(named('Administración demo')).toBe('Administración')
    expect(named('Captación IA (demo)')).toBe('Captación IA')
    expect(named('Docente demo')).toBe('Docente')
    expect(accountLabel(staff)).toBe('Laura')
    expect(accountLabel(person)).toBe('Alex Sintético')
    expect(named('demo')).toBe('Captación + Selección')
    expect(named('Demo', { roles: [], is_person: true })).toBe('Persona')
  })

  it('is labelled as a demo control', () => {
    expect(render()).toContain('Demo · cambiar de cuenta')
  })

  it('offers the way back only after a switch', () => {
    expect(render()).not.toContain('Volver a')
    expect(render({ originName: 'Administración demo' })).toContain('Volver a Administración demo')
  })

  it('does not pretend the current account is one of the options when it is not listed', () => {
    expect(render({ currentId: 'zz' })).toContain('Elige una cuenta…')
  })

  it('announces why a switch failed', () => {
    expect(render({ error: 'No se puede cambiar a esa cuenta.' })).toContain('role="alert"')
  })
})
