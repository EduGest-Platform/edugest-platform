import { describeApiError, problemText } from '../../../shared/api/errors'

type Answer = { response: Response; error?: unknown; data?: unknown }

/** Runs one change of the access or setup panels and returns the message to show, or null when it was saved. */
export async function adminChange(send: () => Promise<Answer>): Promise<string | null> {
  try {
    const { response, error } = await send()
    if (response.ok) return null
    // These refusals explain which rule stopped the change, so the server sentence is what helps.
    const detail = (error as { detail?: unknown } | undefined)?.detail
    if ((response.status === 403 || response.status === 404) && typeof detail === 'string') return detail
    return problemText(describeApiError(response.status, error))
  } catch {
    return 'No se pudo confirmar el cambio. Actualiza la lista antes de repetirlo.'
  }
}
