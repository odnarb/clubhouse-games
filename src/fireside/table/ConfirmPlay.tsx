import { useState } from 'react'
import { cardName, type Card } from '../../game/cards'
import { useTablePreferences } from '../table-preferences'
import { CardChip } from '../cards'

export function usePeggingChoice(turnKey: string) {
  const { confirmPegging } = useTablePreferences()
  const [pick, setPick] = useState<{ turn: string; card: Card } | null>(null)
  const chosen = confirmPegging && pick?.turn === turnKey ? pick.card : null
  function choose(card: Card, commit: (card: Card) => void) {
    if (confirmPegging) setPick(chosen?.id === card.id ? null : { turn: turnKey, card })
    else commit(card)
  }
  function commitChosen(commit: (card: Card) => void) {
    if (!chosen) return
    setPick(null)
    commit(chosen)
  }
  return { chosen, choose, commitChosen }
}

export function ConfirmPlay({ card, onConfirm }: { card: Card; onConfirm: () => void }) {
  return <button type="button" className="fs-btn fs-table-primary fs-confirm-play" data-hint-target="action"
    aria-label={'Play ' + cardName(card)} onClick={onConfirm}>Play <CardChip card={card} /></button>
}
