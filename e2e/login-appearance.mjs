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

async function checkAccountAfterHistoryNavigation() {
  const historyPage = await newBrowser()
  await historyPage.initScript(`(() => {
    const fetchOriginal = window.fetch.bind(window)
    window.submittedEmails = []
    window.fetch = async (input, init) => {
      const request = new Request(input, init)
      if (request.method !== 'POST' || new URL(request.url).pathname !== '/api/v1/auth/login') {
        return fetchOriginal(request)
      }
      window.submittedEmails.push((await request.json()).email)
      return Response.json({ detail: 'Synthetic sign-in rejected.' }, { status: 401 })
    }
  })()`)
  await historyPage.goto(new URL('?vista=acceso', web).href)
  requireCheck('Student sign-in can be selected from Team sign-in', await historyPage.waitFor(
    "document.querySelector('[data-login-profile=equipo]')?.getAttribute('aria-pressed') === 'true'",
  ) && await historyPage.click('Estudiantes y aspirantes'))
  for (const [direction, profile, expectedEmail, count] of [
    ['back', 'equipo', 'admin@gistar.example', 1],
    ['forward', 'alumnado', 'coder-01@example.test', 2],
  ]) {
    await historyPage.ev(`history.${direction}()`)
    requireCheck(`Browser ${direction} restores the visible profile and its account`, await historyPage.waitFor(`
      document.querySelector('[data-login-profile=${profile}]')?.getAttribute('aria-pressed') === 'true' &&
      document.querySelector('#lg-email')?.value === ${JSON.stringify(expectedEmail)}
    `))
    requireCheck(`Sign-in after browser ${direction} submits the displayed account`,
      await historyPage.set('#lg-pass', 'synthetic-password') &&
      await historyPage.waitFor("document.querySelector('form button[type=submit]')?.disabled === false") &&
      await historyPage.click('Entrar', 'document.querySelector("form")') &&
      await historyPage.waitFor(`window.submittedEmails.length === ${count} &&
        window.submittedEmails.at(-1) === document.querySelector('#lg-email').value`))
  }
}

async function checkSignOutDuringDemoSwitch() {
  const demoPage = await newBrowser()
  const targetId = '00000000-0000-4000-8000-000000000357'
  await demoPage.initScript(`(() => {
    const fetchOriginal = window.fetch.bind(window)
    const lateToken = 'local-synthetic-demo-switch'
    window.demoSwitchRevoked = false
    window.fetch = (input, init) => {
      const request = new Request(input, init)
      const path = new URL(request.url).pathname
      if (path === '/api/v1/auth/demo-accounts') {
        return Promise.resolve(Response.json({ enabled: true, items: [{
          user_id: ${JSON.stringify(targetId)}, display_name: 'Synthetic learner', email: 'learner@example.test',
          roles: [], is_person: true,
        }] }))
      }
      if (path === '/api/v1/auth/demo-switch') {
        return new Promise(resolve => {
          window.completeDemoSwitch = () => resolve(Response.json({
            access_token: lateToken,
            me: { id: ${JSON.stringify(targetId)}, person_id: ${JSON.stringify(targetId)},
              display_name: 'Synthetic learner', roles: [], enrollments: [], application_ids: [] },
          }))
        })
      }
      if (path === '/api/v1/auth/logout' && request.headers.get('Authorization') === 'Bearer ' + lateToken) {
        window.demoSwitchRevoked = true
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return fetchOriginal(request)
    }
  })()`)
  await demoPage.goto(web.href)
  await demoPage.login('docente@gistar.example')
  await demoPage.waitFor("!!document.querySelector('#demo-account')")
  await demoPage.set('#demo-account', targetId)
  requireCheck('The demo switch waits for a response', await demoPage.waitFor("typeof window.completeDemoSwitch === 'function'"))
  await demoPage.ev("document.querySelector('[aria-label=\"Cerrar sesión\"]').click()")
  requireCheck('Sign-out clears the session while the switch is pending', await demoPage.waitFor(
    "!!document.querySelector('#lg-pass') && !sessionStorage.getItem('gistar-api-token')",
  ))
  await demoPage.ev('window.completeDemoSwitch()')
  requireCheck('A stale switch is revoked and the browser stays signed out', await demoPage.waitFor(
    "window.demoSwitchRevoked && !!document.querySelector('#lg-pass') && !sessionStorage.getItem('gistar-api-token') && !sessionStorage.getItem('edugest-demo-origin')",
  ))
}

async function checkGuidedTourFocus() {
  const tour = await newBrowser({ disableTour: false })
  await tour.emulateMotion(390, 844, true)
  await tour.goto(web.href)
  await tour.login('docente@gistar.example')
  requireCheck('The first sign-in opens the guide and focuses its title',
    await tour.waitFor("document.activeElement?.id === 'tour-title'"))
  await tour.escape()
  requireCheck('Escape after automatic opening focuses the main content',
    await tour.waitFor("!document.getElementById('tour-title') && document.activeElement?.tagName === 'MAIN'"))

  const trigger = 'button[aria-label="Ver la guía"]'
  requireCheck('The mobile replay button can receive focus', await tour.ev(`(() => {
    const button = document.querySelector(${JSON.stringify(trigger)})
    button?.focus()
    return !!button && document.activeElement === button
  })()`))
  await tour.enter()
  requireCheck('Enter opens the guide from the mobile help button',
    await tour.waitFor("document.activeElement?.id === 'tour-title'"))
  requireCheck('The first guide step advances from the welcome screen',
    await tour.click('Empezar', "document.querySelector('[aria-labelledby=tour-title]')"))
  let helpShown = false
  for (let step = 0; step < 30 && !helpShown; step++) {
    helpShown = await tour.ev("document.getElementById('tour-title')?.textContent === '¿Necesitas ayuda?'")
    if (!helpShown && !await tour.click('Siguiente', "document.querySelector('[aria-labelledby=tour-title]')")) break
  }
  requireCheck('The guide includes the help step on mobile', helpShown)
  await tour.escape()
  requireCheck('Escape returns focus to the same mobile replay button',
    await tour.waitFor(`!document.getElementById('tour-title') && document.activeElement?.matches(${JSON.stringify(trigger)})`))
}

async function checkSidebarFocus() {
  await page.emulateMotion(1200, 560, true)
  await page.tab()
  requireCheck('The first desktop menu item has room for its focus outline', await page.ev(`(() => {
    // Menu, account actions and help share one scroll area on desktop.
    const menu = document.querySelector('aside [data-testid="sidebar-scroll"]')
    const first = menu.querySelector('nav button')
    menu.scrollTop = 0
    first.focus()
    const style = getComputedStyle(first)
    return first.matches(':focus-visible') && first.getBoundingClientRect().top - menu.getBoundingClientRect().top
      >= parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
  })()`))
  requireCheck('Sign out and the manual link scroll into view in the same sidebar area', await page.ev(`(() => {
    const menu = document.querySelector('aside [data-testid="sidebar-scroll"]')
    const signOut = menu.querySelector('.sign-out-navy')
    const manual = menu.querySelector('footer a[href$="user-manual.html"]')
    menu.scrollTop = menu.scrollHeight
    const box = menu.getBoundingClientRect()
    const inside = (el) => el.getBoundingClientRect().top >= box.top && el.getBoundingClientRect().bottom <= box.bottom
    return inside(signOut) && inside(manual) && signOut.getBoundingClientRect().top < manual.getBoundingClientRect().top
  })()`))

  for (const [width, height, location] of [[1200, 560, 'footer'], [390, 844, '[data-tour="help"]']]) {
    await page.emulateMotion(width, height, true)
    requireCheck(`The ${width}px layout exposes one focusable manual link`, await page.ev(`(() => {
      const links = [...document.querySelectorAll('aside a[href$="user-manual.html"]')]
        .filter(link => link.getClientRects().length > 0)
      const link = links[0]
      link?.focus()
      return links.length === 1 && !!link.closest(${JSON.stringify(location)}) &&
        link.matches(':focus-visible') && document.activeElement === link && link.target === '_blank'
    })()`))
  }
}

try {
  await page.emulateMotion(360, 844, false)
  await page.emulateColorScheme('dark')
  // Sign-in is its own view of the public area; the bare address opens the landing page.
  await page.goto(new URL('?vista=acceso', web).href)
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
  const mainNavigation = `document.querySelector('nav[aria-label="Main navigation"]')`
  requireCheck('Teacher analytics renders its content in English',
    await page.click('Analytics', mainNavigation) && await page.waitText('Academic overview') &&
    await page.waitText('Apply date range') && await page.waitText('Competencies'))
  requireCheck('Attendance labels switch with the authenticated language',
    await page.click('Attendance', mainNavigation) && await page.waitText('Record or correct attendance') &&
    await page.waitText('Observed status') &&
    await page.click('ES') && await page.waitText('Registrar o corregir asistencia') &&
    await page.click('EN') && await page.waitText('Record or correct attendance'))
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
  await checkSignOutDuringDemoSwitch()
  await checkAccountAfterHistoryNavigation()
  await checkGuidedTourFocus()
  await checkSidebarFocus()
  requireCheck('No uncaught browser errors', errors.length === 0)
} catch (error) {
  check('Public sign-in appearance', false, error.message)
} finally {
  finish()
}
