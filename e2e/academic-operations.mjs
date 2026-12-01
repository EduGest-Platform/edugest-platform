/** KAN-284 UI transport regression with synthetic browser responses, NOT a database/RBAC certification. */
import { check, finish, newBrowser } from './cdp.mjs'

const web = new URL(process.env.WEB_URL ?? 'http://localhost:8898/')
if (web.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(web.hostname)) throw new Error('Local synthetic frontend required')
const page = await newBrowser()
function requireCheck(label, ok) { check(label, !!ok); if (!ok) throw new Error(label) }
await page.initScript(`(() => {
  window.academicUiErrors = []
  window.addEventListener('error', event => window.academicUiErrors.push(event.message))
  window.addEventListener('unhandledrejection', event => window.academicUiErrors.push(String(event.reason)))
  sessionStorage.setItem('gistar-api-token', 'synthetic-ui-fixture')
  window.confirm = () => true
  const original = window.fetch.bind(window)
  const fixture = window.academicFixture = { assignments: [], creates: 0, reviews: [], withdrawals: 0, departure: null, reviewed: false }
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  window.fetch = async (input, init) => {
    const request = new Request(input, init)
    const path = new URL(request.url).pathname
    if (!path.startsWith('/api/v1/')) return original(request)
    const method = request.method
    if (path === '/api/v1/auth/me') return json({ id:'synthetic-teacher', display_name:'Docente sintético', email:'teacher@example.test', person_id:null,
      roles:[{role:'docente',scope_type:'cohort',scope_id:'COH-IA'}],enrollments:[],application_ids:[] })
    if (path === '/api/v1/cohorts') return json([{id:'COH-IA',nombre:'Cohorte sintética',program_id:'IA',inicio:'2026-11-01',fin:'2027-07-01',timezone:'Europe/Madrid',can_record_attendance:true}])
    if (path.endsWith('/competency-roster')) {
      if (!fixture.rosterReleased) {
        fixture.rosterPending ??= new Promise(resolve => {
          fixture.releaseRoster = () => { fixture.rosterReleased = true; resolve() }
        })
        await fixture.rosterPending
      }
      return json({items:[{enrollment_id:'synthetic-enrollment',display_name:'Persona sintética'}]})
    }
    if (path.endsWith('/assignments')) {
      if (method === 'GET') return json({cohort_id:'COH-IA',timezone:'Europe/Madrid',items:fixture.assignments})
      const body = await request.json()
      fixture.creates++
      const row = {...body,id:'activity-'+fixture.creates,cohort_id:'COH-IA',rubric:[]}
      fixture.assignments.push(row)
      if (fixture.creates === 2) throw new TypeError('Synthetic response loss after creation')
      return json(row,201)
    }
    if (path.endsWith('/feedback-queue')) return json({total:1,items:[{submission_id:'synthetic-submission',assignment_title:'Actividad sintética 1',learner_name:'Persona sintética',revision:2,submitted_at:'2026-12-01T10:00:00Z',has_check_results:false,latest_status:null,latest_revision:null,latest_results_current:null}]})
    if (path.endsWith('/feedback-drafts')) return json({submission_id:'synthetic-submission',current_revision:2,current_check_results:null,results_editable:!fixture.reviewed,items:[]})
    if (path.endsWith('/review')) { fixture.reviews.push(await request.json()); fixture.reviewed=true; return json({id:'synthetic-submission',status:'reviewed'}) }
    if (path.endsWith('/admission-withdrawals')) {
      fixture.withdrawals++
      if (!fixture.departure) {
        fixture.departure = {id:'synthetic-departure',enrollment_id:'synthetic-enrollment',cohort_id:'COH-IA',kind:'baja',reason:(await request.json()).reason,actor:'Docente sintético',occurred_at:'2026-12-01T10:00:00Z'}
        throw new TypeError('Synthetic response loss after departure')
      }
      return json(fixture.departure)
    }
    return json({detail:'Unconfigured synthetic endpoint'},404)
  }
})()`)

try {
  await page.goto(web.href)
  requireCheck('Teacher session is available', await page.waitText('Docente sintético', 30000))
  requireCheck('Teacher opens server deliveries', await page.nav('Entregas') && await page.waitText('Nueva actividad'))
  await page.click('Nueva actividad')
  await page.set('#assignment-title', 'Actividad sintética 1')
  await page.set('#assignment-description', 'Descripción sintética')
  await page.set('#assignment-deadline', '2026-12-03T18:00')
  await page.set('#assignment-link', 'https://example.test/task')
  await page.ev("document.querySelector('[role=dialog] input[type=checkbox]').click()")
  requireCheck('Cohort switching is locked while the activity dialog is open', await page.ev("document.querySelector('#feedback-cohort').disabled"))
  await page.ev("(() => {const form=document.querySelector('[role=dialog] form'); form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));})()")
  requireCheck('Activity is published once despite double submission', await page.waitText('Actividad publicada:') && await page.ev('academicFixture.creates === 1'))
  requireCheck('Madrid deadline is sent as the correct UTC instant', await page.ev("academicFixture.assignments[0].due_at === '2026-12-03T17:00:00.000Z'"))
  await page.click('Nueva actividad')
  await page.set('#assignment-title', 'Actividad con respuesta perdida')
  await page.set('#assignment-deadline', '2026-12-04T18:00')
  await page.ev("document.querySelector('[role=dialog] input[type=checkbox]').click()")
  await page.click('Publicar actividad')
  requireCheck('Lost creation response is announced without automatic retry', await page.waitText('Resultado sin confirmar.') && await page.ev('academicFixture.creates === 2'))
  requireCheck('Uncertain creation disables further publishing', await page.ev("[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.includes('Publicar actividad')).disabled"))
  await page.click('Comprobar actividades publicadas')
  requireCheck('Recovery reads the committed activity without creating another', await page.waitText('Referencia: activity-2') && await page.ev('academicFixture.creates === 2'))
  await page.click('Terminar la comprobación')
  requireCheck('Duplicate activity titles still select the feedback row', await page.ev(`(() => {
    const row = [...document.querySelectorAll('[data-feedback-queue] > li')].find(item => item.textContent.includes('Actividad sintética 1'))
    const button = row && [...row.querySelectorAll('button')].find(item => item.textContent.includes('Revisar feedback'))
    if (!row?.textContent.includes('Sin borrador') || !button) return false
    button.click(); return true
  })()`))
  requireCheck('Review action becomes available', await page.waitText('Marcar entrega como revisada'))
  await page.click('Marcar entrega como revisada')
  requireCheck('Review closes the exact version the teacher saw', await page.waitText('Entrega revisada:') && await page.ev('academicFixture.reviews.length === 1 && academicFixture.reviews[0].expected_revision === 2'))
  await page.ev("document.querySelector('[role=dialog] button[aria-label=\"Cerrar\"]').click()")
  requireCheck('Teacher opens the cohort departure controls', await page.nav('Cohortes') && await page.waitText('Renuncias y bajas voluntarias'))
  requireCheck('Roster is still loading when the departure panel opens',
    await page.waitText('Cargando matrículas…') && await page.waitFor("typeof academicFixture.releaseRoster === 'function'"))
  await page.ev('academicFixture.releaseRoster()')
  requireCheck('Teacher selects the enrollment after the roster arrives',
    await page.waitFor("!!document.querySelector('#departure-enrollment option[value=synthetic-enrollment]')") &&
    await page.set('#departure-enrollment', 'synthetic-enrollment') &&
    await page.click('Registrar renuncia o baja'))
  const departureDialog = "document.querySelector('[role=dialog]')"
  requireCheck('Teacher confirms the reason for the selected enrollment',
    await page.waitFor("!!document.querySelector('#departure-reason')") &&
    await page.set('#departure-reason', 'Salida voluntaria sintética') &&
    await page.ev(`(() => { ${departureDialog}.querySelector('input[type=checkbox]').click(); return true })()`) &&
    await page.click('Confirmar salida', departureDialog))
  requireCheck('Lost departure response keeps the original reason locked',
    await page.waitText('No se confirmó el resultado.') && await page.ev(`(() => {
      const field = document.querySelector('#departure-reason')
      return field?.disabled && field.value === 'Salida voluntaria sintética' && academicFixture.withdrawals === 1
    })()`))
  requireCheck('Teacher retries with the original reason', await page.click('Recuperar el resultado', departureDialog))
  requireCheck('Retry displays the existing departure receipt', await page.waitText('Salida confirmada: Baja voluntaria.') && await page.ev("academicFixture.withdrawals === 2 && academicFixture.departure.reason === 'Salida voluntaria sintética'"))
} catch (error) {
  check('Academic operations journey',false,error.message)
  console.log((await page.text())?.slice(0, 1000))
  console.log(await page.ev('JSON.stringify({errors:window.academicUiErrors,location:location.href})'))
}
finally { finish() }
