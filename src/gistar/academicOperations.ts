/** Convert Madrid wall time without depending on the browser's own time zone. */
const madrid = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function madridDeadline(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('Indica una fecha y hora válidas de Madrid.')
  const wall = Date.parse(value + 'Z')
  const matches = [1, 2].map(offset => new Date(wall - offset * 3_600_000))
    .filter(date => Number.isFinite(date.getTime()) && madrid.format(date).replace(' ', 'T') === value)
  if (matches.length !== 1) throw new Error('Esa hora no existe o se repite por el cambio de hora de Madrid. Elige otra hora.')
  return matches[0].toISOString()
}

export function assignmentPayload(title: string, description: string, deadline: string, link: string) {
  const trimmedTitle = title.trim()
  if (trimmedTitle.length < 3 || trimmedTitle.length > 160) throw new Error('El título debe tener entre 3 y 160 caracteres.')
  let text = description.trim()
  if (link.trim()) {
    let url: URL
    try { url = new URL(link.trim()) } catch { throw new Error('El enlace debe ser una dirección HTTPS válida.') }
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Usa HTTPS sin credenciales en el enlace.')
    text += `${text ? '\n\n' : ''}Enlace de la actividad: ${url.href}`
  }
  if (text.length > 4000) throw new Error('La descripción y el enlace no pueden superar 4000 caracteres.')
  return { title: trimmedTitle, description: text, due_at: madridDeadline(deadline), status: 'published' as const }
}
