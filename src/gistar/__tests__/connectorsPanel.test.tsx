import { describe, expect, it } from 'vitest'
import { CONNECTORS } from '../components/ConnectorsPanel'

const byId = (id: string) => CONNECTORS.find((connector) => connector.id === id)!

describe('Connectors (demo) technical details', () => {
  it('names Gemini as the assistant model in use and Claude only as an alternative', () => {
    expect(byId('gemini').purpose.en).toMatch(/uses today/)
    expect(byId('claude').purpose.en).toMatch(/Not in use today/)
  })

  it('API-key connectors list no OAuth scopes', () => {
    expect(byId('gemini').scopes).toEqual([])
    expect(byId('claude').scopes).toEqual([])
  })

  it('asks only for the narrow read permissions its description promises', () => {
    expect(byId('google-drive').scopes).toEqual(['https://www.googleapis.com/auth/drive.file'])
    expect(byId('github').scopes.join(' ')).not.toMatch(/public_repo|write/)
  })
})
