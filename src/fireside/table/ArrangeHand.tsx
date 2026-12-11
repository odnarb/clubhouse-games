import { cardName, type Card } from '../../game/cards'
import { CardChip } from '../cards'
import { IconChevronLeft, IconChevronRight } from '../icons'

export function ArrangeHand({ cards, onMove }: { cards: Card[]; onMove: (id: string, to: number) => void }) {
  if (cards.length < 2) return null
  return (
    <details className="fs-arrange-hand">
      <summary>Arrange hand</summary>
      <ol aria-label="Cards in hand order">
        {cards.map((card, i) => <li key={card.id}>
          <span>{i + 1}.</span>
          <span aria-label={cardName(card)}><CardChip card={card} /></span>
          <button type="button" aria-label={`Move ${cardName(card)} earlier`} disabled={!i}
            onClick={() => onMove(card.id, i - 1)}><IconChevronLeft /></button>
          <button type="button" aria-label={`Move ${cardName(card)} later`} disabled={i === cards.length - 1}
            onClick={() => onMove(card.id, i + 1)}><IconChevronRight /></button>
        </li>)}
      </ol>
    </details>
  )
}
