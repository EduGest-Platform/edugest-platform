/**
 * KAN-63 (T60): a teacher uploads, versions, retires and deletes an assistant document from the web; coordination
 * only reads the list and a coder never gets the tab. Synthetic data only, against local services.
 */
import { check, errors, finish, newBrowser, sleep } from './cdp.mjs'

const web = new URL(process.env.WEB_URL ?? 'http://localhost:8443/')
if (web.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(web.hostname)
    || web.username || web.password || !process.env.GISTAR_DEMO_PASSWORD) throw new Error('Use local synthetic services')

function requireCheck(label, ok) {
  check(label, Boolean(ok))
  if (!ok) throw new Error(label)
}

const title = 'Brief sintético del taller ' + crypto.randomUUID().slice(0, 8)
const text = `# ${title}\n\nLa entrega del taller sintético es el viernes a las 18:00 y se sube el cuaderno con tres gráficas.`

/** Puts a synthetic file into the file input the way a person choosing it would. */
const chooseFile = (name, content) => `(() => {
  const input = document.querySelector('#doc-file')
  if (!input) return false
  const transfer = new DataTransfer()
  transfer.items.add(new File([${JSON.stringify(content)}], ${JSON.stringify(name)}, { type: 'text/markdown' }))
  input.files = transfer.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`
const row = (version) => `[...document.querySelectorAll('main tbody tr')].find(tr =>
  tr.textContent.includes(${JSON.stringify(title)}) && tr.textContent.includes(${JSON.stringify(version)}))`
const rowHas = (version, words) => `(() => { const tr = ${row(version)}; return !!tr && tr.textContent.includes(${JSON.stringify(words)}) })()`
const clickInRow = (version, label) => `(() => {
  const button = [...(${row(version)}?.querySelectorAll('button') ?? [])].find(b => b.textContent.trim() === ${JSON.stringify(label)} && !b.disabled)
  if (!button) return false
  button.click()
  return true
})()`

/**
 * Earlier journeys in the same CI job add cohorts (prepare-f2.py creates COH-E2E-F2, starting in January, and assigns the
 * demo teacher to it), so the first cohort of the list is not always COH-IA. The corpus documents belong to COH-IA:
 * choose it explicitly instead of relying on the order.
 */
async function openIaCohort(page) {
  return await page.nav('Documentos del asistente') && await page.waitFor(`!!document.querySelector('#doc-cohort option[value="COH-IA"]')`)
    && await page.set('#doc-cohort', 'COH-IA') && await page.ev(`document.querySelector('#doc-cohort').value === 'COH-IA'`)
    && await page.waitText('Documentos de la cohorte')
}

const teacher = await newBrowser()
try {
  await teacher.goto(web.href)
  await teacher.login('docente@gistar.example')
  requireCheck('The teacher opens «Documentos del asistente» on the IA cohort', await openIaCohort(teacher))
  requireCheck('Corpus documents are listed and read only', await teacher.waitText('Del repositorio'))

  requireCheck('The form refuses an upload without a file or the synthetic confirmation',
    await teacher.click('Subir documento') && await teacher.waitFor(`!!document.querySelector('form[aria-label="Subir documento"]')`)
    && await teacher.ev(`document.querySelector('form[aria-label="Subir documento"] button[type=submit]').click() || true`)
    && await teacher.waitText('Elige un archivo PDF, .md o .txt.') && await teacher.waitText('Confirma que el documento solo contiene datos ficticios.'))

  await teacher.ev(chooseFile('brief-taller.md', text))
  await teacher.set('#doc-title', title)
  await teacher.ev(`document.querySelector('#doc-synthetic').click()`)
  await teacher.ev(`document.querySelector('form[aria-label="Subir documento"] button[type=submit]').click()`)
  requireCheck('An upload is listed as valid and announced', await teacher.waitText('El asistente ya puede usarlo', 15000)
    && await teacher.waitFor(rowHas('v1', 'Vigente')))

  requireCheck('A new version retires the previous one in the same step',
    await teacher.ev(clickInRow('v1', 'Subir versión nueva')) && await teacher.waitText('Versión nueva de')
    && await teacher.ev(chooseFile('brief-taller-v2.md', text + '\n\nSe amplía el plazo al sábado.'))
    && await teacher.ev(`document.querySelector('#doc-synthetic').click() || true`)
    && await teacher.ev(`document.querySelector('form[aria-label="Subir documento"] button[type=submit]').click() || true`)
    && await teacher.waitText('queda retirada', 15000)
    && await teacher.waitFor(rowHas('v2', 'Vigente')) && await teacher.waitFor(rowHas('v1', 'Retirado')))

  requireCheck('Retiring asks first and then takes the document out',
    await teacher.ev(clickInRow('v2', 'Retirar')) && await teacher.waitText('El asistente dejará de usarlo al momento')
    && await teacher.click('Confirmar retirada') && await teacher.waitFor(rowHas('v2', 'Retirado')))

  requireCheck('Only a retired document can be deleted, after confirming',
    await teacher.ev(clickInRow('v1', 'Borrar')) && await teacher.waitText('no se puede deshacer')
    && await teacher.click('Confirmar borrado') && await teacher.waitText('borrado.')
    && await teacher.waitFor(`!(${row('v1')})`))
  requireCheck('No uncaught browser errors for the teacher', errors.length === 0)
} catch (error) {
  check('Teacher journey', false, error.message)
}

const coordination = await newBrowser()
try {
  await coordination.goto(web.href)
  await coordination.login('coordinacion@gistar.example')
  requireCheck('Coordination reads the list without upload or retire',
    await openIaCohort(coordination) && await coordination.waitText('Del repositorio') && await sleep(300) === undefined
    && !(await coordination.ev(`[...document.querySelectorAll('main button')].some(b => ['Subir documento', 'Retirar', 'Borrar'].includes(b.textContent.trim()))`)))
} catch (error) {
  check('Coordination journey', false, error.message)
}

const coder = await newBrowser()
try {
  await coder.goto(web.href)
  await coder.login('coder-01@example.test')
  requireCheck('A coder never gets the tab',
    await coder.waitFor(`!!document.querySelector('nav[aria-label="Navegación principal"]')`)
    && !(await coder.ev(`document.querySelector('nav[aria-label="Navegación principal"]').textContent.includes('Documentos del asistente')`)))
} catch (error) {
  check('Coder journey', false, error.message)
}

finish()
