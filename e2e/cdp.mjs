/** Minimal Chrome DevTools Protocol harness (no dependencies). To be replaced by Playwright in F5. */
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const PASSWORD = process.env.GISTAR_DEMO_PASSWORD ?? 'gistar-demo-2026'
const CHROME = process.env.CHROME_BIN ?? 'chromium'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const results = []
export const check = (name, ok, extra = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name}${extra ? ' — ' + extra : ''}`)
}

const PORT = 9300 + Math.floor(Math.random() * 90)
// CI runners can be slow to start Chrome on a cold cache, so give it a generous wait.
const CHROME_START_TIMEOUT_MS = 30_000
const browserProfile = mkdtempSync(join(tmpdir(), 'edugest-e2e-'))
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${browserProfile}`, 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })

// Keep Chrome's last stderr lines so a startup failure explains itself.
let chromeStderr = ''
chrome.stderr.on('data', (chunk) => {
  chromeStderr = (chromeStderr + chunk).slice(-4000)
})
let chromeExit = null
chrome.on('exit', (code, signal) => {
  chromeExit = { code, signal }
})
chrome.on('error', (err) => {
  chromeExit = { error: err.message }
})

async function waitForChrome() {
  const deadline = Date.now() + CHROME_START_TIMEOUT_MS
  while (Date.now() < deadline && !chromeExit) {
    try {
      return await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()
    } catch {
      await sleep(250)
    }
  }
  const reason = chromeExit ? `Chrome exited early (${JSON.stringify(chromeExit)})` : `Chrome did not answer within ${CHROME_START_TIMEOUT_MS / 1000} s`
  console.error(`E2E setup failed: ${reason}. Binary: ${CHROME}, debugging port: ${PORT}.`)
  if (chromeStderr.trim()) console.error(`Last Chrome stderr:
${chromeStderr.trim()}`)
  chrome.kill()
  process.exit(1)
}

const ver = await waitForChrome()
const ws = new WebSocket(ver.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let seq = 0
const pending = new Map()
export const errors = []
ws.addEventListener('message', (m) => {
  const msg = JSON.parse(m.data)
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  }
  if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text)
})
const send = (method, params = {}, sessionId) =>
  new Promise((r) => {
    const id = ++seq
    pending.set(id, r)
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })

/** Isolated browser context = a second browser with its own storage. */
export async function newBrowser({ disableTour = true } = {}) {
  const { result: ctx } = await send('Target.createBrowserContext')
  const { result: t } = await send('Target.createTarget', { url: 'about:blank', browserContextId: ctx.browserContextId })
  const { result: a } = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true })
  const s = a.sessionId
  await send('Runtime.enable', {}, s)
  await send('Page.enable', {}, s)
  // The first-sign-in guided tour would cover the screens these journeys test.
  if (disableTour) {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: "try { localStorage.setItem('edugest.tour.disabled', '1') } catch {}" }, s)
  }
  await send('Page.bringToFront', {}, s)
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, s)).result?.result?.value
  const waitFor = async (expression, timeoutMs = 15000) => {
    const deadline = Date.now() + timeoutMs
    do {
      const value = await ev(expression)
      if (value) return value
      await sleep(100)
    } while (Date.now() < deadline)
    return null
  }
  const pressKey = async (name, virtualKeyCode, text) => {
    const key = { key: name, code: name, windowsVirtualKeyCode: virtualKeyCode }
    await send('Input.dispatchKeyEvent', { ...key, type: text ? 'keyDown' : 'rawKeyDown', text }, s)
    await send('Input.dispatchKeyEvent', { ...key, type: 'keyUp' }, s)
  }
  const page = {
    ev,
    waitFor,
    initScript: async (source) => {
      const result = await send('Page.addScriptToEvaluateOnNewDocument', { source }, s)
      if (result.error) throw new Error(result.error.message)
    },
    blockUrls: async (urls) => {
      const enabled = await send('Network.enable', {}, s)
      if (enabled.error) throw new Error(enabled.error.message)
      const blocked = await send('Network.setBlockedURLs', { urls }, s)
      if (blocked.error) throw new Error(blocked.error.message)
    },
    networkLatency: async (latency) => {
      const result = await send('Network.emulateNetworkConditions', {
        offline: false, latency, downloadThroughput: -1, uploadThroughput: -1,
      }, s)
      if (result.error) throw new Error(result.error.message)
    },
    tab: () => pressKey('Tab', 9),
    enter: () => pressKey('Enter', 13, '\r'),
    escape: () => pressKey('Escape', 27),
    emulateColorScheme: async (scheme) => {
      const result = await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: scheme }],
      }, s)
      if (result.error) throw new Error(result.error.message)
    },
    emulateMotion: async (width, height, reducedMotion) => {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, s)
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }],
      }, s)
    },
    shot: async (file, width = 1280, height = 900) => {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, s)
      await sleep(300)
      const { result } = await send('Page.captureScreenshot', { format: 'png' }, s)
      ;(await import('node:fs')).writeFileSync(file, Buffer.from(result.data, 'base64'))
    },
    goto: async (url) => {
      await send('Page.navigate', { url }, s)
      await sleep(1500)
    },
    reload: async () => {
      const result = await send('Page.reload', {}, s)
      if (result.error) throw new Error(result.error.message)
      await sleep(1500)
    },
    text: () => ev('document.body.innerText'),
    waitText: async (t, ms = 6000) => {
      for (let i = 0; i < ms / 200; i++) {
        if ((await ev('document.body.innerText'))?.includes(t)) return true
        await sleep(200)
      }
      return false
    },
    set: (sel, v) =>
      ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false;
        const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(v)});
        el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); return true })()`),
    click: (text, scope = 'document') =>
      ev(`(() => { const b = [...${scope}.querySelectorAll('button')].find(b => b.textContent.trim().startsWith(${JSON.stringify(text)}) && !b.disabled); if (!b) return false; b.click(); return true })()`),
    nav: (label) => ev(`(() => { const b = [...document.querySelectorAll('nav[aria-label="Navegación principal"] button')].find(b => b.textContent.includes(${JSON.stringify(label)})); if (!b) return false; b.click(); return true })()`),
    hover: async selector => {
      const point = await ev(`(() => {
        const button = document.querySelector(${JSON.stringify(selector)})
        if (!button) return null
        button.scrollIntoView({ block: 'center' })
        const bounds = button.getBoundingClientRect()
        return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
      })()`)
      if (!point) throw new Error(`Could not find ${selector}`)
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point }, s)
      return async () => {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }, s)
      }
    },
    rows: () => ev(`document.querySelectorAll('main tbody tr').length`),
    login: async (email) => {
      // The public area opens on its landing page: sign-in is its own view, split into team and students.
      if (!await waitFor("!!document.querySelector('#lg-email') || !!document.querySelector('nav[aria-label=\"Acceso público\"], nav[aria-label=\"Public access\"]')")) {
        throw new Error('Public area did not load.')
      }
      const profile = email.endsWith('@example.test') ? 'alumnado' : 'equipo'
      if (!await ev(`!!document.querySelector('[data-login-profile="${profile}"][aria-pressed="true"]')`)) {
        await ev(`(() => {
          const url = new URL(location.href)
          url.searchParams.set('vista', 'acceso')
          if (${JSON.stringify(profile)} === 'alumnado') url.searchParams.set('perfil', 'alumnado'); else url.searchParams.delete('perfil')
          history.pushState(null, '', url)
          dispatchEvent(new PopStateEvent('popstate'))
        })()`)
      }
      if (!await waitFor(`!!document.querySelector('#lg-email option[value="${email}"]') && !!document.querySelector('#lg-pass')`)) {
        throw new Error('Synthetic login form did not load.')
      }
      await page.set('#lg-email', email)
      await page.set('#lg-pass', PASSWORD)
      if (!await page.click('Entrar')) throw new Error('Synthetic login could not be submitted.')
      const outcome = await waitFor(`(() => {
        if (document.querySelector('#login-error')) return 'rejected'
        if (document.querySelector('button[aria-label="Cerrar sesión"]')) return 'authenticated'
        return null
      })()`)
      if (outcome !== 'authenticated') {
        throw new Error(outcome === 'rejected' ? 'Synthetic login was rejected.' : 'Synthetic login did not complete.')
      }
    },
  }
  return page
}


export function finish() {
  const failed = results.filter((r) => !r.ok).length
  console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`)
  ws.close()
  chrome.kill()
  process.exit(failed ? 1 : 0)
}
