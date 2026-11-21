export type Suit = 'S' | 'H' | 'D' | 'C'

export type Card = {
  id: string
  /** 1 (ace) through 13 (king). */
  rank: number
  suit: Suit
}

export const SUITS: Suit[] = ['S', 'H', 'D', 'C']

const RANK_LABELS: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }
const RANK_NAMES: Record<number, string> = { 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' }
const SUIT_NAMES: Record<Suit, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' }
const SUIT_ORDER: Record<Suit, number> = { S: 0, H: 1, C: 2, D: 3 }

/** Pip value used for fifteens and the count: court cards are worth ten. */
export const cardValue = (card: Card) => Math.min(card.rank, 10)

export const rankLabel = (rank: number) => RANK_LABELS[rank] ?? String(rank)

export const isRed = (suit: Suit) => suit === 'H' || suit === 'D'

export const cardName = (card: Card) => `${RANK_NAMES[card.rank] ?? card.rank} of ${SUIT_NAMES[card.suit]}`

export function newDeck(): Card[] {
  return SUITS.flatMap((suit) =>
    Array.from({ length: 13 }, (_, i) => ({ id: `${i + 1}${suit}`, rank: i + 1, suit })),
  )
}

export function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function sortHand(cards: Card[]) {
  return [...cards].sort((a, b) => a.rank - b.rank || SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit])
}
