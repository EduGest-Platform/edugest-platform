// Coordination board: the seven columns of PO decision D8, the filters and which moves exist without a vote.
// The server derives each column and checks every change. This file only arranges what it returns.
import type { Schemas } from '../shared/api/client'

export type Card = Schemas['BoardCardOut']
export type Column = Card['column']
export type Label = Card['labels'][number]
export type Opinion = Schemas['ObservationOut']['opinion']

export const COLUMNS: { id: Column; title: string; hint: string }[] = [
  { id: 'aspirantes', title: '1 · Aspirantes', hint: 'Entran solas al inscribirse' },
  { id: 'entrevistados', title: '2 · Entrevistados', hint: 'Convocadas a selección' },
  { id: 'admitidos', title: '3 · Admitidos', hint: 'Solo con decisión firmada' },
  { id: 'lista_espera', title: '4 · Lista de espera', hint: 'Solo con decisión' },
  { id: 'tal_vez', title: '5 · Tal vez', hint: 'Quedan detalles por cerrar' },
  { id: 'esta_vez_no', title: '6 · Esta vez no', hint: 'Solo con decisión' },
  { id: 'recomendaciones', title: '7 · Recomendaciones', hint: 'No admitidas con otro recurso' },
]

export const LABEL_TEXT: Record<Label, string> = {
  documentacion_pendiente: 'Documentación pendiente',
  pendiente_de_llamada: 'Pendiente de llamada',
  segunda_entrevista: 'Segunda entrevista',
  revisar_requisitos: 'Revisar requisitos',
}

export const OPINION_TEXT: Record<Opinion, string> = {
  sin_opinion: 'Solo observación',
  a_favor: 'A favor',
  con_dudas: 'Con dudas',
  en_contra: 'En contra',
}

export type BoardFilters = {
  text: string
  callId: string
  column: Column | ''
  /** Cards that have this mark, whatever their column. */
  mark: 'tal_vez' | 'recomendacion' | ''
  label: Label | ''
  owner: string
}

export const NO_FILTERS: BoardFilters = { text: '', callId: '', column: '', mark: '', label: '', owner: '' }

const normalise = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function filterCards(cards: readonly Card[], filters: BoardFilters): Card[] {
  const text = normalise(filters.text.trim())
  return cards.filter((card) =>
    (!text || normalise(`${card.name} ${card.codigo}`).includes(text))
    && (!filters.callId || card.call_id === filters.callId)
    && (!filters.column || card.column === filters.column)
    && (!filters.mark || card.marks.some((mark) => mark.kind === filters.mark))
    && (!filters.label || card.labels.includes(filters.label))
    && (!filters.owner || card.next_action_owner === filters.owner),
  )
}

export type Move =
  /** Adds a mark; the team writes what is pending or which resource is recommended. */
  | { kind: 'mark'; mark: 'tal_vez' | 'recomendacion'; label: string }
  | { kind: 'unmark'; mark: 'tal_vez' | 'recomendacion'; label: string }
  /** Needs a human step recorded in the dossier: inviting or voting. */
  | { kind: 'dossier'; label: string }

/**
 * What can be done with a card from the board. Admitted, waiting list and «not this time» are never reached by moving
 * a card: they need the signed decision.
 */
export function movesFor(card: Card): Move[] {
  const moves: Move[] = []
  if (card.can_edit) {
    if (card.column === 'tal_vez') moves.push({ kind: 'unmark', mark: 'tal_vez', label: 'Quitar de «Tal vez»' })
    if (card.column === 'aspirantes' || card.column === 'entrevistados') {
      moves.push({ kind: 'mark', mark: 'tal_vez', label: 'Pasar a «Tal vez»' })
    }
    if (card.column === 'esta_vez_no') {
      moves.push({ kind: 'mark', mark: 'recomendacion', label: 'Recomendar otro recurso' })
    }
    if (card.column === 'recomendaciones') {
      moves.push({ kind: 'unmark', mark: 'recomendacion', label: 'Quitar la recomendación' })
    }
  }
  if (card.can_open_dossier) {
    if (card.stage === 'enviada' || card.stage === 'requisitos_en_revision') {
      moves.push({ kind: 'dossier', label: 'Convocar (en la ficha)' })
    } else if (['convocada', 'evaluacion_en_curso', 'pendiente_decision_humana', 'lista_espera'].includes(card.stage)) {
      moves.push({ kind: 'dossier', label: 'Votar la decisión (en la ficha)' })
    }
  }
  return moves
}

const PRESELECTION_STAGES = ['enviada', 'requisitos_en_revision']
const VOTING_STAGES = ['convocada', 'evaluacion_en_curso', 'pendiente_decision_humana', 'lista_espera']
const DECISION_COLUMNS: readonly Column[] = ['admitidos', 'lista_espera', 'esta_vez_no']

export type Drop = Move | { kind: 'blocked'; reason: string }

/**
 * What dropping a card on another column means. Each drop maps to the same human step as the card's buttons: a mark with
 * its note, inviting to selection or voting in the dossier. Nothing moves backwards: an earlier stage would need a
 * stage correction that Product has not approved yet. Returns null when the card is dropped where it already is.
 */
export function dropMove(card: Card, target: Column): Drop | null {
  if (target === card.column) return null
  const blocked = (reason: string): Drop => ({ kind: 'blocked', reason })
  const noEdit = blocked('Tu perfil no puede mover esta tarjeta.')

  if (target === 'tal_vez') {
    if (card.column !== 'aspirantes' && card.column !== 'entrevistados') return blocked('Solo pasan a «Tal vez» las tarjetas de Aspirantes o Entrevistados.')
    return card.can_edit ? { kind: 'mark', mark: 'tal_vez', label: 'Pasar a «Tal vez»' } : noEdit
  }
  if (card.column === 'tal_vez' && (target === 'aspirantes' || target === 'entrevistados')) {
    const back: Column = PRESELECTION_STAGES.includes(card.stage) ? 'aspirantes' : 'entrevistados'
    if (target !== back) return blocked(`Al quitar «Tal vez», la tarjeta vuelve a «${back === 'aspirantes' ? 'Aspirantes' : 'Entrevistados'}».`)
    return card.can_edit ? { kind: 'unmark', mark: 'tal_vez', label: 'Quitar de «Tal vez»' } : noEdit
  }
  if (target === 'recomendaciones') {
    if (card.column !== 'esta_vez_no') return blocked('Solo se recomienda otro recurso a quien ya tiene la decisión «Esta vez no».')
    return card.can_edit ? { kind: 'mark', mark: 'recomendacion', label: 'Recomendar otro recurso' } : noEdit
  }
  if (card.column === 'recomendaciones' && target === 'esta_vez_no') {
    return card.can_edit ? { kind: 'unmark', mark: 'recomendacion', label: 'Quitar la recomendación' } : noEdit
  }

  const noDossier = blocked('Tu perfil no puede abrir la ficha para decidir.')
  if (target === 'entrevistados' && PRESELECTION_STAGES.includes(card.stage)) {
    return card.can_open_dossier ? { kind: 'dossier', label: 'Convocar a selección (en la ficha)' } : noDossier
  }
  if (DECISION_COLUMNS.includes(target) && VOTING_STAGES.includes(card.stage)) {
    if (card.stage === 'lista_espera' && target !== 'admitidos') return blocked('Desde la lista de espera solo se puede votar la admisión.')
    return card.can_open_dossier ? { kind: 'dossier', label: 'Votar la decisión (en la ficha)' } : noDossier
  }
  return blocked('Las tarjetas no vuelven a una etapa anterior ni saltan pasos: cada cambio necesita su decisión registrada.')
}
