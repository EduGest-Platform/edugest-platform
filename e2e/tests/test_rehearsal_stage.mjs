import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { runRehearsalStage } from '../rehearsal-stage.mjs'

test('a timed-out rehearsal stage closes its descendant and removes its profile directory', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'edugest-stage-test-'))
  try {
    const child = join(folder, 'child.mjs')
    const stage = join(folder, 'stage.mjs')
    const ready = join(folder, 'ready.json')
    writeFileSync(child, `
      import { mkdirSync, writeFileSync } from 'node:fs'
      import { createServer } from 'node:net'
      import { tmpdir } from 'node:os'
      import { join } from 'node:path'
      mkdirSync(join(tmpdir(), 'browser-profile'))
      const server = createServer()
      server.listen(0, '127.0.0.1', () => {
        writeFileSync(process.env.REHEARSAL_TEST_READY, JSON.stringify({
          port: server.address().port, directory: tmpdir(),
        }))
      })
    `)
    writeFileSync(stage, `
      import { spawn } from 'node:child_process'
      import { fileURLToPath } from 'node:url'
      spawn(process.execPath, [fileURLToPath(new URL('./child.mjs', import.meta.url))])
    `)
    const result = await runRehearsalStage(stage, {
      env: { ...process.env, REHEARSAL_TEST_READY: ready }, timeoutMs: 2000,
    })
    assert.equal(result.timedOut, true)
    const { directory, port } = JSON.parse(readFileSync(ready, 'utf8'))
    assert.equal(existsSync(directory), false)
    const server = createServer()
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, '127.0.0.1', resolve)
      })
    } finally {
      server.close()
    }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
