/** Check shared controls and language metadata in the local synthetic demo. */
import { check, errors, finish, newBrowser, sleep } from './cdp.mjs'

const web = process.env.WEB_URL ?? 'http://localhost:4173/'
const page = await newBrowser()
const buttons = {
  primary: 'main button.bg-action-primary',
  ghost: '[role=dialog] button.bg-action-quiet',
  success: '[role=dialog] button.bg-action-success:not(:disabled)',
  subtle: '[role=dialog] button.bg-transparent:not(:disabled)',
}
const ratio = (first, second) => {
  const light = color => color.match(/[\d.]+/g).slice(0, 3).map(x => Number(x) / 255)
    .map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
    .reduce((sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i], 0)
  const levels = [light(first), light(second)].sort((a, b) => b - a)
  return (levels[0] + 0.05) / (levels[1] + 0.05)
}

async function measure(selector) {
  return page.ev(`(() => {
    const button = document.querySelector(${JSON.stringify(selector)})
    if (!button) return null
    const style = getComputedStyle(button)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const pixels = canvas.getContext('2d', { willReadFrequently: true })
    const surfaces = []
    for (let element = button; element; element = element.parentElement) {
      surfaces.unshift(getComputedStyle(element).backgroundColor)
    }
    for (const background of surfaces) {
      pixels.fillStyle = background
      pixels.fillRect(0, 0, 1, 1)
    }
    const background = pixels.getImageData(0, 0, 1, 1).data.slice(0, 3).join(',')
    pixels.fillStyle = style.color
    pixels.fillRect(0, 0, 1, 1)
    const foreground = pixels.getImageData(0, 0, 1, 1).data.slice(0, 3).join(',')
    return { foreground, background }
  })()`)
}

async function hoverButton(selector) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const clearHover = await page.hover(selector)
    await sleep(250)
    if (await page.ev(`document.querySelector(${JSON.stringify(selector)})?.matches(':hover')`)) {
      return clearHover
    }
    await clearHover()
  }
  throw new Error(`Pointer could not reach ${selector}`)
}

async function verifyContrast(selector, label) {
  const colors = await measure(selector)
  const contrast = colors ? ratio(colors.foreground, colors.background) : 0
  check(label, contrast >= 4.5, colors
    ? `${colors.foreground} / ${colors.background} = ${contrast.toFixed(2)}:1` : 'button unavailable')
  return colors?.background
}

try {
  await page.initScript(`window.confirm = () => true
    localStorage.setItem('edugest.theme', 'dark')`)
  await page.emulateMotion(390, 844, false)
  await page.emulateColorScheme('dark')
  await page.goto(web)
  const themeButton = '#header-controls button[aria-label="Modo noche"], #header-controls button[aria-label="Night mode"]'
  const toggleTheme = () => page.ev(`document.querySelector('${themeButton}')?.click()`)
  if (!await page.waitFor(`!!document.querySelector('${themeButton}')`)) throw new Error('Appearance controls unavailable')
  check('Header settings start collapsed', await page.ev(`!document.querySelector('#header-controls').open`))
  await page.ev(`document.querySelector('#header-controls summary').click()`)
  check('Header settings can be expanded', await page.ev(`document.querySelector('#header-controls').open && document.querySelector('#role').getBoundingClientRect().height > 0`))
  await page.ev(`document.querySelector('#header-controls summary').click()`)
  check('Header settings hide controls when collapsed', await page.ev(`!document.querySelector('#header-controls').open && document.querySelector('#role').getBoundingClientRect().height === 0`))
  await page.ev(`document.querySelector('#header-controls summary').click()`)
  check('Mobile starts in light mode with dark OS preference and old dark setting', await page.ev(`
    matchMedia('(prefers-color-scheme: dark)').matches && localStorage.getItem('edugest.theme') === 'dark' &&
    document.documentElement.dataset.theme === 'light'`))
  check('Compact controls fit at mobile width with 32px targets', await page.ev(`(() => {
    const controls = document.querySelector('#header-controls section')
    const bounds = controls.getBoundingClientRect()
    return innerWidth === 390 && bounds.width <= 120 && bounds.left >= 0 && bounds.right <= innerWidth &&
      [...controls.querySelectorAll('button')].every(button => button.getBoundingClientRect().width >= 32)
  })()`))
  for (const theme of ['light', 'dark']) {
    check(`${theme} theme active`, await page.ev(`document.documentElement.dataset.theme === '${theme}'`))
    await verifyContrast(themeButton, `${theme} theme control`)
    await page.set('#role', 'admin')
    await page.nav('Inicio')
    for (const language of ['ES', 'EN']) {
      await page.click(language)
      const heading = language === 'EN' ? 'Welcome to EduGest' : 'Bienvenida a EduGest'
      check(`${theme} ${language} dashboard copy`, await page.waitText(heading) &&
        await page.ev(`document.querySelector('main h1')?.closest('[lang]')?.lang === '${language.toLowerCase()}'`))
      await verifyContrast('main h1', `${theme} ${language} dashboard heading`)
      await verifyContrast('main .tabular-nums', `${theme} ${language} dashboard KPI value`)
      await verifyContrast('main section button', `${theme} ${language} dashboard shortcut`)
      await verifyContrast('#header-controls section button[aria-pressed="true"]', `${theme} ${language} selected language`)
      await verifyContrast('#header-controls section button[aria-pressed="false"]', `${theme} ${language} unselected language`)
      await sleep(250)
      await verifyContrast('aside nav button[aria-current="page"]', `${theme} ${language} current tab`)
    }
    await page.click('ES')
    await page.set('#role', 'docente')
    check(`${theme} teacher dashboard content`, await page.waitText('Panel docente'))
    await verifyContrast('main .tabular-nums', `${theme} teacher dashboard KPI value`)
    await verifyContrast('#td-coh', `${theme} cohort selector`)
    await verifyContrast('main figure figcaption', `${theme} chart legend`)
    const lastCohort = await page.ev("document.querySelector('#td-coh').options[1]?.value")
    if (lastCohort) await page.set('#td-coh', lastCohort)
    const cohortBefore = await page.ev("document.querySelector('#td-coh').value")
    await page.click('EN')
    check(`${theme} teacher selector survives language change`, await page.waitText('Teacher dashboard') &&
      await page.ev(`document.querySelector('#td-coh')?.value === ${JSON.stringify(cohortBefore)}`))
    for (const width of [320, 390]) {
      await page.emulateMotion(width, 844, true)
      check(`${theme} teacher dashboard fits at ${width}px`, await page.ev(`(() => {
        const root = document.documentElement
        const controls = document.querySelector('#header-controls section').getBoundingClientRect()
        return root.scrollWidth === root.clientWidth && controls.right <= root.clientWidth
      })()`))
    }
    await page.click('ES')
    await page.emulateMotion(1280, 900, false)
    if (!await page.nav('Rúbricas') || !await page.waitText('Nueva versión')) throw new Error('Rubric view unavailable')
    const primaryDefault = await verifyContrast(buttons.primary, `${theme} primary default`)
    const clearPrimaryHover = await hoverButton(buttons.primary)
    const primaryHover = await verifyContrast(buttons.primary, `${theme} primary hover`)
    check(`${theme} primary changes on hover`, primaryDefault !== primaryHover)
    await clearPrimaryHover()
    await sleep(250)
    if (!await page.click('Duplicar') || !await page.waitText('Guardar borrador')) throw new Error('Rubric form unavailable')
    for (const variant of ['ghost', 'success', 'subtle']) {
      const selector = buttons[variant]
      const defaultBackground = await verifyContrast(selector, `${theme} ${variant} default`)
      const clearHover = await hoverButton(selector)
      const hoverBackground = await verifyContrast(selector, `${theme} ${variant} hover`)
      check(`${theme} ${variant} changes on hover`, defaultBackground !== hoverBackground)
      await clearHover()
      await sleep(250)
    }
    await page.ev(`document.querySelector('[role=dialog] [aria-label="Cerrar"]').focus()`)
    await page.tab()
    await page.ev(`document.querySelector(${JSON.stringify(buttons.ghost)}).focus()`)
    const focused = await page.ev(`(() => {
      const element = document.activeElement
      return element.matches(':focus-visible') && getComputedStyle(element).outlineStyle === 'solid'
    })()`)
    check(`${theme} keyboard focus remains visible`, focused)
    check(`${theme} disabled control has distinct styling`, await page.ev(`(() => {
      const control = document.querySelector('[role=dialog] button:disabled')
      return control && getComputedStyle(control).opacity === '0.5' && getComputedStyle(control).cursor === 'not-allowed'
    })()`))
    if (process.env.APPEARANCE_SHOTS) await page.shot(`${process.env.APPEARANCE_SHOTS}/appearance-${theme}.png`)
    await page.ev(`document.querySelector('[role=dialog] [aria-label="Cerrar"]').click()`)
    if (theme === 'light') await toggleTheme()
  }
  await page.click('EN')
  check('English chrome and Spanish screen carry their own language metadata', await page.ev(`(() => {
    const nav = document.querySelector('nav[aria-label="Main navigation"]')
    const heading = document.querySelector('main h1')
    return document.documentElement.lang === 'es' && nav?.lang === 'en' &&
      nav.textContent.includes('Rubrics') && heading?.closest('[lang]')?.lang === 'es' &&
      heading.textContent.includes('Rúbricas')
  })()`))
  await page.reload()
  if (!await page.waitFor(`!!document.querySelector('#header-controls summary')`)) throw new Error('Header settings unavailable after reload')
  await page.ev(`document.querySelector('#header-controls summary').click()`)
  check('Reload retains language and resets the theme without changing the document language', await page.waitText('Teacher dashboard') && await page.ev(`(() => {
    const controls = document.querySelector('section[aria-label="Appearance preferences"]')
    return document.documentElement.lang === 'es' && document.documentElement.dataset.theme === 'light' &&
      controls?.querySelector('button[lang=en]')?.getAttribute('aria-pressed') === 'true'
  })()`))
  await page.click('ES')
  check('Spanish chrome and Spanish screen restore matching language', await page.ev(`
    document.querySelector('nav[aria-label="Navegación principal"]')?.lang === 'es' &&
    document.documentElement.lang === 'es'`))
  if (!await page.set('#role', 'docente') || !await page.nav('Alumnado') ||
      !await page.ev("!!document.querySelector('main [role=progressbar] > span')")) {
    throw new Error('Teacher progress view unavailable')
  }
  for (const width of [1280, 390]) {
    for (const reduce of [false, true]) {
      await page.emulateMotion(width, 844, reduce)
      check(`Motion preference at ${width}px (${reduce ? 'reduced' : 'normal'})`, await page.ev(`(() => {
        const reduce = ${reduce}
        const main = document.querySelector('main')
        const nav = document.querySelector('nav[aria-label="Navegación principal"] button')
        const button = Array.from(main.querySelectorAll('button')).find(el => el.classList.contains('motion-safe:duration-200'))
        const progress = main.querySelector('[role=progressbar] > span')
        if (![nav, button, progress].every(Boolean) || innerWidth !== ${width}) return false
        const hasTransition = el => getComputedStyle(el).transitionDuration.split(',').some(value => parseFloat(value) > 0)
        return matchMedia('(prefers-reduced-motion: reduce)').matches === reduce &&
          (getComputedStyle(main).animationName !== 'none') === !reduce &&
          [nav, button, progress].every(el => hasTransition(el) === !reduce)
      })()`))
    }
  }
  check('No uncaught browser errors', errors.length === 0)
} catch (error) {
  check('Appearance journey', false, error.message)
} finally {
  finish()
}
