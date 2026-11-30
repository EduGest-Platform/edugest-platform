import { useMemo, useState } from 'react'
import { ArrowRight, BarChart3, BellRing, CalendarDays, CircleUser, ClipboardCheck, GraduationCap, RotateCcw, Users } from 'lucide-react'
import { useLanguage, useTranslation } from '../components/AppearanceControls'
import { EN_MENU, EN_ROLES } from '../navigationLabels'
import { MENUS, ROLES, VIEWS } from '../config'
import { groupAnalytics, pct } from '../analytics'
import { localizedDay } from '../dates'
import {
  CODER_ID,
  DELIVERY_LABEL,
  attendanceSummary,
  cohortOf,
  coderName,
  deliveryStatus,
  effectiveCompetencies,
  latestEval,
  nominalCohorts,
  nowOf,
  reviewStatus,
  revisionsOf,
  todayOf,
} from '../domain'
import { metrics } from '../metrics'
import { useGistar } from '../store'
import { LevelCell, LevelLegend, LineChart } from '../components/charts'
import { ReviewModal } from '../components/ReviewModal'
import { ThisWeek, Upcoming } from '../components/ThisWeek'
import { Button, Card, Field, Kpi, Metric, Notice, PageTitle, Status, SyntheticBadge, inputCls } from '../ui'

function EventsCard() {
  const t = useTranslation()
  const { navigate } = useGistar()
  return (
    <Card title={t('Eventos', 'Events')} action={<CalendarDays className="size-5 text-blue" aria-hidden />}>
      <p className="mb-3 text-sm text-muted">{t('Consulta los próximos encuentros y actividades de tu ámbito.', 'Browse upcoming events and activities in your scope.')}</p>
      <Button variant="ghost" onClick={() => navigate('eventos')}>
        {t('Ver eventos', 'View events')} <ArrowRight className="size-4" aria-hidden />
      </Button>
    </Card>
  )
}

export function Dashboard() {
  const { role } = useGistar()
  if (role === 'docente') return <TeacherDashboard />
  if (role === 'coder') return <CoderDashboard />
  return <GeneralDashboard />
}

function GeneralDashboard() {
  const t = useTranslation()
  const language = useLanguage()
  const { data, role, navigate, reset } = useGistar()
  const m = metrics(data)
  const personal = role === 'aspirante'
  const iconCls = 'size-4 text-muted'
  const shortcuts = MENUS[role].filter((v) => v !== 'dashboard').slice(0, 4)
  return (
    <div lang={language}>
      <PageTitle eyebrow={language === 'en' ? EN_ROLES[role] : ROLES[role]} title={t('Bienvenida a EduGest', 'Welcome to EduGest')} sub={t('Información y acciones de tu entorno de demostración.', 'Information and actions for your demo environment.')} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {personal ? (
          <>
            <Kpi label={t('Mi perfil', 'My profile')} value={t('Activo', 'Active')} icon={<CircleUser className={iconCls} />} />
            <Kpi label={t('Próximos hitos', 'Upcoming milestones')} value={new Intl.DateTimeFormat(language, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date('2026-11-01'))} icon={<CalendarDays className={iconCls} />} />
          </>
        ) : (
          <>
            <Kpi label={t('Personas en formación', 'Learners')} value={m.coders} icon={<Users className={iconCls} />} />
            <Kpi label={t('Candidaturas', 'Applications')} value={m.candidaturas} icon={<GraduationCap className={iconCls} />} />
            <Kpi label={t('Asistencia registrada', 'Recorded attendance')} value={m.asistencia == null ? '—' : `${m.asistencia}%`} icon={<ClipboardCheck className={iconCls} />} />
            <Kpi label={t('Alertas pendientes', 'Pending alerts')} value={m.alertas} icon={<BellRing className={iconCls} />} />
          </>
        )}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={t('Empieza por aquí', 'Start here')}>
          <p className="mb-4 text-sm text-muted">{t('Cambia de rol en la barra superior para descubrir otras vistas.', 'Switch roles in the header to explore other views.')}</p>
          <div className="grid gap-2">
            {shortcuts.map((v) => {
              const { label, icon: Icon } = VIEWS[v]
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => navigate(v)}
                  className="group flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 text-left text-sm font-semibold text-heading transition-colors hover:border-blue/30 hover:bg-mist"
                >
                  <Icon className="size-4 text-blue" aria-hidden />
                  {language === 'en' ? `Open ${EN_MENU[v]}` : `Abrir ${label}`}
                  <ArrowRight className="ml-auto size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-blue" aria-hidden />
                </button>
              )
            })}
          </div>
        </Card>
        <ThisWeek />
        <EventsCard />
        <Card title={t('Qué hace EduGest', 'What EduGest does')}>
          <p className="text-sm leading-relaxed text-ink/85">{t('Centraliza admisión, seguimiento competencial, entregas y tutorías, siempre con revisión humana en las decisiones.', 'Manage admissions, competencies, submissions and tutoring, with human review of decisions.')}</p>
          <Notice tone="warning">
            {t('Todas las personas, respuestas de IA e indicadores mostrados son simulados.', 'All people, AI responses and indicators shown are simulated.')}
          </Notice>
          <Button variant="ghost" onClick={reset}>
            <RotateCcw className="size-4" aria-hidden /> {t('Restablecer demo', 'Reset demo')}
          </Button>
        </Card>
      </div>
    </div>
  )
}

const EN_ALERT_STATUS: Partial<Record<string, string>> = {
  por_revisar: 'To review',
  en_seguimiento: 'Under follow-up',
  cerrada: 'Closed',
}

function TeacherDashboard() {
  const t = useTranslation()
  const language = useLanguage()
  const { data, role, navigate, teacherCohort, setTeacherCohort } = useGistar()
  const cohorts = nominalCohorts(data, role)
  const cohortId = cohorts.some((c) => c.id === teacherCohort) ? teacherCohort : cohorts[0].id
  const coh = cohortOf(data, cohortId)!
  const today = todayOf(data)
  const g = useMemo(() => groupAnalytics(data, { cohortId, from: coh.inicio, to: today, compIds: null, tareaId: null }), [data, cohortId, coh.inicio, today])
  const [review, setReview] = useState<string | null>(null)
  const pending = data.entregas
    .filter((e) => g.coders.some((c) => c.id === e.coder_id) && ['sin_revisar', 'borrador'].includes(reviewStatus(data, e)))
    .filter((e) => data.tareas.find((t) => t.id === e.tarea_id)?.estado === 'activa')

  return (
    <div lang={language}>
      <PageTitle eyebrow={t('Docente', 'Teacher')} title={t('Panel docente', 'Teacher dashboard')} sub={t('Resumen conectado a calendario, entregas, asistencia y evaluaciones publicadas.', 'Overview of the calendar, submissions, attendance and published assessments.')} />
      <div className="-mt-2 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('Cohorte', 'Cohort')} htmlFor="td-coh">
            <select id="td-coh" className={`${inputCls} w-auto`} value={cohortId} onChange={(e) => setTeacherCohort(e.target.value)}>
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </Field>
          <Button onClick={() => navigate('analitica')}>
            <BarChart3 className="size-4" aria-hidden /> {t('Analítica del grupo', 'Group analytics')}
          </Button>
        </div>
        <SyntheticBadge label={t('Datos sintéticos', 'Synthetic data')} />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Metric label={t('Coders activos', 'Active learners')} value={g.coders.length} sub={`${g.comps.length} ${t('competencias', 'competencies')}`} />
        <Metric label={t('Nivel 2 o 3', 'Level 2 or 3')} value={pct(g.current.mastery)} sub={`${g.current.mastered}/${g.current.evaluated} ${t('pares evaluados', 'pairs assessed')}`} />
        <Metric label={t('Cobertura', 'Coverage')} value={pct(g.current.coverage)} sub={`${g.current.evaluated}/${g.current.pairs}`} />
        <Metric label={t('Asistencia', 'Attendance')} value={pct(g.att.tasa)} sub={`${g.att.presente + g.att.retraso}/${g.att.registrados} ${t('registros', 'records')}`} />
        <Metric label={t('Correcciones pendientes', 'Pending reviews')} value={pending.length} sub={`${g.alerts.length} ${g.alerts.length === 1 ? t('alerta revisable', 'alert to review') : t('alertas revisables', 'alerts to review')}`} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card title={t('Progreso de la cohorte', 'Cohort progress')} action={<span className="text-xs text-muted">{t('Cortes semanales', 'Weekly snapshots')}</span>}>
          <LineChart
            height={190}
            ariaLabel={t('Evolución semanal del porcentaje en nivel 2–3 y cobertura', 'Weekly percentage at levels 2–3 and assessment coverage')}
            labels={g.evo.map((p) => p.cut)}
            notes={g.evo.map((p) => `${p.mastered}/${p.evaluated}`)}
            series={[
              { key: 'm', label: t('% evaluados en nivel 2–3', '% assessed at levels 2–3'), color: 'var(--color-chart-teal)', values: g.evo.map((p) => p.mastery) },
              { key: 'c', label: t('Cobertura', 'Coverage'), color: 'var(--color-chart-violet)', dashed: true, values: g.evo.map((p) => p.coverage) },
            ]}
          />
          <Button variant="ghost" size="sm" className="mt-3" onClick={() => navigate('analitica')}>
            {t('Ver heatmap, distribución y asistencia', 'View heatmap, distribution and attendance')} <ArrowRight className="size-3.5" aria-hidden />
          </Button>
        </Card>
        <ThisWeek />
        <EventsCard />
        <Card title={t('Correcciones pendientes', 'Pending reviews')} action={<Button size="sm" variant="ghost" onClick={() => navigate('entregas')}>{t('Todas', 'View all')}</Button>}>
          {!pending.length ? (
            <p className="text-sm text-muted">{t('No hay correcciones pendientes.', 'No reviews are pending.')}</p>
          ) : (
            <ul className="grid grid-cols-1 gap-1.5">
              {pending.slice(0, 6).map((e) => {
                const task = data.tareas.find((x) => x.id === e.tarea_id)!
                return (
                  <li key={e.id} className="flex min-w-0 items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-mist/60">
                    <span className="min-w-0 truncate">
                      <b className="font-medium">{coderName(data, e.coder_id)}</b> <span className="text-muted">· {task.nombre}</span>
                    </span>
                    <Button size="sm" variant="ghost" className="shrink-0" onClick={() => setReview(e.id)}>
                      {reviewStatus(data, e) === 'borrador' ? t('Continuar', 'Continue') : t('Revisar', 'Review')}
                    </Button>
                  </li>
                )
              })}
              {pending.length > 6 && <li className="px-2 text-xs text-muted">+{pending.length - 6} {t('más', 'more')}</li>}
            </ul>
          )}
        </Card>
        <div className="grid content-start gap-5">
          <Card title={t('Alertas revisables', 'Alerts to review')} action={<Button size="sm" variant="ghost" onClick={() => navigate('alertas')}>{t('Abrir', 'Open')}</Button>}>
            {!g.alerts.length ? (
              <p className="text-sm text-muted">{t('Sin alertas por revisar en esta cohorte.', 'No alerts to review in this cohort.')}</p>
            ) : (
              <ul className="grid gap-2 text-sm">
                {g.alerts.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-2">
                    <span>
                      <b className="font-medium">{coderName(data, a.coder_id)}</b>
                      <span lang="es" className="block text-xs text-muted">{a.senales.join(' · ')}</span>
                    </span>
                    <Status s={a.estado} label={language === 'en' ? EN_ALERT_STATUS[a.estado] : undefined} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Upcoming />
        </div>
      </div>
      {review && <div lang="es"><ReviewModal entregaId={review} onClose={() => setReview(null)} /></div>}
    </div>
  )
}

const EN_DELIVERY_LABEL = {
  a_tiempo: 'Submitted on time',
  tarde: 'Submitted late',
  pendiente_en_plazo: 'Pending',
  pendiente_vencida: 'Overdue',
} satisfies Record<keyof typeof DELIVERY_LABEL, string>

function CoderDashboard() {
  const t = useTranslation()
  const language = useLanguage()
  const { data, navigate } = useGistar()
  const coder = data.coders.find((c) => c.id === CODER_ID)!
  const coh = cohortOf(data, coder.cohorte_id)!
  const today = todayOf(data)
  const now = nowOf(data)
  const comps = effectiveCompetencies(data, coh.id)
  const levels = comps.map((c) => ({ c, e: latestEval(data.evaluaciones, coder.id, c.id, today) }))
  const withData = levels.filter((x) => x.e).length
  const att = attendanceSummary(data, coh.id, { coderId: coder.id })
  const own = data.entregas.filter((e) => e.coder_id === coder.id).map((e) => ({ e, t: data.tareas.find((t) => t.id === e.tarea_id)! })).filter((x) => x.t?.estado === 'activa')
  const nextDue = own.filter((x) => x.t.fecha_entrega > now).sort((a, b) => a.t.fecha_entrega.localeCompare(b.t.fecha_entrega))
  const lastFb = own
    .flatMap(({ e, t }) => revisionsOf(data, e.id).filter((r) => r.estado === 'publicada' && r.feedback).map((r) => ({ r, t })))
    .sort((a, b) => (b.r.publicada_en ?? '').localeCompare(a.r.publicada_en ?? ''))[0]

  return (
    <div lang={language}>
      <PageTitle eyebrow={`Coder · ${coh.nombre}`} title={t(`Hola, ${coder.nombre_ficticio}`, `Hello, ${coder.nombre_ficticio}`)} sub={t('Tu progreso, tus próximas entregas y tu agenda. Solo ves datos propios y evaluaciones publicadas.', 'Your progress, upcoming submissions and schedule. You can see your own data and published assessments.')} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label={t('Competencias con datos', 'Competencies with data')} value={`${withData}/${comps.length}`} />
        <Metric label={t('En nivel 2 o 3', 'At level 2 or 3')} value={`${levels.filter((x) => (x.e?.nivel ?? 0) >= 2).length}/${withData}`} />
        <Metric label={t('Mi asistencia', 'My attendance')} value={pct(att.tasa)} sub={`${att.presente + att.retraso}/${att.registrados} ${t('registros', 'records')}`} />
        <Metric label={t('Próxima entrega', 'Next submission')} value={nextDue[0] ? localizedDay(nextDue[0].t.fecha_entrega, language) : '—'} sub={nextDue[0]?.t.nombre} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card title={t('Mis competencias', 'My competencies')} action={<Button size="sm" variant="ghost" onClick={() => navigate('progreso')}>{t('Ver evolución', 'View progress')}</Button>}>
          <div className="mb-3">
            <LevelLegend />
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {levels.map(({ c, e }) => (
              <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg bg-mist/50 px-3 py-2 text-sm">
                <span className="truncate">
                  <span className="font-mono text-xs text-muted">{c.codigo}</span> {c.nombre}
                </span>
                <span className="w-12 shrink-0">
                  <LevelCell level={e?.nivel ?? null} title={e ? `${t('Nivel', 'Level')} ${e.nivel} · ${localizedDay(e.fecha, language)}` : t('Sin datos', 'No data')} />
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <ThisWeek />
        <EventsCard />
        <Card title={t('Entregas', 'Submissions')} action={<Button size="sm" variant="ghost" onClick={() => navigate('entregas')}>{t('Mis entregas', 'My submissions')}</Button>}>
          <ul className="grid gap-2 text-sm">
            {own
              .sort((a, b) => b.t.fecha_entrega.localeCompare(a.t.fecha_entrega))
              .map(({ e, t }) => (
                <li key={e.id} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {t.nombre} <span className="text-xs text-muted">· {localizedDay(t.fecha_entrega, language)}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{(language === 'en' ? EN_DELIVERY_LABEL : DELIVERY_LABEL)[deliveryStatus(e, t, now)]}</span>
                </li>
              ))}
          </ul>
        </Card>
        <div className="grid content-start gap-5">
          <Card title={t('Último feedback', 'Latest feedback')}>
            {lastFb ? (
              <>
                <p className="mb-1 text-xs text-muted">
                  {localizedDay(lastFb.r.publicada_en!, language)} · {lastFb.t.nombre}
                </p>
                <p className="text-sm">{lastFb.r.feedback}</p>
              </>
            ) : (
              <p className="text-sm text-muted">{t('Aún no hay feedback publicado.', 'No feedback has been published yet.')}</p>
            )}
          </Card>
          <Upcoming />
        </div>
      </div>
    </div>
  )
}
