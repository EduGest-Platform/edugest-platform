import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { demoChangeNotice } from '../components/ProfilePanel'

describe('Perfil y seguridad (demo change requests)', () => {
  it('says plainly that nothing was sent or changed, in both languages', () => {
    expect(demoChangeNotice(false)).toMatch(/no se ha enviado ni cambiado nada/)
    expect(demoChangeNotice(true)).toBe('Demo: nothing was sent or changed. This is not available in EduGest yet.')
  })

  it('makes no request, shows no password field and uses no clipboard', () => {
    const source = readFileSync(new URL('../components/ProfilePanel.tsx', import.meta.url), 'utf8')
    expect(source).not.toMatch(/\bapi\.|fetch\(|clipboard|type="password"|mailto:/)
  })
})
