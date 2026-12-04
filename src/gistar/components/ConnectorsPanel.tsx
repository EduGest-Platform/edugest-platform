import { useState } from 'react'
import { Bot, Calendar, CheckCircle2, FolderOpen, GitBranch, KanbanSquare, Mail, MessageSquare, Plug, Sparkles, Video } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button, Notice } from '../ui'
import { Modal } from './Modal'

/**
 * Connectors: the apps EduGest could link through their APIs.
 * Demo only: nothing is connected for real, no account is asked for and no data leaves EduGest.
 * Linking only marks the card until the page is reloaded, so the team can show how it would work.
 * The Shell keeps the marks, so closing and opening the panel keeps them.
 */

type Text = { es: string; en: string }

type Connector = {
  id: string
  name: string
  icon: LucideIcon
  purpose: Text
  api: string
  auth: string | Text
  scopes: string[]
  data: Text
}

export const CONNECTORS: Connector[] = [
  {
    id: 'zoom', name: 'Zoom', icon: Video,
    purpose: { es: 'Crear reuniones para entrevistas, tutorías y clases.', en: 'Create meetings for interviews, tutoring and classes.' },
    api: 'Zoom Meetings API (REST v2)', auth: 'OAuth 2.0 (Server-to-Server)',
    scopes: ['meeting:write:meeting', 'meeting:read:meeting'],
    data: { es: 'Título, fecha y hora de la sesión. Nunca datos de salud ni de situación personal.', en: 'Session title, date and time. Never health or personal-situation data.' },
  },
  {
    id: 'google-calendar', name: 'Google Calendar', icon: Calendar,
    purpose: { es: 'Llevar sesiones, entregas y citas de selección al calendario del equipo.', en: 'Put sessions, deadlines and selection appointments in the team calendar.' },
    api: 'Google Calendar API v3', auth: 'OAuth 2.0 (Google Workspace)',
    scopes: ['https://www.googleapis.com/auth/calendar.events'],
    data: { es: 'Eventos de tu ámbito: título, fecha, hora y enlace.', en: 'Events in your scope: title, date, time and link.' },
  },
  {
    id: 'google-drive', name: 'Google Drive', icon: FolderOpen,
    purpose: { es: 'Importar documentos del curso para el asistente.', en: 'Import course documents for the assistant.' },
    api: 'Google Drive API v3', auth: 'OAuth 2.0 (Google Workspace)',
    scopes: ['https://www.googleapis.com/auth/drive.file'],
    data: { es: 'Solo los archivos que elijas o abras con EduGest.', en: 'Only the files you pick or open with EduGest.' },
  },
  {
    id: 'gemini', name: 'Google Gemini', icon: Sparkles,
    purpose: { es: 'Modelo que usa hoy el asistente para entender la pregunta y redactar la respuesta con citas.', en: 'Model the assistant uses today to understand the question and write the answer with citations.' },
    api: 'Gemini API (generateContent)', auth: { es: 'Clave de API en el servidor, nunca en el navegador', en: 'API key on the server, never in the browser' },
    scopes: [],
    data: { es: 'La pregunta y fragmentos de documentos autorizados. La pantalla pide no escribir datos personales.', en: 'The question and authorised document fragments. The screen asks people not to write personal data.' },
  },
  {
    id: 'claude', name: 'Claude (Anthropic)', icon: Bot,
    purpose: { es: 'Modelo alternativo para el asistente. No está en uso hoy.', en: 'Alternative model for the assistant. Not in use today.' },
    api: 'Anthropic Messages API', auth: { es: 'Clave de API en el servidor, nunca en el navegador', en: 'API key on the server, never in the browser' },
    scopes: [],
    data: { es: 'Lo mismo que Gemini: la pregunta y fragmentos de documentos autorizados.', en: 'The same as Gemini: the question and authorised document fragments.' },
  },
  {
    id: 'outlook', name: 'Microsoft Outlook', icon: Mail,
    purpose: { es: 'Enviar avisos académicos por correo.', en: 'Send academic notices by email.' },
    api: 'Microsoft Graph API v1.0', auth: 'OAuth 2.0 (Microsoft Entra ID)',
    scopes: ['Mail.Send'],
    data: { es: 'Destinatario, asunto y texto del aviso.', en: 'Recipient, subject and notice text.' },
  },
  {
    id: 'slack', name: 'Slack', icon: MessageSquare,
    purpose: { es: 'Avisar al equipo de nuevas candidaturas y votos pendientes.', en: 'Tell the team about new applications and pending votes.' },
    api: 'Slack Web API', auth: 'OAuth 2.0 (Slack app)',
    scopes: ['chat:write'],
    data: { es: 'Recuentos y enlaces a EduGest, sin nombres de personas.', en: 'Counts and links to EduGest, with no people’s names.' },
  },
  {
    id: 'github', name: 'GitHub', icon: GitBranch,
    purpose: { es: 'Enlazar los repositorios de las entregas de proyecto.', en: 'Link project submission repositories.' },
    api: 'GitHub REST API', auth: 'GitHub App',
    scopes: ['Metadata: read-only', 'Contents: read-only'],
    data: { es: 'Enlace y estado de repositorios públicos.', en: 'Link and status of public repositories.' },
  },
  {
    id: 'jira', name: 'Jira', icon: KanbanSquare,
    purpose: { es: 'Seguir las tareas del equipo de formación.', en: 'Follow the training team’s tasks.' },
    api: 'Jira Cloud REST API v3', auth: 'OAuth 2.0 (3LO)',
    scopes: ['read:jira-work'],
    data: { es: 'Títulos y estados de tareas. Nada de alumnado.', en: 'Task titles and statuses. Nothing about learners.' },
  },
]

export function ConnectorsPanel({ english, linked, onLink, onClose }: {
  english: boolean
  /** Ids marked as linked (demo). Kept by the Shell, so they survive closing the panel. */
  linked: readonly string[]
  onLink: (id: string) => void
  onClose: () => void
}) {
  const t = (es: string, en: string) => (english ? en : es)
  const [chosen, setChosen] = useState<Connector | null>(null)
  const [notice, setNotice] = useState('')

  function link(connector: Connector) {
    onLink(connector.id)
    setNotice(t(`${connector.name} marcado como vinculado (demo): no se ha conectado ninguna cuenta real.`,
      `${connector.name} marked as linked (demo): no real account was connected.`))
    setChosen(null)
  }

  return (
    <>
      <Modal open={!chosen} onClose={onClose} size="lg" title={t('Conectores', 'Connectors')}
        subtitle={t('Apps que EduGest puede conectar por API', 'Apps EduGest can connect through APIs')}>
        <div className="grid gap-4 text-sm" lang={english ? 'en' : 'es'}>
          <Notice>{t('Demostración: ningún conector está activo. Vincular solo lo marca hasta que recargues la página; no se pide ninguna cuenta ni salen datos de EduGest.',
            'Demo: no connector is active. Linking only marks it until you reload the page; no account is asked for and no data leaves EduGest.')}</Notice>
          {notice && <Notice live="polite">{notice}</Notice>}
          <ul className="grid gap-3 sm:grid-cols-2">
            {CONNECTORS.map((connector) => {
              const Icon = connector.icon
              const isLinked = linked.includes(connector.id)
              return (
                <li key={connector.id}>
                  <button type="button" aria-haspopup="dialog" onClick={() => setChosen(connector)}
                    className="flex h-full w-full items-start gap-3 rounded-xl border border-line bg-white p-3 text-left hover:border-action-primary">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-mist"><Icon className="size-5" aria-hidden /></span>
                    <span className="grid gap-0.5">
                      <span className="font-semibold text-heading">{connector.name}</span>
                      <span className="text-xs text-muted">{english ? connector.purpose.en : connector.purpose.es}</span>
                      <span className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold ${isLinked ? 'text-heading' : 'text-muted'}`}>
                        {isLinked ? <CheckCircle2 className="size-3.5" aria-hidden /> : <Plug className="size-3.5" aria-hidden />}
                        {isLinked ? t('Vinculado (demo)', 'Linked (demo)') : t('No conectado', 'Not connected')}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </Modal>
      {chosen && (
        <Modal open size="md" onClose={() => setChosen(null)} title={t(`Vincular ${chosen.name}`, `Link ${chosen.name}`)}
          subtitle={english ? chosen.purpose.en : chosen.purpose.es}
          footer={(
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setChosen(null)}>{t('Cancelar', 'Cancel')}</Button>
              <Button onClick={() => link(chosen)} disabled={linked.includes(chosen.id)}>
                {linked.includes(chosen.id) ? t('Ya vinculado (demo)', 'Already linked (demo)') : t('Vincular', 'Link')}
              </Button>
            </div>
          )}>
          <div className="grid gap-3 text-sm" lang={english ? 'en' : 'es'}>
            <h3 className="font-semibold">{t('Información técnica', 'Technical details')}</h3>
            <dl className="grid gap-2 sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted">API</dt><dd>{chosen.api}</dd>
              <dt className="text-muted">{t('Autorización', 'Authorisation')}</dt>
              <dd>{typeof chosen.auth === 'string' ? chosen.auth : english ? chosen.auth.en : chosen.auth.es}</dd>
              <dt className="text-muted">{t('Permisos (scopes)', 'Permissions (scopes)')}</dt>
              <dd>{chosen.scopes.length === 0
                ? t('No usa scopes: el acceso lo da la clave de API.', 'No scopes: access comes from the API key.')
                : <ul>{chosen.scopes.map((scope) => <li key={scope}><code className="text-xs">{scope}</code></li>)}</ul>}</dd>

              <dt className="text-muted">{t('Datos que usaría', 'Data it would use')}</dt><dd>{english ? chosen.data.en : chosen.data.es}</dd>
              <dt className="text-muted">{t('Tokens', 'Tokens')}</dt><dd>{t('Se guardarían cifrados en el servidor, nunca en el navegador.', 'Would be stored encrypted on the server, never in the browser.')}</dd>
              <dt className="text-muted">{t('Decisiones', 'Decisions')}</dt><dd>{t('El conector no decide nada sobre personas: siempre decide una persona del equipo.', 'The connector decides nothing about people: a team member always decides.')}</dd>
            </dl>
            <Notice tone="warning">{t('Demostración: al vincular no se abre ningún servicio ni se piden credenciales.', 'Demo: linking opens no service and asks for no credentials.')}</Notice>
          </div>
        </Modal>
      )}
    </>
  )
}
