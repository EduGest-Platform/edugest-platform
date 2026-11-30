import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export async function runRehearsalStage(script, { env, timeoutMs }) {
  const temporary = mkdtempSync(join(tmpdir(), 'edugest-rehearsal-'))
  const windows = process.platform === 'win32'
  let child
  let timer
  let timedOut = false

  function stopProcessTree() {
    if (!child?.pid) return
    if (windows) {
      if (child.exitCode === null && child.signalCode === null) {
        const result = spawnSync('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
          stdio: 'ignore', timeout: 5000, windowsHide: true,
        })
        if (result.status !== 0) child.kill('SIGKILL')
      }
    } else {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch (error) {
        if (error.code !== 'ESRCH') throw error
      }
    }
  }

  try {
    child = spawn(process.execPath, [script], {
      env: { ...env, TMPDIR: temporary, TEMP: temporary, TMP: temporary },
      stdio: 'inherit',
      detached: !windows,
    })
    const result = await new Promise(resolve => {
      let error
      child.once('error', failure => { error = failure })
      child.once('close', (status, signal) => resolve({ status, signal, error }))
      timer = setTimeout(() => {
        timedOut = true
        stopProcessTree()
      }, timeoutMs)
    })
    return { ...result, timedOut }
  } finally {
    clearTimeout(timer)
    try {
      stopProcessTree()
    } finally {
      rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }
  }
}
