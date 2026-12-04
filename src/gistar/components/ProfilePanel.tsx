import { FileText, KeyRound, ShieldCheck, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { Me } from '../../shared/api/session'
import { ROLE_NAMES } from '../administration'
import { Button, Notice } from '../ui'
import { Modal } from './Modal'
import { UserManualLink } from './UserManualLink'

type Tab = 'perfil' | 'seguridad' | 'politicas'

/**
 * «Perfil y seguridad»: what EduGest knows about the signed-in account and the rules the platform follows.
 * Read-only. EduGest has no way yet to change a name, email or password (no API for it), so the «Request change»
 * buttons are a labelled demo: they only show a message. No fields, no request, no email, nothing changes.
 */

/** The only thing a «Request change (demo)» button does: say plainly that nothing happened. */
export function demoChangeNotice(english: boolean): string {
  return english
    ? 'Demo: nothing was sent or changed. This is not available in EduGest yet.'
    : 'Demostración: no se ha enviado ni cambiado nada. Esto todavía no está disponible en EduGest.'
}
export function ProfilePanel({ me, english, onClose }: { me: Me; english: boolean; onClose: () => void }) {
  const t = (es: string, en: string) => (english ? en : es)
  const [tab, setTab] = useState<Tab>('perfil')
  /** Which demo button was pressed, so its message shows next to it. */
  const [demoPressed, setDemoPressed] = useState<'cuenta' | 'contrasena' | null>(null)

  const tabs: { id: Tab; label: string; icon: ReactNode }[] = [
    { id: 'perfil', label: t('Perfil', 'Profile'), icon: <UserRound className="size-4" aria-hidden /> },
    { id: 'seguridad', label: t('Seguridad', 'Security'), icon: <KeyRound className="size-4" aria-hidden /> },
    { id: 'politicas', label: t('Términos y privacidad', 'Terms and privacy'), icon: <FileText className="size-4" aria-hidden /> },
  ]

  return (
    <Modal open onClose={onClose} size="lg" title={t('Perfil y seguridad', 'Profile and security')}>
      <div lang={english ? 'en' : 'es'} className="grid gap-5">
        <div role="tablist" aria-label={t('Apartados', 'Sections')} className="flex flex-wrap gap-1 rounded-xl bg-mist p-1">
          {tabs.map((item) => (
            <button key={item.id} type="button" role="tab" id={`profile-tab-${item.id}`} aria-controls={`profile-panel-${item.id}`}
              aria-selected={tab === item.id} onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${tab === item.id ? 'bg-white text-heading shadow-sm' : 'text-muted hover:text-ink'}`}>
              {item.icon}{item.label}
            </button>
          ))}
        </div>

        {tab === 'perfil' && (
          <section role="tabpanel" id="profile-panel-perfil" aria-labelledby="profile-tab-perfil" className="grid gap-4">
            <dl className="grid gap-3 sm:grid-cols-2">
              <Row label={t('Nombre', 'Name')} value={me.display_name} />
              <Row label={t('Correo', 'Email')} value={me.email} />
              <Row label={t('Fecha de nacimiento', 'Date of birth')}
                value={t('No se guarda: EduGest solo pide los datos necesarios para tu función.', 'Not stored: EduGest only asks for the data your role needs.')} muted />
              <Row label={t('Roles y ámbito', 'Roles and scope')}
                value={me.roles.length ? me.roles.map((role) => `${ROLE_NAMES[role.role as keyof typeof ROLE_NAMES] ?? role.role}${role.scope_id ? ` · ${role.scope_id}` : ''}`)
.join(' | ') : t('Persona (sin rol interno)', 'Person (no staff role)')} />
            </dl>
            <div className="grid gap-2">
              <div><Button variant="ghost" onClick={() => setDemoPressed('cuenta')}>{t('Pedir un cambio de nombre o correo (demo)', 'Request a name or email change (demo)')}</Button></div>
              {demoPressed === 'cuenta' && <Notice live="polite">{demoChangeNotice(english)}</Notice>}
            </div>
          </section>
        )}

        {tab === 'seguridad' && (
          <section role="tabpanel" id="profile-panel-seguridad" aria-labelledby="profile-tab-seguridad" className="grid gap-4">
            <ul className="grid gap-2 text-sm text-ink">
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal" aria-hidden />{t('Cada pestaña del navegador tiene su propia sesión; cerrar sesión la termina.', 'Each browser tab has its own session; signing out ends it.')}</li>
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal" aria-hidden />{t('Solo ves lo que permite tu rol en tu programa, convocatoria o cohorte.', 'You only see what your role allows in your programme, intake or cohort.')}</li>
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal" aria-hidden />{t('Nunca compartas tu contraseña; el equipo no te la pedirá.', 'Never share your password; the team will never ask for it.')}</li>
            </ul>
            <div className="grid gap-3 rounded-xl border border-line p-4">
              <h3 className="font-semibold text-heading">{t('Cambiar la contraseña', 'Change your password')}</h3>
              <p className="text-sm text-muted">{t('Cambiar la contraseña desde EduGest todavía no está disponible.',
                'Changing your password from EduGest is not available yet.')}</p>
              <div><Button variant="ghost" onClick={() => setDemoPressed('contrasena')}>{t('Pedir cambio de contraseña (demo)', 'Request a password change (demo)')}</Button></div>
              {demoPressed === 'contrasena' && <Notice live="polite">{demoChangeNotice(english)}</Notice>}

            </div>
          </section>
        )}

        {tab === 'politicas' && (
          <section role="tabpanel" id="profile-panel-politicas" aria-labelledby="profile-tab-politicas" className="grid gap-3 text-sm text-ink">
            <Policy title={t('Datos de demostración', 'Demo data')}
              text={t('Esta demostración usa solo datos sintéticos: las personas, correos y candidaturas son ficticios.', 'This demo uses synthetic data only: people, emails and applications are fictional.')} />
            <Policy title={t('Decisiones humanas', 'Human decisions')}
              text={t('La IA y las alertas de riesgo son sugerencias. La admisión y cualquier decisión sobre una persona las toma el equipo y quedan registradas.',
                'AI and risk alerts are suggestions. Admission and any decision about a person are taken by the team and recorded.')} />
            <Policy title={t('Mínimos datos y acceso por rol', 'Minimal data and role-based access')}
              text={t('Pedimos solo lo necesario y cada persona ve únicamente lo que su rol y su ámbito permiten.', 'We ask only for what is needed, and each person sees only what their role and scope allow.')} />
            <Policy title={t('Auditoría', 'Audit')}
              text={t('Las acciones importantes guardan quién, qué y cuándo.', 'Important actions keep who, what and when.')} />
            <div><UserManualLink /></div>
          </section>
        )}
      </div>
    </Modal>
  )
}

function Row({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="grid gap-0.5 rounded-xl bg-mist/60 px-3 py-2.5">
      <dt className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</dt>
      <dd className={`break-words text-sm ${muted ? 'text-muted' : 'font-medium text-ink'}`}>{value}</dd>
    </div>
  )
}

function Policy({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="font-semibold text-heading">{title}</p>
      <p className="mt-0.5 text-muted">{text}</p>
    </div>
  )
}
