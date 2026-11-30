// The open dossier lives in the address (?ficha=…), so the browser «back» button closes it and returns to the list,
// with its search and filters untouched.
import { useCallback, useEffect, useRef, useState } from 'react'

export const DOSSIER_PARAM = 'ficha'
const STATE_KEY = 'edugestDossier'

export function dossierUrl(current: string, id: string | null): string {
  const url = new URL(current)
  if (id) url.searchParams.set(DOSSIER_PARAM, id)
  else url.searchParams.delete(DOSSIER_PARAM)
  return url.href
}

export const dossierFromUrl = (search: string): string | null => new URLSearchParams(search).get(DOSSIER_PARAM)

/**
 * `canClose` answers whether the open dossier may be left now (it asks before discarding drafts).
 * Returns the open id and the two ways to change it.
 */
export function useDossierLocation(canClose: () => boolean) {
  const [openId, setOpenId] = useState<string | null>(() => dossierFromUrl(window.location.search))
  const openRef = useRef(openId)
  openRef.current = openId
  const canCloseRef = useRef(canClose)
  canCloseRef.current = canClose

  useEffect(() => {
    function followHistory() {
      const next = dossierFromUrl(window.location.search)
      const open = openRef.current
      if (open && next !== open && !canCloseRef.current()) {
        // The person chose to stay: put the dossier back in the address.
        window.history.pushState({ [STATE_KEY]: true }, '', dossierUrl(window.location.href, open))
        return
      }
      setOpenId(next)
    }
    window.addEventListener('popstate', followHistory)
    return () => window.removeEventListener('popstate', followHistory)
  }, [])

  // Leaving the screen must not leave a dossier in the address of another one.
  useEffect(() => () => {
    if (dossierFromUrl(window.location.search)) {
      window.history.replaceState(null, '', dossierUrl(window.location.href, null))
    }
  }, [])

  const open = useCallback((id: string) => {
    window.history.pushState({ [STATE_KEY]: true }, '', dossierUrl(window.location.href, id))
    setOpenId(id)
  }, [])

  /** Called by the dossier itself, after it has already asked about drafts. */
  const close = useCallback(() => {
    setOpenId(null)
    const openedHere = (window.history.state as Record<string, unknown> | null)?.[STATE_KEY] === true
    openRef.current = null
    if (openedHere) window.history.back()
    else window.history.replaceState(null, '', dossierUrl(window.location.href, null))
  }, [])

  return { openId, open, close }
}
