import { Field, inputCls } from '../ui'

/** Choice that reveals the email field, for synthetic accounts that are not in the fixed list (KAN-49). */
export const OTHER_ACCOUNT = 'other'

export function signInEmail(choice: string, typed: string): string {
  return choice === OTHER_ACCOUNT ? typed.trim() : choice
}

type Props = {
  accounts: readonly (readonly [email: string, spanish: string, english: string])[]
  english: boolean
  choice: string
  typed: string
  onChoice: (choice: string) => void
  onTyped: (email: string) => void
}

export function LoginAccountField({ accounts, english, choice, typed, onChoice, onTyped }: Props) {
  return (
    <>
      <Field label={english ? 'Demo account' : 'Cuenta de demostración'} htmlFor="lg-email">
        <select id="lg-email" className={inputCls} value={choice} onChange={(event) => onChoice(event.target.value)}>
          {accounts.map(([email, spanish, label]) => (
            <option key={email} value={email}>
              {english ? label : spanish} — {email}
            </option>
          ))}
          <option value={OTHER_ACCOUNT}>{english ? 'Another synthetic account…' : 'Otra cuenta sintética…'}</option>
        </select>
      </Field>
      {choice === OTHER_ACCOUNT && (
        <Field label={english ? 'Account email' : 'Correo de la cuenta'} htmlFor="lg-email-other">
          <input id="lg-email-other" type="email" autoComplete="username" className={inputCls} required maxLength={254}
            value={typed} onChange={(event) => onTyped(event.target.value)} />
        </Field>
      )}
    </>
  )
}
