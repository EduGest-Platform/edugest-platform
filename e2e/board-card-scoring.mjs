/** KAN-48: an evaluator's unsaved criteria scores in a board card are never lost silently when the card is closed. */
const web = new URL(process.env.WEB_URL ?? 'http://localhost:8443/')
if (web.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(web.hostname) ||
    web.username || web.password || web.pathname !== '/' || web.search || web.hash) {
  throw new Error('Local synthetic HTTP origin required')
}
if (!process.env.GISTAR_DEMO_PASSWORD) throw new Error('Set the synthetic demo password')

const { newBrowser, check, errors, finish, sleep } = await import('./cdp.mjs')
const panel = 'document.querySelector("section[aria-labelledby=\\"scoring-title\\"]")'
const comment = 'Comentario sintético sin guardar'

function requireCheck(label, result) {
  check(label, Boolean(result))
  if (!result) throw new Error(label)
}

try {
  const page = await newBrowser()
  // Count every «discard changes?» question and answer «no» until the journey says otherwise.
  await page.initScript(`window.discardAsked = 0; window.discardAnswer = false
    window.confirm = () => { window.discardAsked++; return window.discardAnswer }`)
  await page.goto(web.href)
  await page.login('seleccion.ia@gistar.example')
  requireCheck('Selection opens the stage board', await page.waitText('Candidaturas', 15000) && await page.nav('Candidaturas') &&
    await page.waitFor(`!!document.querySelector('main [aria-label="Modo de vista"]')`) && await page.click('Tablero', 'document.querySelector(\'main [aria-label="Modo de vista"]\')') &&
    await page.waitFor(`!!document.querySelector('main section[aria-label^="2 ·"] li button')`, 15000))
  requireCheck('An interviewed card opens with the criteria scoring', await page.ev(`(() => {
    const card = document.querySelector('main section[aria-label^="2 ·"] li button'); card.click(); return true })()`) &&
    await page.waitFor(`!!${panel}?.querySelector('input:not([type=radio])')`, 15000))

  requireCheck('The evaluator writes a comment without saving it', await page.ev(`(() => {
    const field = ${panel}.querySelector('input:not([type=radio])')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, ${JSON.stringify(comment)})
    field.dispatchEvent(new Event('input', { bubbles: true })); field.focus(); return true })()`))
  // Let the card hear about the draft before trying to close it, as a person typing would.
  await sleep(600)
  await page.escape()
  requireCheck('Closing asks before discarding the unsaved scores', await page.waitFor('window.discardAsked === 1'))
  requireCheck('Cancelling keeps the card open with the comment', await page.ev(
    `${panel}?.querySelector('input:not([type=radio])')?.value === ${JSON.stringify(comment)}`))

  await page.ev('window.discardAnswer = true')
  await page.escape()
  requireCheck('Accepting the question closes the card', await page.waitFor(`!${panel}`))
  check('No uncaught browser errors', errors.length === 0, errors.join(' | '))
} catch (error) {
  check('Board card scoring journey', false, error.message)
}
finish()
