import type { Schemas } from '../shared/api/client'

/**
 * KAN-63 (T60): the teaching team uploads, retires and deletes the documents the assistant answers from.
 * The server decides everything (permissions, formats, personal data); these rules only decide what the screen offers
 * and catch obvious mistakes before sending a file.
 */

export type KnowledgeDocument = Schemas['KnowledgeDocumentOut']

export const ACCEPTED_EXTENSIONS = ['.pdf', '.md', '.txt'] as const
export const ACCEPT_ATTRIBUTE = '.pdf,.md,.txt,application/pdf,text/markdown,text/plain'
export const MAX_FILE_BYTES = 5 * 1024 * 1024
export const TITLE_MIN = 3
export const TITLE_MAX = 200

export interface UploadFormState {
  title: string
  validFrom: string
  validUntil: string
  syntheticConfirmed: boolean
}

export const emptyUploadForm = (title = ''): UploadFormState => ({ title, validFrom: '', validUntil: '', syntheticConfirmed: false })

/** File name without the extension, as a first proposal for the title. */
export function titleFromFileName(name: string): string {
  const words = name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX)
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function hasAcceptedExtension(name: string): boolean {
  const lower = name.trim().toLowerCase()
  return ACCEPTED_EXTENSIONS.some((extension) => lower.endsWith(extension))
}

/** Field id → message in plain Spanish. Empty when the file can be sent. */
export function validateUpload(
  file: { name: string; size: number } | null,
  form: UploadFormState,
): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!file) errors['doc-file'] = 'Elige un archivo PDF, .md o .txt.'
  else if (!hasAcceptedExtension(file.name)) errors['doc-file'] = 'Solo se admiten documentos PDF, Markdown (.md) o de texto (.txt).'
  else if (file.size === 0) errors['doc-file'] = 'El archivo está vacío.'
  else if (file.size > MAX_FILE_BYTES) errors['doc-file'] = 'El archivo supera el máximo de 5 MB.'
  const title = form.title.trim()
  if (title.length < TITLE_MIN) errors['doc-title'] = `Escribe un título de al menos ${TITLE_MIN} caracteres.`
  else if (title.length > TITLE_MAX) errors['doc-title'] = `El título puede tener como mucho ${TITLE_MAX} caracteres.`
  if (form.validFrom && form.validUntil && form.validUntil < form.validFrom)
    errors['doc-until'] = 'La fecha de fin no puede ser anterior a la de inicio.'
  if (!form.syntheticConfirmed) errors['doc-synthetic'] = 'Confirma que el documento solo contiene datos ficticios.'
  return errors
}

export function uploadBody(
  file: { name: string },
  contentBase64: string,
  form: UploadFormState,
  replacesDocumentId?: string,
): Schemas['KnowledgeUpload'] {
  return {
    file_name: file.name,
    content_base64: contentBase64,
    title: form.title.trim(),
    valid_from: form.validFrom || null,
    valid_until: form.validUntil || null,
    replaces_document_id: replacesDocumentId ?? null,
    synthetic_confirmed: true,
  }
}

/** Base64 of the file without the «data:...;base64,» prefix that FileReader adds. */
export function base64FromDataUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(',')
  return comma === -1 ? dataUrl : dataUrl.slice(comma + 1)
}

export function readFileAsBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(base64FromDataUrl(String(reader.result ?? '')))
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsDataURL(file)
  })
}

export const ORIGIN_TEXT: Record<KnowledgeDocument['origin'], string> = {
  corpus: 'Del repositorio',
  web: 'Subido desde la web',
}

export const STATUS_TEXT: Record<KnowledgeDocument['status'], string> = {
  vigente: 'Vigente',
  obsoleto: 'Retirado',
}

export function searchText(doc: KnowledgeDocument): string {
  if (doc.status !== 'vigente') return 'El asistente no lo usa'
  return doc.embedded ? 'Búsqueda por significado y palabras' : 'Búsqueda solo por palabras'
}

export function formatDay(iso: string | null | undefined): string {
  if (!iso) return 'sin fecha de fin'
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}

/** What to tell the person after an upload, in plain Spanish. */
export function uploadedText(result: Schemas['KnowledgeUploadOut']): string {
  const doc = result.document
  const base = result.replaced
    ? `Versión ${doc.version} de «${doc.title}» subida. La versión ${result.replaced.version} queda retirada.`
    : `«${doc.title}» subido como ${doc.source_key}. El asistente ya puede usarlo.`
  return result.embedding_error
    ? `${base} No se pudieron calcular los embeddings: de momento se busca solo por palabras.`
    : base
}
