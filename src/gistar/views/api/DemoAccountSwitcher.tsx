import { useEffect, useState } from 'react'
import { tokenStore } from '../../../shared/api/client'
import { useApiSession } from '../../../shared/api/session'
import { accountLabel, loadDemoAccounts, originStore, type DemoAccount } from '../../../shared/api/demoSwitch'
import { Button, inputCls } from '../../ui'

/** Header control of the demo. It only appears when the server allows the starting account to switch. */
export function DemoAccountSwitcher({ english, canLeave }: { english: boolean; canLeave: () => boolean }) {
  const { me, switchAccount, switchBack } = useApiSession()
  const [accounts, setAccounts] = useState<DemoAccount[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const origin = originStore.get()

  useEffect(() => {
    let current = true
    const token = originStore.get()?.token ?? tokenStore.get()
    if (token) void loadDemoAccounts(token).then((items) => { if (current) setAccounts(items) })
    return () => { current = false }
  }, [me?.id])

  async function choose(userId: string) {
    if (!userId || !canLeave()) return
    setBusy(true)
    setError('')
    const problem = await switchAccount(userId)
    setBusy(false)
    if (problem) setError(problem)
  }

  if (!accounts.length && !origin) return null
  return (
    <DemoAccountSwitcherView english={english} accounts={accounts} currentId={me?.id ?? ''} originName={origin?.name ?? null}
      busy={busy} error={error} onChoose={choose} onBack={() => { if (canLeave()) void switchBack() }} />
  )
}

type ViewProps = {
  english: boolean
  accounts: DemoAccount[]
  currentId: string
  originName: string | null
  busy: boolean
  error: string
  onChoose: (userId: string) => void
  onBack: () => void
}

export function DemoAccountSwitcherView({ english, accounts, currentId, originName, busy, error, onChoose, onBack }: ViewProps) {
  const listed = accounts.some((account) => account.user_id === currentId)
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-line px-2 py-1" lang={english ? 'en' : 'es'}>
      {accounts.length > 0 && (
        <>
          <label htmlFor="demo-account" className="whitespace-nowrap text-xs font-semibold text-muted">
            {english ? 'Demo · switch account' : 'Demo · cambiar de cuenta'}
          </label>
          <select id="demo-account" className={`${inputCls} w-auto max-w-72 py-1.5`} disabled={busy}
            value={listed ? currentId : ''} onChange={(event) => onChoose(event.target.value)}>
            {!listed && <option value="">{english ? 'Choose an account…' : 'Elige una cuenta…'}</option>}
            {accounts.map((account) => <option key={account.user_id} value={account.user_id}>{accountLabel(account)}</option>)}
          </select>
        </>
      )}
      {originName && (
        <Button size="sm" variant="ghost" disabled={busy} onClick={onBack}>
          {english ? `Back to ${originName}` : `Volver a ${originName}`}
        </Button>
      )}
      {error && <span role="alert" className="text-xs">{error}</span>}
    </div>
  )
}
