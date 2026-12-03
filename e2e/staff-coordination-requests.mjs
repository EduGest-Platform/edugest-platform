/** KAN-257: Coordination sees only its own access requests in two synthetic browser sessions. */
const web = new URL(process.env.WEB_URL ?? 'http://localhost:8443/')
const api = new URL(process.env.GISTAR_API ?? 'http://localhost:8000/')
for (const origin of [web, api]) {
  if (origin.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(origin.hostname) ||
      origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('Local synthetic HTTP origins required')
  }
}
const password = process.env.GISTAR_DEMO_PASSWORD
if (!password) throw new Error('Set the synthetic demo password')

const { newBrowser, check, errors, finish } = await import('./cdp.mjs')
const section = 'document.querySelector(\'section[aria-label="Mis solicitudes de acceso"]\')'
const sectionTitle = 'Mis solicitudes de acceso'

function requireCheck(label, result) {
  check(label, Boolean(result))
  if (!result) throw new Error(label)
}

async function openRequests(email, own, other, state) {
  // The demo sign-in picker lists only its built-in accounts, not the disposable fixture users.
  const response = await fetch(new URL('/api/v1/auth/login', api), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  })
  requireCheck('The fixture account authenticates on the local API', response.ok)
  const { access_token: token, me } = await response.json()
  requireCheck('The fixture session is Coordination only', typeof token === 'string' && token.length > 0 &&
    me?.email === email && me.roles?.length === 1 && me.roles[0].role === 'coordinacion')

  const page = await newBrowser()
  await page.initScript(`if (location.origin === ${JSON.stringify(web.origin)}) {
    sessionStorage.setItem('gistar-api-token', ${JSON.stringify(token)})
  }`)
  await page.goto(web.href)
  requireCheck('Coordination can open Settings', await page.waitFor('!!document.querySelector("#header-controls summary")'))
  await page.ev('document.querySelector("#header-controls summary").click()')
  requireCheck('Coordination opens its staff panel', await page.click('Personal'))
  requireCheck('The expected own application row is visible', await page.waitFor('(() => {' +
    'const section = ' + section + '; const rows = section?.querySelectorAll("ul > li");' +
    'return rows?.length === 1 && rows[0].textContent.includes(' + JSON.stringify(own) + ')' +
    ' && rows[0].textContent.includes(' + JSON.stringify(state) + '); })()'))
  requireCheck('The other synthetic request is not visible',
    await page.ev(section + '?.textContent.includes(' + JSON.stringify(sectionTitle) + ')' +
      ' && !' + section + '?.textContent.includes(' + JSON.stringify(other) + ')'))
  await checkReadOnly(page)
  return page
}

async function checkReadOnly(page) {
  requireCheck('Coordination has no review, preview, apply or revoke controls', await page.ev('(() => {' +
    'const dialog = document.querySelector("[role=dialog]");' +
    'return !!dialog && !dialog.querySelector("#staff-queue-state") && ' +
    '![...dialog.querySelectorAll("button")].some(button => /Aprobar solicitud|Rechazar solicitud|Previsualizar aplicación|Confirmar y aplicar permiso|Revocar permiso/.test(button.textContent)); })()'))
}

try {
  const first = await openRequests('coordinacion.kan257.ia@gistar.example', 'COH-IA', 'COH-DATA',
    'Aprobada, pendiente de aplicación')
  await openRequests('coordinacion.kan257.data@gistar.example', 'COH-DATA', 'COH-IA', 'Pendiente de revisión')
  requireCheck('Coordination opens the application status for its own approved request',
    await first.click('Consultar aplicación', section))
  requireCheck('The expanded section shows the own application status',
    await first.waitFor(section + '?.querySelector("li > div")?.textContent.includes("Aprobada, pendiente de aplicación")'))
  await checkReadOnly(first)
  requireCheck('No uncaught browser errors', errors.length === 0)
} catch (error) {
  check('Coordination own access request journey', false, error.message)
} finally {
  finish()
}
