/** Exercise the assistant team locally; the optional API-mode pass intercepts all API requests. */
const local = new URL(process.env.WEB_URL ?? 'http://127.0.0.1:5173/')
const apiMode = process.env.CREW_API_WEB_URL ? new URL(process.env.CREW_API_WEB_URL) : null
for (const url of [local, apiMode].filter(Boolean)) {
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname)
    || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('Local HTTP origin required')
}
const { check, errors, finish, newBrowser } = await import('./cdp.mjs')
const assert = (message, result) => {
  check(message, Boolean(result))
  if (!result) throw new Error(message)
}

async function checkLocal() {
  const page = await newBrowser()
  await page.goto(local.href)
  await page.waitFor("!!document.querySelector('#role')")
  assert('Teacher opens the local parent assistant', await page.set('#role', 'docente') && await page.nav('Asistente'))
  assert('All five cards are explicitly simulated', await page.ev(`document.querySelectorAll('[data-agent]').length === 5 &&
    document.querySelector('[data-testid="demo-agent-crew"]').textContent.includes('sin IA real')`))
  await page.ev(`window.beforeCrewStorage = JSON.stringify(localStorage); window.crewCalls = 0;
    const fetchBefore = window.fetch;
    window.fetch = (...args) => { window.crewCalls++; return fetchBefore(...args) };
    const sendBefore = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (...args) { window.crewCalls++; return sendBefore.apply(this, args) }`)
  assert('Run the scenario and announce completion', await page.click('Simular recorrido') && await page.waitText('No se aplicaron cambios'))
  assert('Mentor and Archivist share the same visible fictional source', await page.ev(`['mentor','archivist'].every(id =>
    document.querySelector('[data-agent="' + id + '"] code').textContent === 'DEMO-BRIEF-01')`))
  assert('Reviewer, Radar and Guide hand off to people', await page.ev(`['reviewer','radar','guide'].every(id =>
    document.querySelector('[data-agent="' + id + '"]').textContent.includes('Revisión humana'))`))
  assert('Local teacher Guide prepares tutoring without Selection actions', await page.ev(`(() => {
    const guide = document.querySelector('[data-agent="guide"]').textContent;
    return guide.includes('DEMO-TUTORIA-01') && !/Selección|candidatura|admisión/.test(guide);
  })()`))
  await page.emulateMotion(320, 740, true)
  assert('The crew panel fits a 320px viewport', await page.ev(`(() => {
    const panel = document.querySelector('[data-testid="demo-agent-crew"]');
    return panel.getBoundingClientRect().right <= innerWidth && panel.scrollWidth <= panel.clientWidth;
  })()`))
  assert('Change the scenario and clear the previous result', await page.set('[data-testid="demo-agent-crew"] select', 'missing-evidence')
    && await page.ev(`!document.querySelector('[data-agent="mentor"] code')`))
  assert('Missing sources and signals cause abstention', await page.click('Simular recorrido') && await page.ev(`['mentor','archivist','radar'].every(id =>
    document.querySelector('[data-agent="' + id + '"]').textContent.includes('Sin evidencia'))`))
  assert('Simulated runs neither call APIs nor change product storage', await page.ev('window.crewCalls === 0 && window.beforeCrewStorage === JSON.stringify(localStorage)'))
  assert('Local learner gets a fresh simulation without teacher findings', await page.set('#role', 'coder') && await page.nav('Asistente')
    && await page.ev(`document.querySelector('[data-audience="learner"]') &&
      !document.querySelector('[data-audience="teacher"]') && !document.querySelector('[data-agent] code')`))
  await page.ev('window.learnerBeforeStorage = JSON.stringify(localStorage)')
  assert('Learner simulation shows the exercise, published feedback and personal deadline',
    await page.click('Simular recorrido') && await page.ev(`(() => {
      const card = id => document.querySelector('[data-agent="' + id + '"]').textContent;
      return card('mentor').includes('DEMO-EJERCICIO-01') && card('archivist').includes('DEMO-EJERCICIO-01')
        && card('reviewer').includes('Feedback ficticio publicado por Docencia') && card('radar').includes('No es una alerta de riesgo')
        && card('guide').includes('Mis entregas');
    })()`))
  assert('Learner simulation withholds unpublished feedback and does not invent an exercise answer',
    await page.set('[data-audience="learner"] select', 'missing-evidence') && await page.click('Simular recorrido')
    && await page.ev(`['mentor','archivist','reviewer'].every(id =>
      document.querySelector('[data-agent="' + id + '"]').textContent.includes('Sin evidencia'))
      && !document.querySelector('[data-agent="reviewer"]').textContent.includes('DEMO-FEEDBACK-01')
      && document.querySelector('[data-agent="radar"]').textContent.includes('DEMO-CALENDARIO-01')`))
  assert('Learner simulation uses neither API calls nor storage',
    await page.ev('window.crewCalls === 0 && window.learnerBeforeStorage === JSON.stringify(localStorage)'))
}

async function checkApi() {
  const page = await newBrowser()
  await page.initScript(`(() => {
    sessionStorage.setItem('gistar-api-token', 'synthetic-crew-test');
    window.crewApiCalls = [];
    const fetchOriginal = window.fetch.bind(window);
    const me = { id: 'TEST-TEACHER', email: 'teacher@example.test', display_name: 'Synthetic Teacher',
      person_id: null, enrollments: [], application_ids: [], roles: [{role: 'docente', scope_id: 'COH-IA'}] };
    window.fetch = async (input, options) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      if (!url.pathname.startsWith('/api/')) return fetchOriginal(input, options);
      const method = options?.method ?? input.method ?? 'GET';
      window.crewApiCalls.push({path: url.pathname, method});
      if (url.pathname === '/api/v1/auth/me') return Response.json(me);
    if (url.pathname === '/api/v1/cohorts') return Response.json([]);
      if (url.pathname !== '/api/v1/assistant/ask/stream' || method !== 'POST') return Response.json({items: []});
      window.crewQuestion = input instanceof Request ? await input.clone().json() : JSON.parse(options.body);
      const frame = (type, payload) => 'event: ' + type + '\\n' + 'data: ' + JSON.stringify(payload) + '\\n\\n';
      return new Response(frame('phase', {source_kind:'documents'}) + frame('answer', {
        status:'no_source', mode:'extractive', retrieval:'keyword', answer:'No consta en el documento de prueba.',
        citations:[], as_of:'2026-12-04', scope_cohorts:['COH-IA'], source_kind:'documents', record:null,
      }), {headers:{'Content-Type':'text/event-stream'}});
    };
  })()`)
  await page.goto(apiMode.href)
  assert('Teacher opens the existing API assistant', await page.waitFor(`Array.from(document.querySelectorAll('nav button'))
    .some(x => x.textContent.includes('Asistente'))`) && await page.nav('Asistente') && await page.waitText('Herramientas de Docencia'))
  assert('API view never renders the local simulation', await page.ev('!document.querySelector("[data-testid=demo-agent-crew]")'))
  assert('Mentor opens and focuses the existing composer', await page.ev(`(() => {
    const menu = Array.from(document.querySelectorAll('main details')).find(x => x.querySelector('summary')?.textContent.includes('Herramientas de Docencia'));
    menu.open = true;
    Array.from(menu.querySelectorAll('button')).find(x => x.textContent.includes('Mentor')).click();
    return document.activeElement.id === 'assistant-question';
  })()`))
  assert('Mentor reuses the existing scoped streaming request', await page.set('#assistant-cohort','COH-IA')
    && await page.set('#assistant-question', '¿Qué dice el documento de prueba?')
    && await page.click('Enviar', 'document.querySelector("main")')
    && await page.waitText('No consta en el documento de prueba.')
    && await page.ev("window.crewQuestion.cohort_id === 'COH-IA' && window.crewApiCalls.filter(x => x.method === 'POST').length === 1"))
  assert('Teacher tools offer neither a Guide shortcut nor Selection actions', await page.ev(`
    Array.from(document.querySelectorAll('main details')).filter(item => item.querySelector('summary')?.textContent === 'Herramientas de Docencia')
      .some(item => !/Guía|Selección|Candidaturas/.test(item.textContent))`))
  for (const [label, target] of [
    ['Revisor · Abrir entregas', 'Entregas'], ['Archivista · Abrir documentos', 'Documentos del asistente'], ['Radar · Revisar alertas', 'Alertas'],
  ]) {
    assert(`${label} opens the existing authorised view`, await page.click(label, 'document.querySelector("main")')
      && await page.waitFor(`document.querySelector('main h1')?.textContent.includes(${JSON.stringify(target)})`))
    assert('Return to the parent assistant', await page.nav('Asistente') && await page.ev(`Array.from(document.querySelectorAll('main details'))
      .find(x => x.querySelector('summary')?.textContent.includes('Herramientas de Docencia')).open = true`))
  }
}

async function checkLearnerApi() {
  const page = await newBrowser()
  await page.initScript(`(() => {
    sessionStorage.setItem('gistar-api-token', 'synthetic-learner-test');
    window.learnerCalls = [];
    const originalFetch = window.fetch.bind(window);
    const enrollment = { enrollment_id: 'OWN-ENROLLMENT', cohort_id: 'COH-IA', cohort_name: 'Synthetic IA', status: 'activa' };
    const submission = (id, title) => ({
      assignment_id: id, title, state: 'on_time', due_at: '2026-12-10T12:00:00Z', reviewed: true,
      submission: { id, first_submitted_at: '2026-12-03T12:00:00Z' },
    });
    window.fetch = async (input, options) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      if (!url.pathname.startsWith('/api/')) return originalFetch(input, options);
      const method = options?.method ?? input.method ?? 'GET';
      window.learnerCalls.push({path: url.pathname, method});
      switch (url.pathname) {
        case '/api/v1/auth/me':
          return Response.json({ id: 'TEST-LEARNER', email: 'learner@example.test', display_name: 'Synthetic Learner',
            person_id: 'PERSON-1', enrollments: [{ cohort_id: 'COH-IA', estado: 'activa' }], application_ids: [], roles: [] });
        case '/api/v1/cohorts': return Response.json([]);
        case '/api/v1/me/enrollments':
          return Response.json({items: [enrollment]});
        case '/api/v1/enrollments/OWN-ENROLLMENT/submissions':
          return Response.json({items: [submission('PUBLIC-OWN', 'Ejercicio con feedback'), submission('PENDING-OWN', 'Ejercicio con revisión pendiente')]});
        case '/api/v1/submissions/PUBLIC-OWN/feedback':
          return Response.json({feedback: {label: 'Feedback docente aprobado', body: 'Explica tu caso de prueba.', version: 1}});
        case '/api/v1/submissions/PENDING-OWN/feedback':
          return Response.json({feedback: null});
        default:
          return Response.json({items: []});
      }
    };
  })()`)
  await page.goto(apiMode.href)
  assert('Learner opens the scoped study help, not teacher tools', await page.waitFor(`Array.from(document.querySelectorAll('nav button'))
    .some(x => x.textContent.includes('Asistente'))`) && await page.nav('Asistente') && await page.waitText('Ayuda para mis estudios')
    && await page.ev(`!document.querySelector('[data-testid="demo-agent-crew"]') &&
      !['Herramientas de Docencia','Radar ·','Archivista ·'].some(text => document.querySelector('main').textContent.includes(text))`))
  await page.ev(`Array.from(document.querySelectorAll('main details'))
    .find(x => x.querySelector('summary')?.textContent.includes('Ayuda para mis estudios')).open = true`)
  assert('Learner Mentor focuses the composer without submitting a prompt',
    await page.click('Mentor · Preguntar sobre un ejercicio', 'document.querySelector("main")')
    && await page.ev(`document.activeElement.id === 'assistant-question' && !window.learnerCalls.some(x => x.method !== 'GET')`))
  assert('Learner Reviewer opens the existing own-submissions view',
    await page.click('Revisor · Ver feedback publicado', 'document.querySelector("main")')
    && await page.waitText('Mis entregas') && await page.waitText('Ejercicio con feedback'))
  await page.ev(`document.querySelectorAll('main details').forEach(item => { item.open = true })`)
  assert('Learner sees published feedback and the empty state for unpublished feedback',
    await page.waitText('Explica tu caso de prueba.') && await page.waitText('Todavía no hay feedback publicado.'))
  assert('Learner shortcuts use only own-submission reads and no draft, risk or write routes',
    await page.ev(`window.learnerCalls.every(x => x.method === 'GET' && !/feedback-drafts|feedback-queue|risk-alerts/.test(x.path)) &&
      window.learnerCalls.filter(x => x.path.endsWith('/submissions')).every(x => x.path.includes('/OWN-ENROLLMENT/'))`))
}

try {
  await checkLocal()
  if (apiMode) {
    await checkApi()
    await checkLearnerApi()
  }
  assert('No uncaught browser errors', errors.length === 0)
} catch (error) {
  check('Assistant team journey', false, error.message)
} finally {
  finish()
}
