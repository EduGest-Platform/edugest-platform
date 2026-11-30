import { useEffect, useRef } from 'react'

/**
 * Runs `task` now and then every `everyMs`, one run at a time, and only while the tab is visible. This is how the board
 * stays up to date for several people (KAN-52 accepts refetch or polling; there is no simultaneous text editing).
 */
export function usePolling(task: (signal: AbortSignal) => Promise<void>, everyMs: number) {
  const taskRef = useRef(task)
  taskRef.current = task

  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let running = false

    async function run() {
      clearTimeout(timer)
      if (running || controller.signal.aborted) return
      if (!document.hidden) {
        running = true
        try {
          await taskRef.current(controller.signal)
        } finally {
          running = false
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void run(), everyMs)
    }

    // Coming back to the tab shows fresh data at once instead of waiting for the next turn.
    const onVisible = () => { if (!document.hidden) void run() }
    document.addEventListener('visibilitychange', onVisible)
    void run()
    return () => {
      controller.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [everyMs, task])
}
