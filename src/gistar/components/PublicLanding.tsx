import { ArrowRight, CalendarClock, CheckCircle2, ClipboardCheck, GraduationCap, MessagesSquare, Search, UserCheck, UsersRound } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { API_MODE } from '../../shared/api/config'
import { publicCatalog, type PublicCourse } from '../../shared/api/publicCatalog'
import { FEATURED_COURSES, deadlineText, landingSummary, type LandingSummary } from '../publicLanding'
import { Button } from '../ui'
import { courseDate } from '../views/api/PublicCourseList'
import type { PublicAccessLocation } from './publicAccessLocation'
import { UserManualLink } from './UserManualLink'

type Navigate = (next: PublicAccessLocation) => void
type Catalogue = { status: 'loading' } | { status: 'ready'; summary: LandingSummary } | { status: 'unavailable' }

/**
 * Public landing page. It follows what works on education pages: one clear promise with the next step, real figures
 * from the published catalogue (never invented proof), the open courses, the real admission process, answers to the
 * usual doubts and a last call to action. Each audience (applicants, students, team) has its own path.
 */
export function PublicLanding({ english, onNavigate }: { english: boolean; onNavigate: Navigate }) {
  const t = (es: string, en: string) => (english ? en : es)
  const catalogue = useOpenCourses()
  const apply = (course?: PublicCourse) => onNavigate({ view: 'inscripcion', callId: course?.id })
  const summary = catalogue.status === 'ready' ? catalogue.summary : null

  return (
    <div className="grid gap-14">
      <section aria-labelledby="public-welcome" className="grid items-center gap-8 lg:grid-cols-[1.25fr_1fr]">
        <div className="grid gap-5">
          <p className="text-sm font-semibold uppercase tracking-wider text-blue">{t('Formación en tecnología', 'Tech training')}</p>
          <h1 id="public-welcome" className="text-4xl font-extrabold leading-tight tracking-tight text-heading sm:text-5xl">
            {t('Encuentra tu próxima formación', 'Find your next course')}
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-muted">
            {t('Consulta las convocatorias abiertas, solicita plaza sin crear cuenta y sigue tu solicitud con un código.',
              'Browse open intakes, apply without creating an account and follow your application with a code.')}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="ghost" onClick={() => onNavigate({ view: 'catalogo' })}>{t('Explorar el catálogo', 'Explore the catalogue')}</Button>
            <Button onClick={() => apply()}>{t('Solicitar plaza', 'Apply for a place')} <ArrowRight className="size-4" aria-hidden /></Button>
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
            {[t('Sin cuenta', 'No account needed'), t('Unos 10 minutos', 'About 10 minutes'), t('Decide siempre una persona', 'A person always decides')]
              .map((item) => <li key={item} className="flex items-center gap-1.5"><CheckCircle2 className="size-4 text-teal" aria-hidden />{item}</li>)}
          </ul>
        </div>
        <NextIntake catalogue={catalogue} english={english} onApply={apply} />
      </section>

      {summary && summary.open.length > 0 && (
        <section aria-label={t('La oferta de hoy', 'Today’s offer')} className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-white py-5 text-center">
          <Figure value={summary.open.length} label={summary.open.length === 1 ? t('formación abierta', 'open course') : t('formaciones abiertas', 'open courses')} />
          <Figure value={summary.places} label={t('plazas en total', 'places in total')} />
          <Figure value={summary.programs} label={summary.programs === 1 ? t('programa', 'programme') : t('programas', 'programmes')} />
        </section>
      )}

      {summary && summary.open.length > 0 && (
        <section aria-labelledby="public-open" className="grid gap-5">
          <SectionTitle id="public-open" title={t('Formaciones con inscripción abierta', 'Courses open for applications')}
            action={<Button variant="ghost" onClick={() => onNavigate({ view: 'catalogo' })}>{t('Ver todas', 'See all')} <ArrowRight className="size-4" aria-hidden /></Button>} />
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] gap-4">
            {summary.open.slice(0, FEATURED_COURSES).map((course) => (
              <li key={course.id}><CourseCard course={course} english={english} onApply={apply} /></li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="public-paths" className="grid gap-5">
        <SectionTitle id="public-paths" title={t('¿Qué quieres hacer?', 'What would you like to do?')} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <PathCard icon={<Search className="size-5" aria-hidden />} title={t('Quiero formarme', 'I want to train')}
            text={t('Mira las formaciones, sus fechas y plazas, y envía tu solicitud.', 'See the courses, their dates and places, and apply.')}
            action={t('Ver formaciones', 'Browse courses')} onClick={() => onNavigate({ view: 'catalogo' })} />
          <PathCard icon={<ClipboardCheck className="size-5" aria-hidden />} title={t('Ya envié mi solicitud', 'I have already applied')}
            text={t('Consulta en qué punto está con tu código y tu correo.', 'Check where it stands with your code and email.')}
            action={t('Consultar mi solicitud', 'Check my application')} onClick={() => onNavigate({ view: 'estado' })} />
          <PathCard icon={<GraduationCap className="size-5" aria-hidden />} title={t('Soy estudiante', 'I am a student')}
            text={t('Tu progreso, tus entregas, tu asistencia y el asistente del curso.', 'Your progress, submissions, attendance and the course assistant.')}
            action={t('Acceso para estudiantes', 'Student sign-in')} onClick={() => onNavigate({ view: 'login', profile: 'alumnado' })} />
          <PathCard icon={<UsersRound className="size-5" aria-hidden />} title={t('Equipo de Somos F5', 'Somos F5 team')}
            text={t('Captación, selección, formación, coordinación y administración.', 'Recruitment, selection, teaching, coordination and administration.')}
            action={t('Acceso para el equipo', 'Team sign-in')} onClick={() => onNavigate({ view: 'login', profile: 'equipo' })} />
        </div>
      </section>

      <section aria-labelledby="public-how" className="grid gap-5">
        <SectionTitle id="public-how" title={t('Cómo es el proceso', 'How the process works')} />
        <ol className="grid gap-4 md:grid-cols-4">
          <Step n={1} icon={<ClipboardCheck className="size-5" aria-hidden />} title={t('Envías tu solicitud', 'You apply')}
            text={t('Eliges la formación, nos cuentas sobre ti y haces una prueba corta. Recibes un código.',
              'Choose the course, tell us about yourself and take a short test. You get a code.')} />
          <Step n={2} icon={<UserCheck className="size-5" aria-hidden />} title={t('Revisamos tus datos', 'We review it')}
            text={t('El equipo comprueba los requisitos de la convocatoria. Ningún sistema te descarta solo.',
              'The team checks the intake requirements. No system rules you out on its own.')} />
          <Step n={3} icon={<MessagesSquare className="size-5" aria-hidden />} title={t('Entrevista y valoración', 'Interview and assessment')}
            text={t('Si encajas, te invitamos a una entrevista. Cada persona del equipo valora con los mismos criterios.',
              'If you fit, we invite you to an interview. Everyone on the team assesses with the same criteria.')} />
          <Step n={4} icon={<CalendarClock className="size-5" aria-hidden />} title={t('Decisión y plaza', 'Decision and place')}
            text={t('Te comunicamos la decisión. Si te admitimos, confirmas tu plaza dentro del plazo indicado.',
              'We tell you the decision. If you are admitted, you confirm your place within the stated time.')} />
        </ol>
      </section>

      <section aria-labelledby="public-faq" className="grid gap-5">
        <SectionTitle id="public-faq" title={t('Preguntas frecuentes', 'Frequently asked questions')} />
        <div className="grid gap-2">
          {[
            [t('¿Necesito crear una cuenta para solicitar plaza?', 'Do I need an account to apply?'),
              t('No. Rellenas el formulario y recibes un código con el que consultas tu solicitud cuando quieras.',
                'No. You fill in the form and get a code to check your application whenever you like.')],
            [t('¿Cuánto tiempo lleva la solicitud?', 'How long does applying take?'),
              t('Unos 10 minutos, con una prueba corta incluida. Los campos obligatorios están marcados.',
                'About 10 minutes, including a short test. Required fields are marked.')],
            [t('¿Quién decide si entro?', 'Who decides whether I get in?'),
              t('Siempre personas del equipo de selección, con criterios comunes y su decisión registrada. Ninguna herramienta decide por ellas.',
                'Always people on the selection team, with shared criteria and a recorded decision. No tool decides for them.')],
            [t('¿Cómo sé en qué punto está mi solicitud?', 'How do I know where my application stands?'),
              t('En «Consultar mi solicitud», con tu código y el correo que usaste.', 'In «Check my application», with your code and the email you used.')],
            [t('¿Qué hacéis con mis datos?', 'What do you do with my data?'),
              t('Solo pedimos lo necesario para valorar la solicitud y solo lo ve el equipo que la gestiona.',
                'We only ask for what we need to assess the application, and only the team handling it can see it.')],
          ].map(([question, answer]) => (
            <details key={question} className="group rounded-xl border border-line bg-white px-4 py-3">
              <summary className="cursor-pointer list-none font-semibold text-heading">
                <span className="flex items-center justify-between gap-3">{question}<ArrowRight className="size-4 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden /></span>
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="public-cta" className="grid justify-items-start gap-4 rounded-2xl bg-navy px-6 py-10 text-white sm:px-10">
        <h2 id="public-cta" className="text-2xl font-bold sm:text-3xl">{t('¿Empezamos?', 'Ready to start?')}</h2>
        <p className="max-w-xl text-white/90">{t('Elige una formación y envía tu solicitud hoy. Te acompañamos en cada paso.',
          'Choose a course and apply today. We are with you at every step.')}</p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => apply(summary?.next ?? undefined)}>{t('Solicitar plaza', 'Apply for a place')} <ArrowRight className="size-4" aria-hidden /></Button>
          <Button variant="ghost" onClick={() => onNavigate({ view: 'estado' })}>{t('Consultar mi solicitud', 'Check my application')}</Button>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm text-muted">
        <p>{t('Demostración: las formaciones y las personas son ficticias.', 'Demo: the courses and people are fictional.')}</p>
        <UserManualLink />
      </footer>
    </div>
  )
}

/** The open courses, read once from the public catalogue. Without a server the page simply leaves the figures out. */
function useOpenCourses(): Catalogue {
  const [state, setState] = useState<Catalogue>(API_MODE ? { status: 'loading' } : { status: 'unavailable' })
  useEffect(() => {
    if (!API_MODE) return
    const controller = new AbortController()
    publicCatalog.list({ admissionState: 'abierta', limit: 50 }, controller.signal)
      .then((page) => setState({ status: 'ready', summary: landingSummary(page.items) }))
      .catch(() => { if (!controller.signal.aborted) setState({ status: 'unavailable' }) })
    return () => controller.abort()
  }, [])
  return state
}

function NextIntake({ catalogue, english, onApply }: { catalogue: Catalogue; english: boolean; onApply: (course?: PublicCourse) => void }) {
  const t = (es: string, en: string) => (english ? en : es)
  const next = catalogue.status === 'ready' ? catalogue.summary.next : null
  return (
    <aside aria-label={t('Próxima convocatoria', 'Next intake')} className="grid gap-4 rounded-2xl bg-navy p-6 text-white shadow-lg sm:p-8">
      <p className="text-sm font-semibold uppercase tracking-wider text-gold">{t('Próxima convocatoria', 'Next intake')}</p>
      {catalogue.status === 'loading' && <p role="status" className="text-white/90">{t('Cargando convocatorias…', 'Loading intakes…')}</p>}
      {next ? (
        <>
          <div className="grid gap-1">
            <p className="text-2xl font-bold leading-snug">{next.name}</p>
            <p className="text-white/80">{next.program_name}</p>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-white/70">{t('Solicitud hasta', 'Apply by')}</dt><dd className="font-semibold"><time dateTime={next.closes_on}>{courseDate(next.closes_on, english ? 'en' : 'es')}</time></dd></div>
            <div><dt className="text-white/70">{t('Plazas', 'Places')}</dt><dd className="font-semibold">{next.capacity}</dd></div>
          </dl>
          <p className="text-sm font-semibold text-gold">{deadlineText(next.closes_on, english)}</p>
          <Button variant="ghost" onClick={() => onApply(next)}>{t('Solicitar esta formación', 'Apply for this course')} <ArrowRight className="size-4" aria-hidden /></Button>
        </>
      ) : catalogue.status !== 'loading' && (
        <p className="text-white/90">{t('Consulta el catálogo para ver las fechas de las próximas convocatorias.', 'Check the catalogue for the dates of upcoming intakes.')}</p>
      )}
    </aside>
  )
}

function CourseCard({ course, english, onApply }: { course: PublicCourse; english: boolean; onApply: (course: PublicCourse) => void }) {
  const t = (es: string, en: string) => (english ? en : es)
  return (
    <article className="grid h-full content-between gap-4 rounded-2xl border border-line bg-white p-5">
      <div className="grid gap-1.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-blue">{course.program_name}</p>
        <h3 className="text-lg font-bold leading-snug text-heading">{course.name}</h3>
        <p className="text-sm text-muted">
          {t('Solicitud hasta', 'Apply by')} <time dateTime={course.closes_on}>{courseDate(course.closes_on, english ? 'en' : 'es')}</time> · {course.capacity} {t('plazas', 'places')}
        </p>
      </div>
      <div>
        <Button variant="ghost" aria-label={t(`Solicitar plaza: ${course.name}`, `Apply: ${course.name}`)} onClick={() => onApply(course)}>
          {t('Solicitar plaza', 'Apply')} <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </article>
  )
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <p className="grid gap-0.5 px-2">
      <span className="text-3xl font-extrabold text-heading">{value}</span>
      <span className="text-xs text-muted sm:text-sm">{label}</span>
    </p>
  )
}

function SectionTitle({ id, title, action }: { id: string; title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <h2 id={id} className="text-2xl font-bold tracking-tight text-heading">{title}</h2>
      {action}
    </div>
  )
}

function PathCard({ icon, title, text, action, onClick }: { icon: ReactNode; title: string; text: string; action: string; onClick: () => void }) {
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

function Step({ n, icon, title, text }: { n: number; icon: ReactNode; title: string; text: string }) {
  return (
    <li className="grid content-start gap-2 rounded-2xl bg-mist/60 p-5">
      <span className="flex items-center gap-2 text-blue">
        <span className="flex size-8 items-center justify-center rounded-full bg-navy text-sm font-bold text-gold" aria-hidden>{n}</span>
        {icon}
      </span>
      <h3 className="font-semibold text-heading">{title}</h3>
      <p className="text-sm leading-relaxed text-muted">{text}</p>
    </li>
  )
}
