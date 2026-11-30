// KAN-42: the public form gained required fields, a course test and two conditions.
// Every journey that sends the form calls this after filling name, email and motivation, so the scripts stay short.
// No import of cdp.mjs: some journeys load it only after their own safety checks.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const FIELDS = {
  '#ins-phone': '+34 600 000 000',
  '#ins-year': '1998',
  '#ins-nationality': 'ES',
  '#ins-birth-country': 'ES',
  '#ins-gender': 'prefiero_no_decirlo',
  '#ins-province': 'Madrid',
  '#ins-hours': '20',
}

/** Fills the extended fields, answers every test question with «Todavía no lo sé» and ticks the conditions. */
export async function completeExtendedForm(page) {
  for (const [selector, value] of Object.entries(FIELDS)) {
    if (!(await page.set(selector, value))) return false
  }
  // The course test loads after the course is chosen; a course without a test shows a sentence instead.
  for (let i = 0; i < 50; i++) {
    const ready = await page.ev(`!document.body.innerText.includes('Cargando la prueba de nivel')`)
    if (ready) break
    await sleep(200)
  }
  return page.ev(`(() => {
    const tick = (el) => { if (el && !el.checked) el.click(); return !!el }
    document.querySelectorAll('input[type=radio][value="no_lo_se"]').forEach((radio) => radio.click())
    const none = [...document.querySelectorAll('#ins-situation-group label')].find((l) => l.textContent.includes('Ninguna de las anteriores'))
    return tick(none?.querySelector('input')) && tick(document.querySelector('#ins-terms')) && tick(document.querySelector('#ins-synthetic'))
  })()`)
}
