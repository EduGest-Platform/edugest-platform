/** KAN-174: record an absence, book a second interview and reschedule a group day. */
import { readFileSync } from 'node:fs'
import { check, errors, finish, newBrowser, sleep } from './cdp.mjs'

const web = new URL(process.env.WEB_URL ?? 'http://localhost:8443/')
const api = new URL(process.env.GISTAR_API ?? 'http://localhost:8000')
for (const url of [web, api]) {
  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Local synthetic HTTP origins required')
  }
}
if (!process.env.GISTAR_DEMO_PASSWORD || !process.argv[2]) {
  throw new Error('Set the synthetic demo password and pass the interview fixture file')
}

const fixture = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const panel = 'document.querySelector(\'section[aria-label="Citaciones de selección"]\')'
const crm = 'document.querySelector(\'section[aria-labelledby="crm-history-heading"]\')'
const path = '/api/v1/applications/' + fixture.id
const selector = 'seleccion.ia@gistar.example'

function requireCheck(label, result) {
  check(label, Boolean(result))
  if (!result) throw new Error(label)
}

async function waitFor(page, expression) {
  for (let i = 0; i < 50; i++) {
    const result = await page.ev(expression)
    if (result) return result
    await sleep(200)
  }
  return false
}

function futureLocalDate(hours) {
  const date = new Date(Date.now() + hours * 3600 * 1000)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function tomorrowInMadrid() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())
  const tomorrow = new Date(today + 'T00:00:00Z')
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
  return tomorrow
}

async function openDossier(page) {
  await page.goto(web.href)
  requireCheck('The sign-in form is ready', await page.waitText('Iniciar sesión'))
  await page.login(selector)
  requireCheck('Selection opens the application inbox', await page.waitText('Candidaturas') && await page.nav('Candidaturas'))
  requireCheck('Find the dedicated synthetic dossier', await page.waitText('Expedientes') &&
    await page.set('#application-search', fixture.code) &&
    await waitFor(page, `document.querySelector('main tbody')?.textContent.includes(${JSON.stringify(fixture.code)})`))
  requireCheck('Open the fixture interview panel', await page.ev(`(() => {
    const row = [...document.querySelectorAll('main tbody tr')].find(row => row.textContent.includes(${JSON.stringify(fixture.code)}))
    row?.querySelector('button')?.click()
    return !!row
  })()`) && await waitFor(page, `!!${panel}`))
}

try {
  const page = await newBrowser()
  await openDossier(page)
  requireCheck('The past individual interview is available for a result',
    await page.waitText('Entrevista individual · Programada') && await page.click('Registrar resultado', panel))
  requireCheck('A scheduled interview does not offer an absence follow-up', !(await page.waitText('Ir al registro de contacto', 200)))
  requireCheck('An absence hides assessment fields and is saved',
    await page.set('#selection-appointment-outcome', 'no_show') &&
    await page.ev("!document.querySelector('#selection-appointment-assessment')") &&
    await page.click('Guardar resultado', panel) && await page.waitText('Ausencia registrada'))
  const eventSummary = '[aria-label="Resumen del evento"]'
  const eventType = '[aria-label="Tipo de evento"]'
  const contactSummary = 'Contacto sintético tras ausencia a la entrevista.'
  requireCheck('The absence follow-up opens the existing contact editor',
    await page.set(eventType, 'nota') && await page.click('Ir al registro de contacto', panel) &&
    await page.ev(`document.activeElement?.matches(${JSON.stringify(eventSummary)}) &&
      document.querySelector(${JSON.stringify(eventType)})?.value === 'contacto'`))
  requireCheck('Reopening the contact editor preserves the draft',
    await page.set(eventSummary, contactSummary) && await page.click('Ir al registro de contacto', panel) &&
    await page.ev(`document.activeElement?.value === ${JSON.stringify(contactSummary)}`))
  // KAN-272 / KAN-45: save the three CRM fields using the real browser and API.
  const nextAction = 'Confirmar asistencia a la sesión informativa'
  const deadline = tomorrowInMadrid()
  const deadlineInput = deadline.toISOString().slice(0, 10)
  const deadlineLabel = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'UTC' }).format(deadline)
  const owner = await waitFor(page, `(() => {
    const option = [...document.querySelectorAll('#next-action-owner option')].find(item => item.value && !item.disabled)
    return option ? { id: option.value, label: option.textContent.trim() } : false
  })()`)
  requireCheck('A responsible person is offered for this dossier', owner?.id && owner?.label)
  requireCheck('Fill the contact next action, responsible person and deadline',
    await page.set('#next-action-text', nextAction) &&
    await page.set('#next-action-owner', owner.id) &&
    await page.set('#next-action-due', deadlineInput))
  requireCheck('The contact is recorded only after explicit submission',
    await page.ev(`!${crm}?.querySelector('ol')?.textContent.includes(${JSON.stringify(contactSummary)})`) &&
    await page.click('Registrar en el historial', crm) &&
    await waitFor(page, `${crm}?.querySelector('ol')?.textContent.includes(${JSON.stringify(contactSummary)})`))
  requireCheck('The second opportunity is an individual interview',
    await page.click('Agendar segunda oportunidad', panel) && await page.waitText('Nueva fecha para la cita') &&
    await page.ev(`${panel}.querySelector('fieldset').textContent.includes('Entrevista individual') &&
      !document.querySelector('#selection-appointment-kind')`))

  requireCheck('Booking the second interview retains the previous appointment',
    await page.set('#selection-appointment-time', futureLocalDate(48)) &&
    await page.click('Guardar cita', panel) && await page.waitText('Cita anterior:'))

  const another = await newBrowser()
  await openDossier(another)
  requireCheck('The second browser sees both persisted interview records',
    await another.waitText('Ausencia registrada') && await another.waitText('Entrevista individual · Programada'))
  requireCheck('The second browser sees the recorded contact in CRM', await another.waitText(contactSummary))

  const actionDetails = [nextAction, `Responsable: ${owner.label}`, `Plazo: ${deadlineLabel}`]
  requireCheck('The reopened dossier shows the saved action details in its latest-action summary',
    await waitFor(another, `(() => {
      const row = [...(${crm})?.querySelectorAll('p') ?? []].find(p =>
        p.querySelector('b')?.textContent === 'Última próxima acción registrada:')
      return !!row && ${JSON.stringify(actionDetails)}.every(detail => row.textContent.includes(detail))
    })()`))
  requireCheck('The saved contact includes the same action, owner and deadline in CRM history',
    await waitFor(another, `(() => {
      const rows = [...(${crm})?.querySelectorAll('ol li') ?? []].filter(row =>
        row.textContent.includes(${JSON.stringify(contactSummary)}))
      return rows.length === 1 && ${JSON.stringify(actionDetails)}.every(detail => rows[0].textContent.includes(detail))
    })()`))
  requireCheck('The reopened interview history offers no duplicate second opportunity',
    await another.ev(`(() => {
      const history = ${panel}
      return history.textContent.includes('Cita anterior:') &&
        !Array.from(history.querySelectorAll('button')).some(button =>
          button.textContent.trim() === 'Agendar segunda oportunidad')
    })()`))

  requireCheck('Selection retains its human decision boundary', await another.ev(`(async () => {
    const token = sessionStorage.getItem('gistar-api-token')
    const headers = { Authorization: 'Bearer ' + token }
    const base = ${JSON.stringify(new URL(path, api).href)}
    const [dossier, appointments] = await Promise.all([
      fetch(base, { headers }), fetch(base + '/selection-appointments', { headers }),
    ])
    if (!dossier.ok || !appointments.ok) return false
    const { items } = await appointments.json()
    const missed = items.find(item => item.state === 'no_show')
    const booked = items.find(item => item.state === 'scheduled')
    return (await dossier.json()).stage === 'convocada' && items.length === 2 &&
      items.every(item => item.kind === 'individual_interview') && !!missed && booked?.previous_id === missed.id
  })()`))
  requireCheck('Selection can book a group day alongside the individual interview',
    await another.click('Agendar cita', panel) && await another.set('#selection-appointment-kind', 'group_day') &&
    await another.set('#selection-appointment-time', futureLocalDate(72)) &&
    await another.click('Guardar cita', panel) && await another.waitText('Jornada de selección · Programada'))
  const group = `Array.from(${panel}.querySelectorAll('li')).find(item =>
    item.textContent.includes('Jornada de selección · Programada'))`
  requireCheck('Rescheduling the group day preserves its kind',
    await another.click('Reprogramar cita', `(${group})`) && await another.waitText('Nueva fecha para la cita') &&
    await another.ev(`${panel}.querySelector('fieldset').textContent.includes('Jornada de selección') &&
      !document.querySelector('#selection-appointment-kind')`))
  requireCheck('The group day shows its previous appointment after saving',
    await another.set('#selection-appointment-time', futureLocalDate(96)) &&
    await another.click('Guardar cita', panel) &&
    await waitFor(another, `(${group})?.textContent.includes('Cita anterior:')`))
  requireCheck('The persisted replacement keeps group and individual histories separate', await another.ev(`(async () => {
    const headers = { Authorization: 'Bearer ' + sessionStorage.getItem('gistar-api-token') }
    const response = await fetch(${JSON.stringify(new URL(path + '/selection-appointments', api).href)}, { headers })
    if (!response.ok) return false
    const { items } = await response.json()
    const previous = items.find(item => item.kind === 'group_day' && item.state === 'rescheduled')
    const replacement = items.find(item => item.kind === 'group_day' && item.state === 'scheduled')
    return items.length === 4 && !!previous && replacement?.previous_id === previous.id &&
      items.some(item => item.kind === 'individual_interview' && item.state === 'scheduled')
  })()`))
  // KAN-52: exercise the real board filters with the action just persisted above.
  const reviewer = await newBrowser()
  await reviewer.goto(web.href)
  await reviewer.login('admin@gistar.example')
  requireCheck('Administration opens the board view', await reviewer.waitText('Candidaturas') &&
    await reviewer.nav('Candidaturas') &&
    await waitFor(reviewer, '!!document.querySelector(\'[role=group][aria-label="Modo de vista"]\')') &&
    await reviewer.click('Tablero', 'document.querySelector(\'[role=group][aria-label="Modo de vista"]\')'))
  const cardList = 'main section[aria-label] > ul > li > button'
  const containsFixture = 'Array.from(document.querySelectorAll(' + JSON.stringify(cardList) +
    ')).some(card => card.textContent.includes(' + JSON.stringify(fixture.code) + '))'
  const ownerTag = 'Responsable: ' + owner.label
  requireCheck('The fixture has a persisted responsible person on the board',
    await waitFor(reviewer, 'Array.from(document.querySelectorAll(' + JSON.stringify(cardList) +
      ')).some(card => card.textContent.includes(' + JSON.stringify(fixture.code) +
      ') && card.textContent.includes(' + JSON.stringify(ownerTag) + '))'))
  const otherCall = await reviewer.ev('Array.from(document.querySelector("#board-call").options)' +
    '.find(option => option.value && option.value !== "CONV-IA-2027A")?.value')
  requireCheck('A different intake filters out the fixture',
    otherCall && await reviewer.set('#board-call', otherCall) && await waitFor(reviewer, '!(' + containsFixture + ')'))
  requireCheck('An incompatible stage filters out the fixture',
    await reviewer.set('#board-call', 'CONV-IA-2027A') && await waitFor(reviewer, containsFixture) &&
    await reviewer.set('#board-column', 'aspirantes') && await waitFor(reviewer, '!(' + containsFixture + ')'))
  requireCheck('The unfiltered owner list includes a card without the fixture owner',
    await reviewer.set('#board-column', 'entrevistados') &&
    await waitFor(reviewer, 'Array.from(document.querySelectorAll(' + JSON.stringify(cardList) +
      ')).some(card => !card.textContent.includes(' + JSON.stringify(ownerTag) + '))'))
  requireCheck('Intake, stage and responsible person combine on visible cards',
    await reviewer.set('#board-owner', owner.label) &&
    await waitFor(reviewer, '(' + containsFixture + ') && (() => {' +
      'const cards = [...document.querySelectorAll(' + JSON.stringify(cardList) + ')];' +
      'return cards.length > 0 && cards.every(card => card.textContent.includes(' + JSON.stringify(ownerTag) +
      ') && card.closest("section").getAttribute("aria-label") === "2 · Entrevistados"); })()'))
  requireCheck('Clearing filters restores all three controls',
    await reviewer.click('Quitar filtros', 'document.querySelector(\'[role=search][aria-label="Filtrar el tablero"]\')') &&
    await waitFor(reviewer, '(' + containsFixture + ') && ["#board-call","#board-column","#board-owner"]' +
      '.every(selector => document.querySelector(selector)?.value === "")'))

  requireCheck('No uncaught browser errors', errors.length === 0)
} catch (error) {
  check('Individual interview browser journey', false, error.message)
} finally {
  finish()
}
