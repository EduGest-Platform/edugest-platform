import { check, finish, newBrowser } from './cdp.mjs'

const web = new URL(process.env.WEB_URL ?? 'http://localhost:8443/')
web.searchParams.set('vista', 'estado')
const firstKey = 'a'.repeat(43)
const secondKey = 'b'.repeat(43)
const page = await newBrowser()
const responseState = (selector) => page.waitFor(`!!document.querySelector('${selector}')`)
const retry = () => page.click('Volver a intentarlo')

function installMock({ signedIn, firstKey }) {
  const fetchOriginal = window.fetch.bind(window)
  const json = (data) => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })
  const status = (codigo) => ({
    codigo, curso: 'Synthetic course', enviada_at: '2026-11-30T12:00:00Z',
    actualizada_at: '2026-11-30T12:00:00Z', etapa: 'enviada', pasos: [], mensaje: 'Synthetic status',
  })
  window.statusReads = { lists: 0, details: 0, keys: [], stopped: false, hold: false, issue: 0 }
  const state = window.statusReads
  if (signedIn) sessionStorage.setItem('gistar-api-token', 'synthetic-browser-session')
  window.fetch = async (input, options) => {
    const request = new Request(input, options)
    const path = new URL(request.url).pathname
    if (path === '/api/v1/auth/me') {
      return json({ id: 'synthetic-user', person_id: 'synthetic-person', display_name: 'Synthetic applicant', roles: [], enrollments: [] })
    }
    if (path === '/api/v1/me/applications' || path.endsWith('/status') || path.endsWith('/application-status/view')) {
      // Ignore requests aborted by React's development-only effect replay.
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (request.signal.aborted) throw request.signal.reason
    }
    if (path === '/api/v1/me/applications') {
      if (++state.lists === 1) throw new TypeError('Synthetic network failure')
      return json([{ id: 'synthetic-application' }])
    }
    if (path === '/api/v1/me/applications/synthetic-application/status') {
      if (++state.details === 1) throw new TypeError('Synthetic network failure')
      return json(status('SYNTH-OWN'))
    }
    if (path === '/api/v1/public/application-status/requests') state.issue++
    if (path === '/api/v1/public/application-status/view') {
      const { clave } = await request.json()
      state.keys.push(clave)
      if (state.keys.length === 1) throw new TypeError('Synthetic network failure')
      if (state.hold && clave === firstKey) {
        return new Promise((resolve) => {
          request.signal.addEventListener('abort', () => { state.stopped = true }, { once: true })
          state.release = () => resolve(json(status('STALE-RESULT')))
        })
      }
      return json(status(clave === firstKey ? 'SYNTH-LINK' : 'SYNTH-NEW'))
    }
    return fetchOriginal(input, options)
  }
}

try {
  await page.initScript(`(${installMock})(${JSON.stringify({ signedIn: true, firstKey })})`)
  await page.goto(web.href)
  check('Initial application read failure shows an accessible alert', await responseState('[role=alert]') &&
    !(await page.ev(`document.body.textContent.includes('Cargando tus solicitudes')`)))
  check('Retry after initial failure reaches the per-application read', await retry() &&
    await page.waitFor(`window.statusReads.details === 1 && !!document.querySelector('[role=alert]')`))
  check('Retry after per-application failure shows the status', await retry() && await page.waitText('SYNTH-OWN'))

  const linkPage = await newBrowser()
  await linkPage.initScript(`(${installMock})(${JSON.stringify({ signedIn: false, firstKey })})`)
  web.hash = `clave=${firstKey}`
  await linkPage.goto(web.href)
  check('Private link failure exits loading and exposes retry', await linkPage.waitFor(`!!document.querySelector('[role=alert]') &&
    !document.body.textContent.includes('Cargando el estado')`))
  check('Retry reads the original link without issuing a new one', await linkPage.click('Volver a intentarlo') &&
    await linkPage.waitText('SYNTH-LINK') &&
    await linkPage.ev(`window.statusReads.keys.length === 2 && new Set(window.statusReads.keys).size === 1 && window.statusReads.issue === 0`))

  await linkPage.ev(`window.statusReads.hold = true; window.location.hash = ''`)
  await linkPage.waitFor(`!!document.querySelector('#st-code')`)
  await linkPage.ev(`window.location.hash = 'clave=${firstKey}'`)
  await linkPage.waitFor(`typeof window.statusReads.release === 'function'`)
  await linkPage.ev(`window.location.hash = 'clave=${secondKey}'`)
  check('Changing the key cancels the previous request', await linkPage.waitFor(`window.statusReads.stopped`) &&
    await linkPage.waitText('SYNTH-NEW'))
  await linkPage.ev(`window.statusReads.release()`)
  check('Previous status cannot overwrite the new key result', await linkPage.waitText('SYNTH-NEW') &&
    await linkPage.ev(`!document.body.textContent.includes('STALE-RESULT')`))
} catch (error) {
  check('Applicant status recovery journey', false, error.message)
}
finish()
