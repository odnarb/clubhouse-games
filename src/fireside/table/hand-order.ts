import { sortHand, type Card } from '../../game/cards'

/** Game state always owns which cards are available. Only their display order is personal. */
export function orderedHand(cards: Card[], ids: string[]): Card[] {
  const sorted = sortHand(cards)
  const remaining = new Map(sorted.map(card => [card.id, card]))
  const ordered: Card[] = []
  for (const id of ids) {
    const card = remaining.get(id)
    if (card) {
      ordered.push(card)
      remaining.delete(id)
    }
  }
  return [...ordered, ...remaining.values()]
}

export function moveHandCard(cards: Card[], id: string, to: number): Card[] {
  const from = cards.findIndex(card => card.id === id)
  if (from < 0 || from === to || !Number.isInteger(to) || to < 0 || to >= cards.length) return cards
  const next = [...cards]
  const [card] = next.splice(from, 1)
  next.splice(to, 0, card)
  return next
}

// Persist positions, never the contents of a live player's hand.
export function savedPositions(cards: Card[], deal: string): string {
  const sorted = sortHand(cards)
  return JSON.stringify({ deal, places: cards.map(card => sorted.indexOf(card)) })
}

export function restorePositions(raw: string | null, deal: string, cards: Card[]): string[] {
  if (!raw) return []
  try {
    const saved = JSON.parse(raw)
    const places: unknown = saved?.places
    if (saved?.deal !== deal || !Array.isArray(places) || places.length !== cards.length ||
        new Set(places).size !== cards.length ||
        !places.every(i => Number.isInteger(i) && i >= 0 && i < cards.length)) return []
    const sorted = sortHand(cards)
    return places.map(i => sorted[i].id)
  } catch {
    return []
  }
}
