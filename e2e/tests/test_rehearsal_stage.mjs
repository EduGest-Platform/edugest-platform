import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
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

const runFile = promisify(execFile)
const rehearsal = fileURLToPath(new URL('../demo-rehearsal.mjs', import.meta.url))

async function servePreflightFixture(t, respond) {
  const paths = []
  const server = createHttpServer((request, response) => {
    paths.push(request.url)
    respond(response)
  })
  t.after(() => new Promise(resolve => {
    server.close(resolve)
    server.closeAllConnections()
  }))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return { origin: `http://127.0.0.1:${server.address().port}/`, paths }
}

const preflightCases = [
  { title: 'HTML comes with a non-success status', webType: 'text/html', webStatus: 503, health: '{"status":"ok","database":"ok"}', blocked: 'web', ready: 'API and database' },
  { title: 'the API redirects instead of reporting local health', webType: 'text/html', apiRedirect: '/moved', health: '{"status":"ok","database":"ok"}', blocked: 'API and database', ready: 'web' },
  { title: 'PostgreSQL reports not ready', webType: 'text/html', health: '{"status":"ok","database":"down"}', blocked: 'API and database', ready: 'web' },
  { title: 'the web endpoint is not HTML', webType: 'text/plain', health: '{"status":"ok","database":"ok"}', blocked: 'web', ready: 'API and database' },
  { title: 'API health is not valid JSON', webType: 'text/html', health: 'not JSON', blocked: 'API and database', ready: 'web' },
]

for (const { title, webType, webStatus = 200, apiRedirect, health, blocked, ready } of preflightCases) {
  test(`rehearsal leaves every stage NOT_RUN when ${title}`, async t => {
    const web = await servePreflightFixture(t, response => {
      response.writeHead(webStatus, { 'content-type': webType }).end('<!doctype html>')
    })
    const api = await servePreflightFixture(t, response => {
      if (apiRedirect && response.req.url === '/health') {
        response.writeHead(302, { location: apiRedirect }).end()
        return
      }
      response.writeHead(200, { 'content-type': 'application/json' }).end(health)
    })
    await assert.rejects(runFile(process.execPath, [rehearsal], {
      env: {
        ...process.env,
        WEB_URL: web.origin,
        GISTAR_API: api.origin,
        GISTAR_E2E_FIXTURE: 'disposable-synthetic',
        GISTAR_DEMO_PASSWORD: 'synthetic-preflight-test',
      },
      timeout: 10_000,
    }), error => {
      assert.equal(error.code, 1)
      assert.ok(error.stdout.includes(`Preflight ${blocked}: BLOCKED`))
      assert.ok(error.stdout.includes(`Preflight ${ready}: READY`))
      assert.match(error.stderr, /Rehearsal blocked before the first stage/)
      assert.equal(error.stdout.match(/: NOT_RUN$/gm)?.length, 4)
      assert.doesNotMatch(error.stdout, /— (PASSED|FAILED)/)
      assert.match(error.stdout, /Remaining budget: 900\.00 s/)
      return true
    })
    assert.deepEqual(web.paths, ['/'])
    assert.deepEqual(api.paths, ['/health'])
  })
}
