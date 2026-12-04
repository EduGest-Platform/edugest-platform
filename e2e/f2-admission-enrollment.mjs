/** KAN-192 / KAN-72: real HTTP admission and attendance on disposable local services. */
const origin = new URL(process.env.GISTAR_API ?? 'http://localhost:8000')
if (origin.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(origin.hostname) ||
    origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
  throw new Error('Local HTTP API origin required')
}
const password = process.env.GISTAR_DEMO_PASSWORD
if (!password) throw new Error('Synthetic demo password required')
const fixture = process.env.E2E_FIXTURE_ID ?? 'local-f2-admission'
if (!/^[a-zA-Z0-9-]{1,48}$/.test(fixture)) throw new Error('Invalid synthetic fixture identifier')
const email = `e2e.${fixture.toLowerCase()}@example.test`
const call = 'CONV-IA-2027A'
const cohort = 'COH-E2E-F2'
const reason = 'Synthetic human deliberation for the HTTP journey'
const contactText = 'Synthetic F2 preselection contact'

function check(ok, label) {
  if (!ok) throw new Error('F2 assertion failed')
  console.log(`PASS · ${label}`)
}

async function request(path, expected, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${origin.origin}/api/v1${path}`, {
    method, redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  if (!(Array.isArray(expected) ? expected : [expected]).includes(response.status)) throw new Error('Unexpected F2 HTTP status')
  return { status: response.status, data: await response.json() }
}

// KAN-48: a vote needs the voter's 1-5 scores on every criterion of the call, as a person would give them in the dossier.
async function scoreEveryCriterion(token, applicationPath, roleLabel) {
  const scores = (await request(`${applicationPath}/selection-scores`, 200, { token })).data
  if (!Array.isArray(scores.criteria) || scores.criteria.length === 0) {
    throw new Error('F2 synthetic call requires active selection criteria for the rehearsal')
  }
  await request(`${applicationPath}/selection-scores`, 200, {
    method: 'PUT', token, body: { scores: scores.criteria.map((criterion) => ({ criterion_id: criterion.id, value: 4 })) },
  })
  console.log(`PASS · ${roleLabel} scored all active criteria before voting`)
}

async function login(email) {
  return (await request('/auth/login', 200, { method: 'POST', body: { email, password } })).data.access_token
}

async function verifyAttendance(enrollmentId, recruiter, firstRun) {
  const teacher = await login('docente@gistar.example')
  const date = '2026-01-01' // Held day in the scope of prepare-f2.py's synthetic cohort.
  const window = `date_from=${date}&date_to=${date}`
  const sessions = `/cohorts/${cohort}/attendance-sessions`
  const summary = `/cohorts/${cohort}/attendance-summary?${window}&enrollment_id=${enrollmentId}`

  await request(sessions, 403, { token: recruiter })

  if (firstRun) {
    const created = (await request(sessions, 201, {
      method: 'POST', token: teacher, body: { session_date: date, shift: 'manana' },
    })).data
    check(created.held && created.duration_fraction === 0.5, 'Teacher creates a held half-day session')
  }
  const listed = (await request(`${sessions}?${window}`, 200, { token: teacher })).data
  check(listed.items.length === 1 && listed.items[0].shift === 'manana', 'Exactly one half-day attendance session persists')
  const session = listed.items[0]
  const records = session.records.filter(record => record.enrollment_id === enrollmentId)
  check(records.length === (firstRun ? 0 : 1), 'Attendance starts empty and persists between runs')
  const recordPath = `/attendance-sessions/${session.id}/records/${enrollmentId}`

  await request(recordPath, 403, {
    method: 'PUT', token: recruiter, body: { status: 'ausente', justification: 'no_justificada' },
  })
  const before = (await request(summary, 200, { token: teacher })).data.items[0]
  check(before.unrecorded_days === (firstRun ? 0.5 : 0) && before.unjustified_absence_days === 0,
    'Denied write leaves attendance unchanged and missing data counts separately')

  const recorded = (await request(recordPath, 200, {
    method: 'PUT', token: teacher, body: { status: 'presente', modality: 'online' },
  })).data
  check(recorded.enrollment_id === enrollmentId && recorded.session_id === session.id && recorded.version === 1 &&
    (firstRun || recorded.id === records[0].id), 'Teacher records attendance once on the admitted enrollment')
  const revisions = (await request(`/attendance-records/${recorded.id}/revisions`, 200, { token: teacher })).data.items
  check(revisions.length === 1 && revisions[0].version === 1 && revisions[0].status === 'presente' &&
    revisions[0].modality === 'online', 'Repeat attendance submission preserves the initial revision')
  const totals = (await request(summary, 200, { token: teacher })).data.items
  check(totals.length === 1 && totals[0].enrollment_id === enrollmentId && totals[0].held_days === 0.5 &&
    totals[0].attended_online_days === 0.5 && totals[0].unrecorded_days === 0 &&
    totals[0].justified_absence_days === 0 && totals[0].unjustified_absence_days === 0,
    'Attendance summary reports a half-day online for the admitted enrollment')
}

try {
  const submitted = await request('/applications', [201, 409], { method: 'POST', body: {
    call_id: call, nombre: 'Persona F2 Sintética', email,
    motivacion: 'Motivación sintética para probar inscripción y matrícula.', disponibilidad: 'Flexible', acepta_datos_sinteticos: true,
  } })
  const recruiter = await login('captacion.ia@gistar.example')
  const selector = await login('seleccion.ia@gistar.example')
  const coordinator = await login('coordinacion@gistar.example')
  const admin = await login('admin@gistar.example')
  const list = (await request(`/applications?call_id=${call}&q=${encodeURIComponent(email)}`, 200, { token: recruiter })).data
  check(list.total === 1 && list.items.length === 1, 'Exactly one persisted intake')
  const target = list.items[0]
  const path = `/applications/${target.id}`
  const policy = (await request(`/calls/${call}/selection-policy`, 200, { token: selector })).data
  check(policy.selection_quorum === 2, 'Two-person selection policy is active')
  const vote = { decision: 'admitida', reason, cohort_id: cohort }

  if (submitted.status === 201) {
    check(submitted.data.id === target.id && target.stage === 'enviada', 'Public receipt matches persisted application')
    await request(`${path}/events`, 201, { method: 'POST', token: recruiter, body: {
      tipo: 'contacto', canal: 'telefono', resultado: 'respondida', resumen: contactText,
    } })
    const outsider = await login('captacion.data@gistar.example')
    await request(`${path}/events`, 403, { method: 'POST', token: outsider, body: { tipo: 'nota', resumen: 'Synthetic denied F2 note' } })
    const invited = (await request(`${path}/preselection-decisions`, 201, { method: 'POST', token: recruiter, body: { decision: 'convocada', reason } })).data
    check(invited.from_stage === 'enviada' && invited.to_stage === 'convocada', 'Human preselection invitation persisted')
    await scoreEveryCriterion(selector, path, 'Selection')
    const first = (await request(`${path}/selection-decisions`, 202, { method: 'POST', token: selector, body: vote })).data
    check(first.state === 'pending' && first.quorum === 2 && first.votes.length === 1, 'One human approval remains pending')
    const pending = (await request(`${path}/selection-decisions`, 200, { token: selector })).data
    check(pending.items.length === 0 && pending.pending_votes.length === 1, 'No applied admission before quorum')
    const repeated = (await request(`${path}/selection-decisions`, 409, { method: 'POST', token: selector, body: vote })).data
    check(repeated.code === 'already_approved', 'Same person cannot satisfy the quorum twice')
    await scoreEveryCriterion(coordinator, path, 'Coordination')
    const applied = (await request(`${path}/selection-decisions`, 201, { method: 'POST', token: coordinator, body: vote })).data
    check(applied.decision === 'admitida' && applied.cohort_id === cohort && !applied.enrollment_id,
      'Second distinct person admits; no enrollment until the place is accepted')
  } else {
    check(target.stage === 'admitida', 'Repeat-run fixture remains admitted')
  }

  // KAN-49: the admission takes the place; selection records the accepted place, which creates the enrollment once.
  const dossierBeforeAcceptance = (await request(path, 200, { token: selector })).data
  if (submitted.status === 201) {
    if (dossierBeforeAcceptance.plaza !== 'pendiente_aceptacion') {
      throw new Error('New F2 admission must have a reserved place pending acceptance')
    }
  }
  if (dossierBeforeAcceptance.plaza === 'pendiente_aceptacion') {
    const accepted = (await request(`${path}/place-acceptance`, 201, { method: 'POST', token: selector })).data
    check(!!accepted.enrollment_id && accepted.cohort_id === cohort, 'Selection records the accepted place and the enrollment is created')
  }
  const acceptedAgain = (await request(`${path}/place-acceptance`, 200, { method: 'POST', token: selector })).data
  const acceptedHistory = (await request(path + '/selection-decisions', 200, { token: selector })).data
  check(acceptedAgain.enrollment_id === acceptedHistory.items.at(-1).enrollment_id, 'A retry returns the same acceptance and creates nothing')

  const history = (await request(`${path}/selection-decisions`, 200, { token: selector })).data
  check(history.items.length === 1 && history.pending_votes.length === 0, 'Exactly one applied decision remains')
  const decision = history.items[0]
  check(decision.decision === 'admitida' && decision.cohort_id === cohort && !!decision.enrollment_id, 'Applied history retains cohort and enrollment identity')
  const enrollment = (await request(`/enrollments/${decision.enrollment_id}/submissions`, 200, { token: admin })).data
  check(enrollment.enrollment_id === decision.enrollment_id && enrollment.cohort_id === cohort, 'Independent academic endpoint resolves persisted enrollment')
  const duplicate = (await request(`${path}/selection-decisions`, 409, { method: 'POST', token: selector, body: vote })).data
  check(duplicate.code === 'selection_ended', 'Closed selection rejects another admission')
  const after = (await request(`${path}/selection-decisions`, 200, { token: selector })).data
  check(after.items.length === 1 && after.items[0].enrollment_id === decision.enrollment_id, 'Rejected duplicate preserves enrollment')
  const dossier = (await request(path, 200, { token: selector })).data
  check(dossier.stage === 'admitida' && dossier.events.filter(e => e.tipo === 'contacto' && e.resumen === contactText).length === 1,
    'CRM contact survives the complete journey without duplication')
  check(dossier.events.every(e => e.resumen !== 'Synthetic denied F2 note'), 'Denied foreign-program write left no CRM note')
  await verifyAttendance(decision.enrollment_id, recruiter, submitted.status === 201)
  console.log('PASS · F2 HTTP admission-to-attendance journey')
} catch {
  // Never print bodies, exception text, tokens, credentials, names or email addresses.
  console.error('FAIL · F2 HTTP admission-to-attendance journey')
  process.exitCode = 1
}
