import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LoginAccountField, OTHER_ACCOUNT, signInEmail } from '../components/LoginAccountField'

const ACCOUNTS = [['docente@gistar.example', 'Docente', 'Teacher']] as const

const render = (choice: string, english = false) =>
  renderToStaticMarkup(
    <LoginAccountField accounts={ACCOUNTS} english={english} choice={choice} typed="persona@example.test"
      onChoice={() => {}} onTyped={() => {}} />,
  )

describe('choosing the account to sign in with', () => {
  it('keeps the listed accounts and shows no email field for them', () => {
    const html = render('docente@gistar.example')
    expect(html).toContain('Docente — docente@gistar.example')
    expect(html).toContain('Otra cuenta sintética…')
    expect(html).not.toContain('lg-email-other')
  })

  it('asks for the email only when another account is chosen', () => {
    const html = render(OTHER_ACCOUNT)
    expect(html).toContain('id="lg-email-other"')
    expect(html).toContain('type="email"')
    expect(html).toContain('value="persona@example.test"')
  })

  it('has English labels', () => {
    expect(render(OTHER_ACCOUNT, true)).toContain('Another synthetic account…')
  })

  it('sends the listed email, or the typed one without surrounding spaces', () => {
    expect(signInEmail('docente@gistar.example', 'ignored@example.test')).toBe('docente@gistar.example')
    expect(signInEmail(OTHER_ACCOUNT, '  persona@example.test ')).toBe('persona@example.test')
  })
})
