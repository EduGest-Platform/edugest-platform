import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { dataSourceFor } from '../../shared/api/config'
import {
  MAX_FILE_BYTES, base64FromDataUrl, emptyUploadForm, hasAcceptedExtension, searchText, titleFromFileName, uploadBody, uploadedText,
  validateUpload, type KnowledgeDocument,
} from '../assistantDocuments'
import { menuFor } from '../config'
import { DocumentTable } from '../views/api/ApiAssistantDocuments'

const doc = (over: Partial<KnowledgeDocument> = {}): KnowledgeDocument => ({
  id: '00000000-0000-0000-0000-000000000001', source_key: 'WEB1', title: 'Brief del taller', version: 'v1', status: 'vigente',
  origin: 'web', valid_from: '2026-12-01', valid_until: null, chunks: 2, embedded: true, updated_at: '2026-12-01T10:00:00Z',
  can_retire: true, can_delete: false, ...over,
})
const ready = { ...emptyUploadForm('Brief del taller'), syntheticConfirmed: true }
const file = { name: 'brief.pdf', size: 1000 }

describe('who gets the «Documentos del asistente» screen (KAN-63)', () => {
  it('is offered with the server to teachers, coordination and administration only', () => {
    for (const role of ['docente', 'coordinacion', 'admin'] as const) {
      expect(menuFor(role, true)).toContain('documentos')
      expect(dataSourceFor('documentos', true, role)).toBe('api')
    }
    for (const role of ['coder', 'aspirante', 'seleccion', 'fundacion'] as const) expect(menuFor(role, true)).not.toContain('documentos')
  })

  it('does not exist in the local prototype', () => {
    expect(menuFor('docente', false)).not.toContain('documentos')
  })
})

describe('upload form', () => {
  it('accepts a PDF, a Markdown or a text file with a title and the synthetic confirmation', () => {
    expect(validateUpload(file, ready)).toEqual({})
    expect(hasAcceptedExtension('Calendario.MD')).toBe(true)
    expect(hasAcceptedExtension('notas.docx')).toBe(false)
  })

  it('explains each problem next to its field', () => {
    expect(Object.keys(validateUpload(null, emptyUploadForm())).sort()).toEqual(['doc-file', 'doc-synthetic', 'doc-title'])
    expect(validateUpload({ name: 'notas.docx', size: 10 }, ready)['doc-file']).toMatch(/PDF/)
    expect(validateUpload({ name: 'grande.pdf', size: MAX_FILE_BYTES + 1 }, ready)['doc-file']).toMatch(/5 MB/)
    expect(validateUpload({ name: 'vacio.txt', size: 0 }, ready)['doc-file']).toMatch(/vacío/)
    expect(validateUpload(file, { ...ready, validFrom: '2026-12-10', validUntil: '2026-12-01' })['doc-until']).toMatch(/anterior/)
  })

  it('proposes a title from the file name', () => {
    expect(titleFromFileName('brief_taller-visualizacion.pdf')).toBe('Brief taller visualizacion')
  })

  it('builds the request without the data URL prefix and with empty dates as null', () => {
    expect(base64FromDataUrl('data:application/pdf;base64,QUJD')).toBe('QUJD')
    expect(uploadBody(file, 'QUJD', ready)).toEqual({
      file_name: 'brief.pdf', content_base64: 'QUJD', title: 'Brief del taller', valid_from: null, valid_until: null,
      replaces_document_id: null, synthetic_confirmed: true,
    })
    expect(uploadBody(file, 'QUJD', ready, 'abc').replaces_document_id).toBe('abc')
  })
})

describe('messages', () => {
  it('says when the assistant can use a new document and when it searches only by words', () => {
    expect(uploadedText({ document: doc(), replaced: null, embedding_error: null })).toMatch(/subido como WEB1/)
    expect(uploadedText({ document: doc(), replaced: null, embedding_error: 'http_429' })).toMatch(/solo por palabras/)
    expect(uploadedText({ document: doc({ version: 'v2' }), replaced: doc({ status: 'obsoleto' }), embedding_error: null }))
      .toMatch(/versión v1 queda retirada/)
    expect(searchText(doc({ status: 'obsoleto' }))).toBe('El asistente no lo usa')
  })
})

describe('document table', () => {
  const render = (items: KnowledgeDocument[], canUpload: boolean) =>
    renderToStaticMarkup(<DocumentTable items={items} canUpload={canUpload} onNewVersion={() => {}} onChanged={() => {}} />)

  it('offers retire and a new version on a valid web document to the teaching team', () => {
    const html = render([doc()], true)
    expect(html).toContain('Retirar')
    expect(html).toContain('Subir versión nueva')
    expect(html).not.toContain('Borrar')
  })

  it('offers delete only once the document is retired', () => {
    const html = render([doc({ status: 'obsoleto', can_retire: false, can_delete: true })], true)
    expect(html).toContain('Borrar')
    expect(html).not.toContain('Retirar')
  })

  it('shows corpus documents and the read-only view of coordination without actions', () => {
    const html = render([doc({ origin: 'corpus', source_key: 'A1', can_retire: false }), doc({ can_retire: false })], false)
    expect(html).toContain('Del repositorio')
    expect(html).not.toContain('Retirar')
    expect(html).not.toContain('Subir versión nueva')
    expect(html.match(/Sin acciones/g)).toHaveLength(2)
  })
})
