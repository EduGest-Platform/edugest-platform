// Coordination board: the seven columns of PO decision D8, the filters and which moves exist without a vote.
// The server derives each column and checks every change. This file only arranges what it returns.
import type { Schemas } from '../shared/api/client'
import { localizedRecord, tr, withTexts } from './i18n'

export type Card = Schemas['BoardCardOut']
export type Column = Card['column']
export type Label = Card['labels'][number]
export type Opinion = Schemas['ObservationOut']['opinion']

export const COLUMNS: { id: Column; title: string; hint: string }[] = [
  withTexts({ id: 'aspirantes' as Column }, { title: ['1 · Aspirantes', '1 · Applicants'], hint: ['Entran solas al inscribirse', 'They arrive when they apply'] }),
  withTexts({ id: 'entrevistados' as Column }, { title: ['2 · Entrevistados', '2 · Interviewed'], hint: ['Convocadas a selección', 'Invited to selection'] }),
  withTexts({ id: 'admitidos' as Column }, { title: ['3 · Admitidos', '3 · Admitted'], hint: ['Solo con decisión firmada', 'Only with a signed decision'] }),
  withTexts({ id: 'lista_espera' as Column }, { title: ['4 · Lista de espera', '4 · Waiting list'], hint: ['Solo con decisión', 'Only with a decision'] }),
  withTexts({ id: 'tal_vez' as Column }, { title: ['5 · Tal vez', '5 · Maybe'], hint: ['Quedan detalles por cerrar', 'Details still open'] }),
  withTexts({ id: 'esta_vez_no' as Column }, { title: ['6 · Esta vez no', '6 · Not this time'], hint: ['Solo con decisión', 'Only with a decision'] }),
  withTexts({ id: 'recomendaciones' as Column }, { title: ['7 · Recomendaciones', '7 · Recommendations'], hint: ['No admitidas con otro recurso', 'Not admitted, referred elsewhere'] }),
]

export const LABEL_TEXT: Record<Label, string> = localizedRecord({
  documentacion_pendiente: ['Documentación pendiente', 'Documents pending'],
  pendiente_de_llamada: ['Pendiente de llamada', 'Call pending'],
  segunda_entrevista: ['Segunda entrevista', 'Second interview'],
  revisar_requisitos: ['Revisar requisitos', 'Check requirements'],
})

export const OPINION_TEXT: Record<Opinion, string> = localizedRecord({
  sin_opinion: ['Solo observación', 'Observation only'],
  a_favor: ['A favor', 'In favour'],
  con_dudas: ['Con dudas', 'Unsure'],
  en_contra: ['En contra', 'Against'],
})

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
    if (card.column === 'tal_vez') moves.push({ kind: 'unmark', mark: 'tal_vez', label: tr('Quitar de «Tal vez»', 'Remove from «Maybe»') })
    if (card.column === 'aspirantes' || card.column === 'entrevistados') {
      moves.push({ kind: 'mark', mark: 'tal_vez', label: tr('Pasar a «Tal vez»', 'Move to «Maybe»') })
    }
    if (card.column === 'esta_vez_no') {
      moves.push({ kind: 'mark', mark: 'recomendacion', label: tr('Recomendar otro recurso', 'Recommend another resource') })
    }
    if (card.column === 'recomendaciones') {
      moves.push({ kind: 'unmark', mark: 'recomendacion', label: tr('Quitar la recomendación', 'Remove the recommendation') })
    }
  }
  if (card.can_open_dossier) {
    if (card.stage === 'enviada' || card.stage === 'requisitos_en_revision') {
      moves.push({ kind: 'dossier', label: tr('Convocar (en la ficha)', 'Invite (in the record)') })
    } else if (['convocada', 'evaluacion_en_curso', 'pendiente_decision_humana', 'lista_espera'].includes(card.stage)) {
      moves.push({ kind: 'dossier', label: tr('Votar la decisión (en la ficha)', 'Vote on the decision (in the record)') })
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
  const noEdit = blocked(tr('Tu perfil no puede mover esta tarjeta.', 'Your profile cannot move this card.'))

  if (target === 'tal_vez') {
    if (card.column !== 'aspirantes' && card.column !== 'entrevistados') return blocked(tr('Solo pasan a «Tal vez» las tarjetas de Aspirantes o Entrevistados.', 'Only Applicants or Interviewed cards can move to «Maybe».'))
    return card.can_edit ? { kind: 'mark', mark: 'tal_vez', label: tr('Pasar a «Tal vez»', 'Move to «Maybe»') } : noEdit
  }
  if (card.column === 'tal_vez' && (target === 'aspirantes' || target === 'entrevistados')) {
    const back: Column = PRESELECTION_STAGES.includes(card.stage) ? 'aspirantes' : 'entrevistados'
    if (target !== back) return blocked(tr(`Al quitar «Tal vez», la tarjeta vuelve a «${back === 'aspirantes' ? 'Aspirantes' : 'Entrevistados'}».`, `When «Maybe» is removed, the card goes back to «${back === 'aspirantes' ? 'Applicants' : 'Interviewed'}».`))
    return card.can_edit ? { kind: 'unmark', mark: 'tal_vez', label: tr('Quitar de «Tal vez»', 'Remove from «Maybe»') } : noEdit
  }
  if (target === 'recomendaciones') {
    if (card.column !== 'esta_vez_no') return blocked(tr('Solo se recomienda otro recurso a quien ya tiene la decisión «Esta vez no».', 'Another resource is only recommended after a «Not this time» decision.'))
    return card.can_edit ? { kind: 'mark', mark: 'recomendacion', label: tr('Recomendar otro recurso', 'Recommend another resource') } : noEdit
  }
  if (card.column === 'recomendaciones' && target === 'esta_vez_no') {
    return card.can_edit ? { kind: 'unmark', mark: 'recomendacion', label: tr('Quitar la recomendación', 'Remove the recommendation') } : noEdit
  }

  const noDossier = blocked(tr('Tu perfil no puede abrir la ficha para decidir.', 'Your profile cannot open the record to decide.'))
  if (target === 'entrevistados' && PRESELECTION_STAGES.includes(card.stage)) {
    return card.can_open_dossier ? { kind: 'dossier', label: tr('Convocar a selección (en la ficha)', 'Invite to selection (in the record)') } : noDossier
  }
  if (DECISION_COLUMNS.includes(target) && VOTING_STAGES.includes(card.stage)) {
    if (card.stage === 'lista_espera' && target !== 'admitidos') return blocked(tr('Desde la lista de espera solo se puede votar la admisión.', 'From the waiting list you can only vote for admission.'))
    return card.can_open_dossier ? { kind: 'dossier', label: tr('Votar la decisión (en la ficha)', 'Vote on the decision (in the record)') } : noDossier
  }
  return blocked(tr('Las tarjetas no vuelven a una etapa anterior ni saltan pasos: cada cambio necesita su decisión registrada.', 'Cards never go back a stage or skip steps: each change needs its recorded decision.'))

}
