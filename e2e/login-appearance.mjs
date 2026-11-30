/** KAN-281: change appearance before login and preserve it across the session boundary. */
import { check, errors, finish, newBrowser } from './cdp.mjs'

const web = new URL(process.env.WEB_URL ?? 'http://localhost:8443/')
const password = process.env.GISTAR_DEMO_PASSWORD
if (web.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(web.hostname) ||
    web.username || web.password || web.pathname !== '/' || web.search || web.hash || !password) {
  throw new Error('Use a local synthetic web service and the demo password')
}
const page = await newBrowser()
function requireCheck(label, ok) {
  check(label, Boolean(ok))
  if (!ok) throw new Error(label)
}

try {
  await page.emulateMotion(360, 844, false)
  await page.emulateColorScheme('dark')
  await page.goto(web.href)
  requireCheck('The public login exposes appearance preferences', await page.waitText('Iniciar sesión') &&
    await page.click('EN') && await page.waitText('Demo account') && await page.waitText('Password'))
  requireCheck('Public sign-in starts light even with the OS in dark mode',
    await page.ev("matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme === 'light'"))
  const toggleTheme = () => page.ev(`document.querySelector('button[aria-label="Night mode"]')?.click()`)
  await toggleTheme()
  requireCheck('Night mode is available from the public header',
    await page.ev("document.documentElement.dataset.theme === 'dark'"))
  await page.reload()
  requireCheck('Reload preserves English and starts light again', await page.waitText('Demo account') &&
    await page.ev(`(() => {
      const field = document.getElementById('lg-pass')
      return document.documentElement.lang === 'es' && document.documentElement.dataset.theme === 'light' &&
        field?.closest('[lang]')?.lang === 'en' && !!document.querySelector('nav[aria-label="Public access"]')
    })()`))
  requireCheck('The selected language reaches the catalogue heading and filters',
    await page.click('Browse courses', "document.querySelector('nav[aria-label=\"Public access\"]')") &&
    await page.waitText('Available courses') && await page.waitText('Intake status'))
  requireCheck('Public application form also switches to English',
    await page.click('Apply for a course') && await page.waitText('Demo email') && await page.waitText('Submit application'))
  await toggleTheme()
  requireCheck('The translated form submits with unchanged synthetic credentials',
    await page.click('Sign in', "document.querySelector('nav[aria-label=\"Public access\"]')") &&
    await page.set('#lg-email', 'docente@gistar.example') && await page.set('#lg-pass', password) &&
    await page.click('Sign in', 'document.querySelector("form")'))
  requireCheck('The authenticated layout inherits both preferences', await page.waitText('Teacher dashboard') &&
    await page.ev(`document.documentElement.dataset.theme === 'dark' &&
      !!document.querySelector('nav[aria-label="Main navigation"]')`))
  await page.ev("document.querySelector('[aria-label=\"Sign out\"]').click()")
  requireCheck('Signing out preserves language and theme', await page.waitText('Demo account') &&
    await page.ev("document.documentElement.dataset.theme === 'dark'"))
  requireCheck('Coordination dashboard and its cards switch to English',
    await page.set('#lg-email', 'coordinacion@gistar.example') && await page.set('#lg-pass', password) &&
    await page.click('Sign in', 'document.querySelector("form")') &&
    await page.waitText('Admissions dashboard') && await page.waitText('Places offered') &&
    await page.waitText('Manual application entry'))
  const selectedIntake = await page.ev("document.querySelector('#coordination-call')?.value")
  requireCheck('Language changes preserve the selected intake and dark theme',
    await page.click('ES') && await page.waitText('Seguimiento de convocatorias') &&
    await page.ev(`document.querySelector('#coordination-call')?.value === ${JSON.stringify(selectedIntake)} &&
      document.documentElement.dataset.theme === 'dark'`))
  requireCheck('No uncaught browser errors', errors.length === 0)
} catch (error) {
  check('Public sign-in appearance', false, error.message)
} finally {
  finish()
}
