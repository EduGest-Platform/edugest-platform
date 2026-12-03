import { ArrowRight, BookOpen, ClipboardCheck, GraduationCap, Search, UsersRound } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '../ui'
import type { PublicAccessLocation } from './publicAccessLocation'

type Navigate = (next: PublicAccessLocation) => void

/**
 * Public landing page: what EduGest is and one clear path per need, so applying, following an application and signing
 * in (team or students) are not all on one screen.
 */
export function PublicLanding({ english, onNavigate }: { english: boolean; onNavigate: Navigate }) {
  const t = (es: string, en: string) => (english ? en : es)
  return (
    <div className="grid gap-8">
      <section aria-labelledby="public-welcome" className="rounded-2xl bg-navy px-6 py-9 text-white sm:px-10">
        <h1 id="public-welcome" className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t('Encuentra tu próxima formación', 'Find your next course')}
        </h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-white/90">
          {t('Consulta las convocatorias abiertas y solicita plaza sin crear cuenta.',
            'Browse open intakes and apply for a place without creating an account.')}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="ghost" onClick={() => onNavigate({ view: 'catalogo' })}>
            {t('Explorar el catálogo', 'Explore the catalogue')}
          </Button>
          <Button onClick={() => onNavigate({ view: 'inscripcion' })}>
            {t('Solicitar plaza', 'Apply for a place')} <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      </section>

      <section aria-labelledby="public-paths" className="grid gap-4">
        <h2 id="public-paths" className="text-xl font-bold text-heading">{t('¿Qué quieres hacer?', 'What would you like to do?')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <PathCard icon={<Search className="size-5" aria-hidden />} title={t('Quiero formarme', 'I want to train')}
            text={t('Mira las formaciones, sus fechas y plazas, y envía tu solicitud. No necesitas cuenta.',
              'See the courses, their dates and places, and apply. You do not need an account.')}
            action={t('Ver formaciones', 'Browse courses')} onClick={() => onNavigate({ view: 'catalogo' })} />
          <PathCard icon={<ClipboardCheck className="size-5" aria-hidden />} title={t('Ya envié mi solicitud', 'I have already applied')}
            text={t('El enlace con código y correo solo está disponible en la demo local. Si tu solicitud está vinculada a una cuenta, inicia sesión; si no, consulta al equipo de admisión.',
              'The link using your code and email is only available in the local demo. If your application is linked to an account, sign in; otherwise contact the admissions team.')}
            action={t('Consultar mi solicitud', 'Check my application')} onClick={() => onNavigate({ view: 'estado' })} />
          <PathCard icon={<GraduationCap className="size-5" aria-hidden />} title={t('Soy estudiante', 'I am a student')}
            text={t('Entra para ver tu progreso, tus entregas, tu asistencia y el asistente del curso.',
              'Sign in to see your progress, submissions, attendance and the course assistant.')}
            action={t('Acceso para estudiantes', 'Student sign-in')} onClick={() => onNavigate({ view: 'login', profile: 'alumnado' })} />
          <PathCard icon={<UsersRound className="size-5" aria-hidden />} title={t('Equipo de Somos F5', 'Somos F5 team')}
            text={t('Captación, selección, formación, coordinación y administración.',
              'Recruitment, selection, teaching, coordination and administration.')}
            action={t('Acceso para el equipo', 'Team sign-in')} onClick={() => onNavigate({ view: 'login', profile: 'equipo' })} />
        </div>
      </section>

      <section aria-labelledby="public-how" className="grid gap-4">
        <h2 id="public-how" className="text-xl font-bold text-heading">{t('Cómo funciona', 'How it works')}</h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          <Step n={1} title={t('Elige una formación', 'Choose a course')}
            text={t('Compara las convocatorias abiertas y sus fechas.', 'Compare the open intakes and their dates.')} />
          <Step n={2} title={t('Envía tu solicitud', 'Send your application')}
            text={t('Recibes un código de referencia para tu solicitud.', 'You receive a reference code for your application.')} />
          <Step n={3} title={t('El equipo revisa tu solicitud', 'The team reviews your application')}
            text={t('El equipo revisa cada solicitud; la admisión la decide siempre una persona.',
              'The team reviews every application; a person always decides admission.')} />
        </ol>
      </section>

      <p className="flex items-center gap-2 text-sm text-muted">
        <BookOpen className="size-4 shrink-0" aria-hidden />
        {t('Las formaciones y las personas de esta demostración son ficticias.', 'The courses and people in this demo are fictional.')}
      </p>
    </div>
  )
}

function PathCard({ icon, title, text, action, onClick }: {
  icon: ReactNode
  title: string
  text: string
  action: string
  onClick: () => void
}) {
  return (
    <article className="grid content-between gap-4 rounded-2xl border border-line bg-white p-5">
      <div className="grid gap-2">
        <span className="flex size-10 items-center justify-center rounded-xl bg-mist text-blue">{icon}</span>
        <h3 className="text-lg font-semibold text-heading">{title}</h3>
        <p className="text-sm text-muted">{text}</p>
      </div>
      <div><Button variant="ghost" onClick={onClick}>{action} <ArrowRight className="size-4" aria-hidden /></Button></div>
    </article>
  )
}

function Step({ n, title, text }: { n: number; title: string; text: string }) {
  return (
    <li className="grid gap-1 rounded-2xl bg-mist/60 p-5">
      <span className="flex size-8 items-center justify-center rounded-full bg-navy text-sm font-bold text-gold" aria-hidden>{n}</span>
      <h3 className="mt-1 font-semibold text-heading">{title}</h3>
      <p className="text-sm text-muted">{text}</p>
    </li>
  )
}
