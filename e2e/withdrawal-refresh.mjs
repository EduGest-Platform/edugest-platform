/** Mounted selection/withdrawal components, synthetic responses only; not a backend/RBAC certification. */
import { check, finish, newBrowser } from './cdp.mjs'

const web = new URL(process.env.WEB_URL ?? 'http://localhost:8897/')
if (web.protocol !== 'http:' || !['localhost','127.0.0.1'].includes(web.hostname)) throw new Error('Local Vite fixture required')
function requireCheck(label, ok) { check(label, !!ok); if (!ok) throw new Error(label) }
let active
try {
  for (const status of [201,200,403,503]) {
    const page = await newBrowser()
    active = page
    await page.initScript(`(() => {
      window.fixtureErrors=[]
      window.addEventListener('error',event=>window.fixtureErrors.push(event.message))
      window.addEventListener('unhandledrejection',event=>window.fixtureErrors.push(String(event.reason)))
      sessionStorage.setItem('gistar-api-token','synthetic-ui-fixture')
      const fixture=window.withdrawalFixture={reads:0,withdrawals:0,left:false,status:${status}}
      const original=fetch.bind(window)
      const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}})
      window.fetch=async (input,init)=>{
        const request=new Request(input,init),path=new URL(request.url).pathname
        if(!path.startsWith('/api/v1/'))return original(request)
        if(path.endsWith('/auth/me'))return json({id:'synthetic-admin',display_name:'Administración sintética',email:'admin@example.test',person_id:null,roles:[{role:'admin',scope_type:'global',scope_id:null}],enrollments:[],application_ids:[]})
        if(path.endsWith('/selection-scores'))return json({criteria:[],scale:[],mine:[],complete:true,can_score:true,revealed:true,others:[],summary:[],overall:null})
        if(path.endsWith('/selection-decisions'))return json({application_id:'synthetic-app',quorum:2,pending_votes:[],my_vote_pending:false,items:[]})
        if(path.endsWith('/selection-overview')){
          fixture.reads++
          return json({call_id:'SYNTH-CALL',plazas:1,occupied:fixture.left?0:1,free_places:fixture.left?1:0,candidates:[],
            cohorts:[{id:'SYNTH-A',nombre:'Cohorte A'},{id:'SYNTH-B',nombre:'Cohorte B'}],voters:['Administración sintética','Selección sintética'],
            vacancies:fixture.left?[{application_id:'synthetic-app',codigo:'SYNTH-01',cohort_id:'SYNTH-A',kind:'renuncia',occurred_at:'2026-12-01T10:00:00Z',reusable_until:'2027-01-01'}]:[]})
        }
        if(path.endsWith('/admission-withdrawals')){
          fixture.withdrawals++
          if(fixture.status>=400)return json({detail:'Respuesta sintética sin confirmación'},fixture.status)
          fixture.left=true
          return json({id:'synthetic-departure',application_id:'synthetic-app',enrollment_id:'synthetic-enrollment',cohort_id:'SYNTH-A',kind:'renuncia',reason:(await request.json()).reason,actor:'Administración sintética',occurred_at:'2026-12-01T10:00:00Z'},fixture.status)
        }
        return json({detail:'Unconfigured synthetic route'},404)
      }
    })()`)
    await page.goto(new URL('/e2e/fixtures/withdrawal-refresh.html',web).href)
    requireCheck(`${status}: initial counts are visible`, await page.waitText('Ocupadas: 1',30000) && await page.waitText('Libres: 0'))
    await page.set('#selection-decision','admitida')
    await page.set('#selection-cohort','SYNTH-B')
    await page.set('#selection-reason','Borrador sintético que debe conservarse')
    await page.set('#withdrawal-reason','Renuncia voluntaria sintética')
    await page.ev(`document.querySelector('section[aria-label="Renuncia o baja"] input[type=checkbox]').click()`)
    requireCheck(`${status}: withdrawal can be recorded`, await page.click('Registrar renuncia o baja'))
    if(status<400){
      requireCheck(`${status}: counts refresh without reopening`,await page.waitText('Ocupadas: 0') && await page.waitText('Libres: 1'))
      requireCheck(`${status}: released-place notice appears`,await page.waitText('Plazas liberadas') && await page.waitText('SYNTH-01'))
      requireCheck(`${status}: overview was fetched again`,await page.ev('withdrawalFixture.reads === 2'))
    }else{
      requireCheck(`${status}: refusal/uncertainty is visible`,await page.waitText(status===503?'No se pudo confirmar el registro.':'No tienes permiso para ver esta información.'))
      requireCheck(`${status}: unconfirmed write does not refresh seats`,await page.ev('withdrawalFixture.reads === 1 && !withdrawalFixture.left'))
    }
    requireCheck(`${status}: decision, cohort and reason drafts survive`,await page.ev(`document.querySelector('#selection-decision').value==='admitida' && document.querySelector('#selection-cohort').value==='SYNTH-B' && document.querySelector('#selection-reason').value==='Borrador sintético que debe conservarse'`))
  }
}catch(error){
  check('Withdrawal refresh regression',false,error.message)
  if(active){console.log(await active.text()); console.log(await active.ev('JSON.stringify(window.fixtureErrors)'))}
}
finally{finish()}
