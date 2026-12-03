import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api } from '../../../shared/api/client'
import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import {
  learnerIndicators, recruitmentIndicators,
} from '../../roleIndicators'
import { BOARD_LIMIT } from '../../dashboards'
import { useGistar } from '../../store'
import type { View } from '../../types'
import { Button, Card, Kpi, Notice } from '../../ui'

type Read<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error' }

/** Runs one read when the home opens. A failure is its own state, so a figure is never invented to fill the gap. */
function useRead<T>(load: (signal: AbortSignal) => Promise<T>): { read: Read<T>; retry: () => void } {
  const [read, setRead] = useState<Read<T>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setRead({ status: 'ready', data }) },
      () => { if (!controller.signal.aborted) setRead({ status: 'error' }) },
    )
    return () => controller.abort()
  }, [load, attempt])
  return { read, retry: () => { setRead({ status: 'loading' }); setAttempt((value) => value + 1) } }
}

type Tile = { label: string; value: ReactNode }

/** The shared frame: a few figures that point to work, what they count, and one way to start. */
function IndicatorCard({ title, tiles, note, actionLabel, actionView, failed, onRetry, children }: {
  title: string
  tiles?: Tile[]
  note: string
  actionLabel: string
  actionView: View
  failed: boolean
  onRetry: () => void
  children?: ReactNode
}) {
  const t = useTranslation()
  const { navigate } = useGistar()
  return (
    <Card title={title}>
      {failed && (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Notice tone="warning" live="polite">{t('No se pudo comprobar. Puedes volver a intentarlo.', 'Could not check. You can try again.')}</Notice>
          <Button variant="ghost" size="sm" onClick={onRetry}>{t('Reintentar', 'Retry')}</Button>
        </div>
      )}
      {tiles && (
        <div role="group" aria-label={title} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((tile) => <Kpi key={tile.label} label={tile.label} value={tile.value} />)}
        </div>
      )}
      {children}
      <p className="mt-3 text-xs text-muted">{note}</p>
      <div className="mt-3"><Button variant="ghost" onClick={() => navigate(actionView)}>{actionLabel}</Button></div>
    </Card>
  )
}

const WAITING = '…'
const FAILED = '—'
const figure = (read: Read<unknown>, value: number | undefined) => (read.status === 'ready' ? String(value) : read.status === 'error' ? FAILED : WAITING)

async function loadBoard(signal: AbortSignal) {
  const { data } = await api.GET('/api/v1/board', { signal })
  if (!data) throw new Error('board')
  return data.cards
}

export function RecruitmentIndicatorsCard() {
  const t = useTranslation()
  const { read, retry } = useRead(loadBoard)
  const counts = read.status === 'ready' ? recruitmentIndicators(read.data, new Date()) : undefined
  // The board returns at most BOARD_LIMIT cards: then every count is «at least», never shown as the full number.
  const capped = read.status === 'ready' && read.data.length >= BOARD_LIMIT
  const count = (value: number | undefined) => (capped && value !== undefined ? `${value}+` : figure(read, value))
  return (
    <IndicatorCard title={t('Qué necesita tu atención', 'What needs your attention')} failed={read.status === 'error'} onRetry={retry}
      actionLabel={t('Abrir candidaturas', 'Open applications')} actionView="candidaturas"
      note={t('Cuenta las tarjetas del tablero que puedes ver, según sus etiquetas.', 'Counts the board cards you can see, by their labels.')
        + (capped ? t(` Solo se leyeron las ${BOARD_LIMIT} tarjetas más recientes.`, ` Only the latest ${BOARD_LIMIT} cards were read.`) : '')}
      tiles={[
        { label: t('Pendientes de llamada', 'Calls to make'), value: count(counts?.toCall) },
        { label: t('Documentación pendiente', 'Documents missing'), value: count(counts?.documents) },
        { label: t('Requisitos por revisar', 'Requirements to review'), value: count(counts?.requirements) },
        { label: t('Seguimientos vencidos', 'Overdue follow-ups'), value: count(counts?.overdue) },
      ]} />
  )
}

async function loadOwnDeliveries(signal: AbortSignal) {
  const enrollments = (await api.GET('/api/v1/me/enrollments', { signal })).data?.items
  if (!enrollments) throw new Error('enrollments')
  const active = enrollments.find((item) => item.status === 'activa')
  if (!active) return null
  const deliveries = (await api.GET('/api/v1/enrollments/{enrollment_id}/submissions', {
    params: { path: { enrollment_id: active.enrollment_id } }, signal,
  })).data
  if (!deliveries) throw new Error('submissions')
  return learnerIndicators(deliveries.items)
}

export function LearnerIndicatorsCard() {
  const t = useTranslation()
  const language = useLanguage()
  const { read, retry } = useRead(loadOwnDeliveries)
  const counts = read.status === 'ready' ? read.data : undefined
  const nextDue = counts?.nextDue
    ? new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Europe/Madrid' }).format(new Date(counts.nextDue))
    : t('Ninguna', 'None')
  const noActiveEnrollment = read.status === 'ready' && read.data === null
  return (
    <IndicatorCard title={t('Tus entregas', 'Your submissions')} failed={read.status === 'error'} onRetry={retry}
      actionLabel={t('Abrir mis entregas', 'Open my submissions')} actionView="entregas"
      note={noActiveEnrollment ? t('No tienes una matrícula activa.', 'You have no active enrollment.')
        : t('La fecha límite se cuenta en hora de Madrid.', 'Deadlines use Madrid time.')}
      tiles={noActiveEnrollment ? undefined : [
        { label: t('Por entregar', 'To hand in'), value: figure(read, counts?.outstanding) },
        { label: t('Atrasadas', 'Overdue'), value: figure(read, counts?.overdue) },
        { label: t('Próxima entrega', 'Next due'), value: read.status === 'ready' ? nextDue : read.status === 'error' ? FAILED : WAITING },
      ]} />
  )
}

/** Free and taken places of one intake, next to the totals coordination already sees. Hidden when the read is not allowed. */
export function PlacesKpis({ callId }: { callId: string }) {
  const t = useTranslation()
  const load = useCallback(async (signal: AbortSignal) => {
    const { data } = await api.GET('/api/v1/calls/{call_id}/places', { params: { path: { call_id: callId } }, signal })
    if (!data) throw new Error('places')
    return { free: data.free_places, occupied: data.occupied }
  }, [callId])
  const { read } = useRead(load)
  if (read.status === 'error') return null
  return (
    <>
      <Kpi label={t('Plazas libres', 'Free places')} value={read.status === 'ready' ? read.data.free : WAITING} />
      <Kpi label={t('Plazas ocupadas', 'Taken places')} value={read.status === 'ready' ? read.data.occupied : WAITING} />
    </>
  )
}
