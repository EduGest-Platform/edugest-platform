import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { EMAIL_OFF_TEXT, NotificationSections, isEmailOff } from '../views/api/AcademicEmail'
import { AuditRow, mayRequestApplicationList } from '../views/api/ApiAdmissions'

const TARGET = '1e45499b-7c2d-4f6a-9b1e-3a5c8d2f4e60'
const ACTOR = '9f8e7d6c-5b4a-4321-8fed-cba987654321'

const auditEvent = {
  id: 'a1b2c3d4-0000-4000-8000-000000000001',
  at: '2026-12-02T10:46:00Z',
  action: 'enrollment.documentation_accredited',
  actor_roles: 'admin',
  actor_user_id: ACTOR,
  target_type: 'enrollment',
  target_id: TARGET,
  meta: { state: 'accredited', version: 2, cohort_id: 'COH-IA-2027A', call_id: 'CONV-IA-2027A', reason_code: 'review', attempts: 3 },
}

describe('audit row', () => {
  const html = renderToStaticMarkup(<table><tbody><AuditRow event={auditEvent} /></tbody></table>)

  it('keeps the readable summary', () => {
    expect(html).toContain('Documentación acreditada')
    expect(html).toContain('y 2 más')
  })

  it('keeps the full record for whoever audits: whole identifiers and every metadata field', () => {
    expect(html).toContain('Ver datos técnicos')
    expect(html).toContain(TARGET)
    expect(html).toContain(ACTOR)
    expect(html).toContain(auditEvent.id)
    for (const key of Object.keys(auditEvent.meta)) expect(html).toContain(`&quot;${key}&quot;`)
    expect(html).toContain('&quot;attempts&quot;: 3')
  })
})

describe('academic email with sending switched off', () => {
  const sections = (emailOff: boolean) => renderToStaticMarkup(
    <NotificationSections emailOff={emailOff} send={<p>formulario de envío</p>} history={<p>historial y recuperación</p>} />,
  )

  it('recognises the server setting', () => {
    expect(isEmailOff({ code: 'email_disabled' })).toBe(true)
    expect(isEmailOff({ code: 'forbidden' })).toBe(false)
    expect(isEmailOff(undefined)).toBe(false)
  })

  it('replaces only the send form and keeps history and recovery', () => {
    const off = sections(true)
    expect(off).toContain(EMAIL_OFF_TEXT)
    expect(off).not.toContain('formulario de envío')
    expect(off).toContain('historial y recuperación')
    const on = sections(false)
    expect(on).toContain('formulario de envío')
    expect(on).toContain('historial y recuperación')
    expect(on).not.toContain(EMAIL_OFF_TEXT)
  })
})

describe('application list request', () => {
  const me = (...roles: string[]) => ({ roles: roles.map((role) => ({ role })) })

  it('is never sent for board-only profiles, nor before the session is known', () => {
    expect(mayRequestApplicationList(me('docente'))).toBe(false)
    expect(mayRequestApplicationList(me('coordinacion'))).toBe(false)
    expect(mayRequestApplicationList(null)).toBe(false)
    expect(mayRequestApplicationList(undefined)).toBe(false)
  })

  it('is sent for the profiles that own the list', () => {
    for (const role of ['admin', 'captacion', 'seleccion']) expect(mayRequestApplicationList(me(role)), role).toBe(true)
    expect(mayRequestApplicationList(me('docente', 'seleccion'))).toBe(true)
  })
})
