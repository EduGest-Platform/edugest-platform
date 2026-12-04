import { useCallback, useState } from 'react'
import { Eye, MessageSquare } from 'lucide-react'
import { api } from '../../../shared/api/client'
import { describeApiError, problemText } from '../../../shared/api/errors'
import { COLUMNS, LABEL_TEXT, NO_FILTERS, dropMove, filterCards, type BoardFilters, type Card, type Column, type Label, type Move } from '../../board'
import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import { Button, Field, Notice, inputCls } from '../../ui'
import { BoardCardPanel } from './BoardCardPanel'
import { usePolling } from './usePolling'

const REFRESH_MS = 4000

export function BoardView({ onOpenDossier }: { onOpenDossier: (applicationId: string) => void }) {
  const t = useTranslation()
  const language = useLanguage()
  const [cards, setCards] = useState<Card[]>()
  const [updatedAt, setUpdatedAt] = useState<string>()
  const [problem, setProblem] = useState('')
  const [filters, setFilters] = useState<BoardFilters>(NO_FILTERS)
  const [openId, setOpenId] = useState<string | null>(null)
  const [proposed, setProposed] = useState<Move>()
  const [dropNotice, setDropNotice] = useState('')

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await api.GET('/api/v1/board', { signal })
      if (signal?.aborted) return
      if (result.data) {
        setCards(result.data.cards)
        setUpdatedAt(result.data.generated_at)
        setProblem('')
      } else setProblem(problemText(describeApiError(result.response.status, result.error)))
    } catch {
      if (!signal?.aborted) setProblem(t('Sin conexión: el tablero puede estar desactualizado. Se volverá a intentar.', 'No connection: the board may be out of date. It will try again.'))
    }
  }, [t])
  usePolling(refresh, REFRESH_MS)

  const open = cards?.find((card) => card.application_id === openId)

  /** A drop never changes anything by itself: it opens the same step as the card's buttons, for a person to confirm. */
  function dropped(applicationId: string, target: Column) {
    const card = cards?.find((item) => item.application_id === applicationId)
    if (!card) return
    const move = dropMove(card, target)
    setDropNotice('')
    if (!move) return
    if (move.kind === 'blocked') return setDropNotice(`${card.name}: ${move.reason}`)
    if (move.kind === 'dossier') return onOpenDossier(card.application_id)
    setProposed(move)
    setOpenId(card.application_id)
  }
  return (
    <div lang={language} className="grid gap-4">
      {problem && <Notice tone="warning" live="polite">{problem}</Notice>}
      {dropNotice && <Notice tone="warning" live="polite">{dropNotice}</Notice>}
      <BoardFiltersBar cards={cards ?? []} filters={filters} onChange={setFilters} />
      {!cards && !problem && <p role="status">{t('Cargando el tablero…', 'Loading the board…')}</p>}
      {cards && (
        <>
          <p className="text-xs text-muted">
            {filterCards(cards, filters).length} {t('de', 'of')} {cards.length} {t('tarjetas · se actualiza automáticamente', 'cards · updates automatically')}
            {updatedAt && ` · ${t('última vez', 'last')} ${new Date(updatedAt).toLocaleTimeString(t('es-ES', 'en-GB'))}`}
          </p>
          <BoardColumns cards={filterCards(cards, filters)} onlyColumn={filters.column} onOpen={(id) => { setProposed(undefined); setOpenId(id) }}
            onDrop={dropped} />
        </>
      )}
      {open && (
        <BoardCardPanel key={open.application_id} card={open} proposed={proposed}
          onClose={() => { setOpenId(null); setProposed(undefined) }} onChanged={() => refresh()}
          onOpenDossier={(id) => { setOpenId(null); onOpenDossier(id) }} />
      )}
    </div>
  )
}

export function BoardFiltersBar({ cards, filters, onChange }: {
  cards: readonly Card[]
  filters: BoardFilters
  onChange: (filters: BoardFilters) => void
}) {
  const t = useTranslation()
  const set = (change: Partial<BoardFilters>) => onChange({ ...filters, ...change })
  const calls = [...new Map(cards.map((card) => [card.call_id, card.call_name])).entries()]
  const owners = [...new Set(cards.map((card) => card.next_action_owner).filter((owner): owner is string => !!owner))].sort()
  const active = Object.values(filters).some(Boolean)
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-white p-4" role="search" aria-label={t('Filtrar el tablero', 'Filter the board')}>
      <Field label={t('Buscar', 'Search')} htmlFor="board-text">
        <input id="board-text" className={`${inputCls} w-48`} placeholder={t('Nombre o código', 'Name or code')} value={filters.text}
          onChange={(event) => set({ text: event.target.value })} />
      </Field>
      <Field label={t('Convocatoria', 'Intake')} htmlFor="board-call">
        <select id="board-call" className={`${inputCls} w-auto max-w-64`} value={filters.callId}
          onChange={(event) => set({ callId: event.target.value })}>
          <option value="">{t('Todas', 'All')}</option>
          {calls.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </Field>
      <Field label={t('Columna', 'Column')} htmlFor="board-column">
        <select id="board-column" className={`${inputCls} w-auto`} value={filters.column}
          onChange={(event) => set({ column: event.target.value as Column | '' })}>
          <option value="">{t('Todas', 'All')}</option>
          {COLUMNS.map((column) => <option key={column.id} value={column.id}>{column.title}</option>)}
        </select>
      </Field>
      <Field label={t('Marca', 'Mark')} htmlFor="board-mark">
        <select id="board-mark" className={`${inputCls} w-auto`} value={filters.mark}
          onChange={(event) => set({ mark: event.target.value as BoardFilters['mark'] })}>
          <option value="">{t('Todas', 'All')}</option>
          <option value="tal_vez">{t('Marcadas «Tal vez»', 'Marked «Maybe»')}</option>
          <option value="recomendacion">{t('Con recomendación enviada a otro recurso', 'Referred to another resource')}</option>
        </select>
      </Field>
      <Field label={t('Etiqueta', 'Label')} htmlFor="board-label">
        <select id="board-label" className={`${inputCls} w-auto`} value={filters.label}
          onChange={(event) => set({ label: event.target.value as Label | '' })}>
          <option value="">{t('Todas', 'All')}</option>
          {(Object.keys(LABEL_TEXT) as Label[]).map((label) => <option key={label} value={label}>{LABEL_TEXT[label]}</option>)}
        </select>
      </Field>
      <Field label={t('Responsable', 'Owner')} htmlFor="board-owner">
        <select id="board-owner" className={`${inputCls} w-auto`} value={filters.owner}
          onChange={(event) => set({ owner: event.target.value })}>
          <option value="">{t('Cualquiera', 'Anyone')}</option>
          {owners.map((owner) => <option key={owner} value={owner}>{owner}</option>)}
        </select>
      </Field>
      {active && <Button variant="ghost" size="sm" onClick={() => onChange(NO_FILTERS)}>{t('Quitar filtros', 'Clear filters')}</Button>}
    </div>
  )
}

export function BoardColumns({ cards, onlyColumn, onOpen, onDrop }: {
  cards: readonly Card[]
  onlyColumn: Column | ''
  onOpen: (applicationId: string) => void
  /** Without it the board is read-only: cards cannot be dragged. */
  onDrop?: (applicationId: string, target: Column) => void
}) {
  const t = useTranslation()
  const [over, setOver] = useState<Column | null>(null)
  const shown = onlyColumn ? COLUMNS.filter((column) => column.id === onlyColumn) : COLUMNS
  return (
    <div className="flex gap-3 overflow-x-auto pb-3">
      {shown.map((column) => {
        const own = cards.filter((card) => card.column === column.id)
        return (
          <section key={column.id} aria-label={column.title}
            className={`flex w-72 shrink-0 flex-col gap-2 rounded-2xl bg-mist/70 p-3 ${over === column.id ? 'ring-2 ring-action-primary' : ''}`}
            onDragOver={onDrop ? (event) => { event.preventDefault(); setOver(column.id) } : undefined}
            onDragLeave={onDrop ? () => setOver((current) => (current === column.id ? null : current)) : undefined}
            onDrop={onDrop ? (event) => {
              event.preventDefault()
              setOver(null)
              const id = event.dataTransfer.getData('application/x-edugest-card')
              if (id) onDrop(id, column.id)
            } : undefined}>
            <header>
              <h3 className="flex items-center justify-between gap-2 text-sm font-bold">
                {column.title}<span className="rounded-full bg-white px-2 py-0.5 text-xs">{own.length}</span>
              </h3>
              <p className="text-xs text-muted">{column.hint}</p>
            </header>
            <ul className="grid max-h-[60vh] content-start gap-2 overflow-y-auto">
              {own.map((card) => <li key={card.application_id}><BoardCard card={card} onOpen={onOpen} draggable={!!onDrop} /></li>)}
            </ul>
            {own.length === 0 && <p className="text-xs text-muted">{t('Sin tarjetas.', 'No cards.')}</p>}
          </section>
        )
      })}
    </div>
  )
}

export function BoardCard({ card, onOpen, draggable = false }: {
  card: Card
  onOpen: (applicationId: string) => void
  draggable?: boolean
}) {
  // Keyboard and screen-reader users move cards with the buttons in the card panel; dragging is a shortcut.
  const t = useTranslation()
  const canDrag = draggable && (card.can_edit || card.can_open_dossier)
  return (
    <button type="button" onClick={() => onOpen(card.application_id)} draggable={canDrag}
      onDragStart={canDrag ? (event) => {
        event.dataTransfer.setData('application/x-edugest-card', card.application_id)
        event.dataTransfer.effectAllowed = 'move'
      } : undefined}
      className={`grid w-full gap-1.5 rounded-xl border border-line bg-white p-3 text-left text-sm hover:border-action-primary ${canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}>
      <span className="font-semibold">{card.name}</span>
      <span className="text-xs text-muted">{card.codigo} · {card.call_name}</span>
      {(card.labels.length > 0 || card.marks.length > 0) && (
        <span className="flex flex-wrap gap-1">
          {card.marks.map((mark) => (
            <span key={mark.kind} className="rounded-md border border-warning-line bg-warning-surface text-warning-text px-1.5 py-0.5 text-[11px] font-bold">
              {mark.kind === 'tal_vez' ? t('Tal vez', 'Maybe') : t('Recomendación', 'Recommendation')}
            </span>
          ))}
          {card.labels.map((label) => (
            <span key={label} className="rounded-md border border-line px-1.5 py-0.5 text-[11px]">{LABEL_TEXT[label]}</span>
          ))}
        </span>
      )}
      {card.next_action_owner && <span className="text-xs">{t('Responsable:', 'Owner:')} <b>{card.next_action_owner}</b></span>}
      {card.votes.length > 0 && <span className="text-xs font-semibold">{t('Votos:', 'Votes:')} {card.votes.length} {t('de', 'of')} {card.quorum}</span>}
      <span className="flex items-center gap-3 text-xs text-muted">
        <span className="flex items-center gap-1"><MessageSquare className="size-3.5" aria-hidden />{card.observations} {t('observaciones', 'observations')}</span>
      </span>
      {card.viewers.length > 0 && (
        <span className="flex items-center gap-1 text-xs font-medium">
          <Eye className="size-3.5" aria-hidden />{t('Ahora:', 'Now:')} {card.viewers.join(', ')}
        </span>
      )}
    </button>
  )
}
