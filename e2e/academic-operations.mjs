/** KAN-284 / KAN-55 UI transport regressions with synthetic browser responses. */
import { check, finish, newBrowser } from './cdp.mjs'

const web = new URL(process.env.WEB_URL ?? 'http://localhost:8898/')
if (web.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(web.hostname)) throw new Error('Local synthetic frontend required')
const page = await newBrowser()
function requireCheck(label, ok) { check(label, !!ok); if (!ok) throw new Error(label) }
const installFixture = (browser, role) => browser.initScript(`(() => {
  window.academicUiErrors = []
  window.addEventListener('error', event => window.academicUiErrors.push(event.message))
  window.addEventListener('unhandledrejection', event => window.academicUiErrors.push(String(event.reason)))
  sessionStorage.setItem('gistar-api-token', 'synthetic-ui-fixture')
  window.confirm = () => true
  const original = window.fetch.bind(window)
  const fixture = window.academicFixture = { assignments: [], creates: 0, reviews: [], withdrawals: 0, departure: null, reviewed: false, historyReads: 0, calendarRequests: 0 }
  const activeRole = ${JSON.stringify(role)}
  const isLearner = activeRole === 'learner'
  const enrollment = {enrollment_id:'synthetic-enrollment',cohort_id:'COH-IA',cohort_name:'Cohorte sintética',status:'activa'}
  const rule = 'Día completo = 1, mañana o tarde = 0,5. Una sesión celebrada sin registro es «sin dato», nunca ausencia.'
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  window.fetch = async (input, init) => {
    const request = new Request(input, init)
    const path = new URL(request.url).pathname
    if (!path.startsWith('/api/v1/')) return original(request)
    const method = request.method
    if (path === '/api/v1/cohorts' || path.endsWith('/attendance-agenda')) fixture.calendarRequests++
    if (activeRole === 'applicant' && path === '/api/v1/auth/me') return json({
      id:'synthetic-applicant',display_name:'Aspirante sintética',email:'applicant@example.test',person_id:'synthetic-applicant-person',roles:[],enrollments:[],application_ids:[],
    })
    if (path === '/api/v1/me/applications') return json([])
    if (path === '/api/v1/auth/me') return json(isLearner
      ? {id:'synthetic-learner',display_name:'Coder sintético',email:'learner@example.test',person_id:'synthetic-person',roles:[],enrollments:[enrollment],application_ids:[]}
      : {id:'synthetic-teacher',display_name:'Docente sintético',email:'teacher@example.test',person_id:null,roles:[{role:'docente',scope_type:'cohort',scope_id:'COH-IA'}],enrollments:[],application_ids:[]})
    if (path === '/api/v1/me/enrollments') return json({items:[enrollment]})
    if (path === '/api/v1/me/enrollments/synthetic-enrollment/attendance') return json({
      cohort_id:'COH-IA',timezone:'Europe/Madrid',date_from:null,date_to:null,rule,
      totals:{held_days:1,attended_in_person_days:0,attended_online_days:0,justified_absence_days:0,unjustified_absence_days:0.5,unrecorded_days:0.5},
    })
    if (path === '/api/v1/me/enrollments/synthetic-enrollment/competencies') return json({current:[]})
    if (path === '/api/v1/me/enrollments/synthetic-enrollment/portfolio') return json({url:null})
    if (path === '/api/v1/enrollments/synthetic-enrollment/submissions') return json({items:[]})
    if (path === '/api/v1/assistant/ask/stream') {
      const answer = {status:'answered',mode:'template',retrieval:null,answer:'Consulta de asistencia sintética.',as_of:'2026-12-02',
        citations:[],scope_cohorts:['COH-IA'],source_kind:'records',record:{tool:'get_attendance_summary',source:'attendance_session, attendance_record',
        rule,generated_at:'2026-12-02T10:00:00Z',aggregate_only:false}}
      return new Response('event: answer\\n' + 'data: ' + JSON.stringify(answer) + '\\n\\n', {headers:{'Content-Type':'text/event-stream'}})
    }
    if (path === '/api/v1/cohorts') return json([{id:'COH-IA',nombre:'Cohorte sintética',program_id:'IA',inicio:'2026-11-01',fin:'2027-07-01',timezone:'Europe/Madrid',can_record_attendance:true}])
    if (path.endsWith('/attendance-summary')) return json({date_from:null,date_to:null,rule,cohort_totals:{suppressed:true},items:[
      {enrollment_id:'synthetic-enrollment',attended_days:0,late_days:0,justified_absence_days:1,unjustified_absence_days:0,unrecorded_days:0,attendance_rate:0},
      {enrollment_id:'synthetic-unrecorded',attended_days:0,late_days:0,justified_absence_days:0,unjustified_absence_days:0,unrecorded_days:1,attendance_rate:null},
    ]})
    if (path.endsWith('/attendance-sessions')) return json({items:[{
      id:'synthetic-session', session_date:'2026-12-01', shift:'completa', duration_fraction:1, held:true,
      records:[{id:'synthetic-record',enrollment_id:'synthetic-enrollment',status:'ausente',justification:'justificada',version:2}],
    }]})
    if (path.endsWith('/attendance-agenda')) {
      const query = new URL(request.url).searchParams
      fixture.agendaWindow = [query.get('date_from'), query.get('date_to')]
      return json([
        {id:'synthetic-session', session_date:'2026-12-01', shift:'completa', held:true},
        {id:'scheduled-session', session_date:'2026-12-03', shift:'manana', held:false},
      ].filter(slot => fixture.agendaWindow[0] <= slot.session_date && slot.session_date <= fixture.agendaWindow[1]))
    }
    if (path === '/api/v1/attendance-records/synthetic-record/revisions' && method === 'GET') {
      fixture.historyReads++
      if (!fixture.historyAvailable) throw new TypeError('Synthetic history connection failure')
      return json({record_id:'synthetic-record',items:[
        {version:1,status:'presente',modality:'online',changed_at:'2026-12-01T22:30:00Z',changed_by:'Docente inicial'},
        {version:2,status:'ausente',justification:'justificada',changed_at:'2026-12-01T23:30:00Z',changed_by:'Docente revisor',reason:'Corrección sintética registrada'},
      ]})
    }
    if (path.endsWith('/competency-roster')) {
      fixture.rosterPending ??= new Promise(resolve => { fixture.releaseRoster = resolve })
      await fixture.rosterPending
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
  await installFixture(page, 'teacher')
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
  requireCheck('The roster is still loading before an enrollment can be selected',
    await page.waitText('Cargando matrículas…') && await page.waitFor("typeof academicFixture.releaseRoster === 'function'") &&
    await page.ev("!document.querySelector('#departure-enrollment')"))
  await page.ev('academicFixture.releaseRoster()')
  requireCheck('Departure roster contains the synthetic enrollment', await page.waitFor(
    "!!document.querySelector('#departure-enrollment:not(:disabled) option[value=\"synthetic-enrollment\"]')",
  ))
  requireCheck('Synthetic enrollment can be selected', await page.set('#departure-enrollment', 'synthetic-enrollment'))
  requireCheck('Departure dialog opens', await page.click('Registrar renuncia o baja'))
  requireCheck('Departure reason can be entered', await page.set('#departure-reason', 'Salida voluntaria sintética'))
  requireCheck('Departure confirmation can be selected', await page.ev(`(() => {
    const confirmation = document.querySelector('[role=dialog] input[type=checkbox]')
    confirmation?.click()
    return confirmation?.checked === true
  })()`))
  requireCheck('Departure is submitted', await page.click('Confirmar salida'))
  requireCheck('Lost departure response keeps the original reason locked', await page.waitText('No se confirmó el resultado.') && await page.ev("document.querySelector('#departure-reason').disabled"))
  await page.click('Recuperar el resultado')
  requireCheck('Retry displays the existing departure receipt', await page.waitText('Salida confirmada: Baja voluntaria.') && await page.ev("academicFixture.withdrawals === 2 && academicFixture.departure.reason === 'Salida voluntaria sintética'"))

  requireCheck('Teacher opens the server calendar', await page.nav('Calendario') &&
    await page.waitFor("!!document.querySelector('#calendar-date')") && await page.set('#calendar-date', '2026-12-01') && await page.waitText('Programada'))
  requireCheck('Week view fetches only the visible Monday-to-Sunday window',
    await page.ev("academicFixture.agendaWindow.join('/') === '2026-11-30/2026-12-06'"))
  requireCheck('Calendar offers recording only for the completed session',
    await page.ev("[...document.querySelectorAll('button')].filter(button => button.textContent === 'Registrar asistencia').length === 1"))
  requireCheck('Month view requests the 42-day grid', await page.click('Mes') &&
    await page.waitFor("academicFixture.agendaWindow.join('/') === '2026-11-30/2027-01-10'"))
  requireCheck('Calendar opens the requested date in day view', await page.click('Día') &&
    await page.waitFor("academicFixture.agendaWindow.join('/') === '2026-12-01/2026-12-01'") && await page.waitText('Registrar asistencia'))
  requireCheck('Calendar opens the completed session with the learner selector in focus',
    await page.click('Registrar asistencia') && await page.waitFor(
      "document.querySelector('#attendance-session')?.value === 'synthetic-session' && document.activeElement?.id === 'attendance-enrollment'",
    ))
  requireCheck('The learner name is shown and disabled Zoom is absent', await page.waitFor(
    "document.querySelector('#attendance-enrollment').textContent.includes('Persona sintética') && !document.body.innerText.includes('Gestionar reunión Zoom')",
  ))
  requireCheck('Attendance can return to the calendar', await page.click('Abrir calendario') &&
    await page.waitFor("!!document.querySelector('#calendar-date')"))
  requireCheck('Calendar offers a new session on a day without a scheduled slot',
    await page.set('#calendar-date', '2026-12-02') && await page.click('Día') && await page.waitText('Nueva sesión'))
  requireCheck('Calendar can prefill the date for a new session', await page.click('Nueva sesión') && await page.waitFor(
      "document.querySelector('#attendance-date')?.value === '2026-12-02' && document.activeElement?.id === 'attendance-date'",
    ))
  requireCheck('Teacher opens the attendance editor', await page.nav('Asistencia') && await page.waitFor(
    "!!document.querySelector('#attendance-session option[value=synthetic-session]')",
  ))
  requireCheck('Teacher sees the attendance period and half-day rule', await page.waitText('Todas las fechas con sesiones celebradas') &&
    await page.waitText('mañana o tarde = 0,5'))
  requireCheck('Attendance history requires an existing record selection', await page.ev(
    "![...document.querySelectorAll('summary')].some(item => item.textContent === 'Historial de asistencia') && academicFixture.historyReads === 0",
  ))
  requireCheck('Teacher selects an attendance record', await page.set('#attendance-session', 'synthetic-session') &&
    await page.set('#attendance-enrollment', 'synthetic-enrollment') &&
    await page.waitText('Historial de asistencia') &&
    await page.waitFor("document.querySelector('#attendance-reason')?.required"))
  requireCheck('History stays idle while collapsed', await page.ev('academicFixture.historyReads === 0'))
  requireCheck('Teacher can enter a correction draft', await page.set('#attendance-reason', 'Borrador sintético'))
  requireCheck('Teacher opens the history disclosure', await page.ev(`(() => {
    const summary = [...document.querySelectorAll('summary')].find(item => item.textContent === 'Historial de asistencia')
    summary?.click()
    return summary?.parentElement.open === true
  })()`))
  requireCheck('History failure offers a retry without clearing the draft', await page.waitText('Reintentar historial') &&
    await page.ev("academicFixture.historyReads > 0 && document.querySelector('#attendance-reason').value === 'Borrador sintético'"))
  await page.ev('academicFixture.historyReadsBeforeRetry = academicFixture.historyReads; academicFixture.historyAvailable = true')
  requireCheck('Retry loads the initial version and the correction in cohort time', await page.click('Reintentar historial') &&
    await page.waitFor(`(() => {
      const history = [...document.querySelectorAll('details')].find(item => item.querySelector('summary')?.textContent === 'Historial de asistencia')
      const rows = history?.querySelectorAll('tbody tr')
      return academicFixture.historyReads > academicFixture.historyReadsBeforeRetry && rows?.length === 2 &&
        rows[0].textContent.includes('Presente') && rows[0].textContent.includes('Docente inicial') &&
        rows[1].textContent.includes('Justificada') && rows[1].textContent.includes('Docente revisor') &&
        rows[1].textContent.includes('Corrección sintética registrada') &&
        document.querySelector('#attendance-reason').value === 'Borrador sintético'
    })()`))
  requireCheck('Revision timestamps keep the correct cohort date across midnight', await page.ev(`(() => {
    const history = [...document.querySelectorAll('details')].find(item => item.querySelector('summary')?.textContent === 'Historial de asistencia')
    const times = history?.querySelectorAll('tbody time')
    return times?.length === 2 &&
      times[0].textContent === '1/12/26, 23:30' &&
      times[1].textContent === '2/12/26, 0:30'
  })()`))
  requireCheck('Selecting an unrecorded enrollment hides the previous history', await page.set('#attendance-enrollment', 'synthetic-unrecorded') &&
    await page.waitFor(`(() => {
      const reason = document.querySelector('#attendance-reason')
      return reason?.required === false && reason.value === '' &&
        ![...document.querySelectorAll('summary')].some(item => item.textContent === 'Historial de asistencia') &&
        !document.body.innerText.includes('Corrección sintética registrada')
    })()`))

  await page.ev(`document.querySelector('button[title="English"]').click()`)
  requireCheck('Teacher sees the reporting details in English', await page.waitText('All dates with completed sessions') &&
    await page.waitText('A full day counts as 1 and a half day as 0.5.'))
  await page.ev(`document.querySelector('button[title="Español"]').click()`)
  requireCheck('Teacher asks the assistant about attendance', await page.nav('Asistente') &&
    await page.set('#assistant-question', '¿Cuántas faltas hay registradas?') && await page.click('Enviar'))
  requireCheck('Assistant shows the period and applied rule with the answer', await page.waitText('Consulta de asistencia sintética.') &&
    await page.waitText('Todas las fechas con sesiones celebradas') && await page.waitText('nunca ausencia'))
  await page.ev(`document.querySelector('button[title="English"]').click()`)
  requireCheck('Assistant translates attendance details on language change', await page.waitText('All dates with completed sessions') &&
    await page.waitText('An unrecorded session is not an absence.'))

  const learner = await newBrowser()
  await installFixture(learner, 'learner')
  await learner.goto(web.href)
  requireCheck('Learner opens their own progress', await learner.waitText('Coder sintético') && await learner.nav('Mi progreso'))
  requireCheck('Learner sees the period and rule alongside separate absence and unrecorded totals',
    await learner.waitText('Todas las fechas con sesiones celebradas') && await learner.waitText('mañana o tarde = 0,5') &&
    await learner.waitText('Ausencia sin justificar') && await learner.waitText('Sin registrar'))
  await learner.ev(`document.querySelector('button[title="English"]').click()`)
  requireCheck('Learner sees the reporting details in English', await learner.waitText('All dates with completed sessions') &&
    await learner.waitText('A full day counts as 1 and a half day as 0.5.'))

  const previousCalendarRequests = await learner.ev('academicFixture.calendarRequests')
  requireCheck('Learner calendar is visible and unavailable', await learner.click('Calendar') &&
    await learner.waitText('Calendar is not available for your role yet.'))
  requireCheck('Learner calendar makes no cohort or agenda requests',
    await learner.ev('academicFixture.calendarRequests') === previousCalendarRequests)
  const applicant = await newBrowser()
  await installFixture(applicant, 'applicant')
  await applicant.goto(web.href)
  requireCheck('Signed-in applicant can expand Calendar without opening the dashboard or requesting cohort data',
    await applicant.waitText('Estado de tu solicitud') && await applicant.ev(`(() => {
      const summary = [...document.querySelectorAll('summary')].find(item => item.textContent === 'Calendario')
      summary?.click()
      return summary?.parentElement.open === true
    })()`) && await applicant.waitText('El calendario aún no está disponible para tu perfil.') &&
    await applicant.ev("academicFixture.calendarRequests === 0 && !document.querySelector('nav[aria-label=\"Navegación principal\"]')"))
} catch (error) {
  check('Academic operations journey',false,error.message)
  console.log((await page.text())?.slice(0, 1000))
  console.log(await page.ev('JSON.stringify({errors:window.academicUiErrors,location:location.href})'))
}
finally { finish() }
