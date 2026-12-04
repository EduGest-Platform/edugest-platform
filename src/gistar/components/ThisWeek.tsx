import { CalendarDays } from 'lucide-react'
import { addDays, dayOf, localizedShort, timeOf } from '../dates'
import { EVENT_TYPES, todayOf, weekRange } from '../domain'
import { useGistar } from '../store'
import { useVisibleItems } from '../views/Calendar'
import { Button, Card } from '../ui'
import { useLanguage, useTranslation } from './AppearanceControls'

const EN_EVENT_TYPES = {
  sesion: 'Training session', entrega: 'Project submission', taller: 'Workshop', tutoria: 'Tutorial',
  revision: 'Review / assessment', jornada: 'Information session', hito: 'Administrative milestone',
} satisfies Record<keyof typeof EVENT_TYPES, string>

/** «Esta semana»: role-filtered calendar items (events + task deadlines) for the current demo week. */
export function ThisWeek({ limit = 8 }: { limit?: number }) {
  const language = useLanguage()
  const t = useTranslation()
  const { data, navigate } = useGistar()
  const today = todayOf(data)
  const { from, to } = weekRange(today)
  const items = useVisibleItems().filter((i) => i.estado !== 'cancelado' && dayOf(i.inicio) >= from && dayOf(i.inicio) <= to)
  return (
    <Card
      title={t('Esta semana', 'This week')}
      action={
        <Button size="sm" variant="ghost" onClick={() => navigate('calendario')}>
          <CalendarDays className="size-4" aria-hidden /> {t('Calendario', 'Calendar')}
        </Button>
      }
    >
      <p className="-mt-2 mb-3 text-xs text-muted">
        {localizedShort(from, language)} – {localizedShort(addDays(from, 6), language)} · {t('fuente: calendario', 'source: calendar')}
      </p>
      {!items.length ? (
        <p className="text-sm text-muted">{t('No tienes eventos esta semana.', 'You have no events this week.')}</p>
      ) : (
        <ul className="grid gap-1.5">
          {items.slice(0, limit).map((i) => (
            <li key={i.id} className={`flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${dayOf(i.inicio) < today ? 'text-muted' : ''}`}>
              <span className={`size-2 shrink-0 rounded-full ${EVENT_TYPES[i.tipo].dot}`} />
              <span className="w-28 shrink-0 text-xs tabular-nums text-muted">
                {localizedShort(i.inicio, language)} {timeOf(i.inicio)}
              </span>
              <span className="min-w-0 truncate" title={i.titulo}>
                {i.titulo}
              </span>
            </li>
          ))}
          {items.length > limit && <li className="px-2 text-xs text-muted">+{items.length - limit} {t('más', 'more')}</li>}
        </ul>
      )}
    </Card>
  )
}

export function Upcoming({ limit = 5, title }: { limit?: number; title?: string }) {
  const language = useLanguage()
  const t = useTranslation()
  const { data } = useGistar()
  const now = `${todayOf(data)}T00:00`
  const items = useVisibleItems().filter((i) => i.estado !== 'cancelado' && i.inicio >= now).slice(0, limit)
  return (
    <Card title={title ?? t('Próximos eventos', 'Upcoming events')}>
      {!items.length ? (
        <p className="text-sm text-muted">{t('Sin eventos próximos.', 'No upcoming events.')}</p>
      ) : (
        <ul className="grid gap-2">
          {items.map((i) => (
            <li key={i.id} className="flex items-start gap-3 text-sm">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${EVENT_TYPES[i.tipo].dot}`} />
              <div className="min-w-0">
                <p className="truncate font-medium">{i.titulo}</p>
                <p className="text-xs text-muted">
                  {localizedShort(i.inicio, language)} · {timeOf(i.inicio)} · {language === 'en' ? EN_EVENT_TYPES[i.tipo] : EVENT_TYPES[i.tipo].label}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
