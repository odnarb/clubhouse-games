import { cardValue, newDeck, type Card } from './cards'
import { scoreHand, scorePegging, sumPoints } from './scoring'

/** Chooses two cards to lay away by averaging the kept hand over every possible starter. */
export function chooseDiscard(hand: Card[], isDealer: boolean): Card[] {
  const held = new Set(hand.map((card) => card.id))
  const starters = newDeck().filter((card) => !held.has(card.id))
  let best = hand.slice(0, 2)
  let bestValue = -Infinity

  for (let i = 0; i < hand.length; i++) {
    for (let j = i + 1; j < hand.length; j++) {
      const toss = [hand[i], hand[j]]
      const keep = hand.filter((_, k) => k !== i && k !== j)
      const expected = starters.reduce((sum, starter) => sum + scoreHand(keep, starter).total, 0) / starters.length
      const crib = cribValue(toss)
      const value = expected + (isDealer ? crib : -crib)
      if (value > bestValue) {
        bestValue = value
        best = toss
      }
    }
  }
  return best
}

/** Rough worth of two cards to whoever owns the crib. */
function cribValue([a, b]: Card[]) {
  let value = 0
  if (a.rank === b.rank) value += 2
  if (cardValue(a) + cardValue(b) === 15) value += 2
  if (a.rank === 5) value += 1
  if (b.rank === 5) value += 1
  if (Math.abs(a.rank - b.rank) === 1) value += 0.5
  if (a.suit === b.suit) value += 0.2
  return value
}

/** Picks a card for the play, or null when no card fits and the opponent must say go. */
export function choosePlay(hand: Card[], sequence: Card[], count: number): Card | null {
  const playable = hand.filter((card) => count + cardValue(card) <= 31)
  if (!playable.length) return null

  let best = playable[0]
  let bestValue = -Infinity
  for (const card of playable) {
    const next = count + cardValue(card)
    const points = sumPoints(scorePegging([...sequence, card], next))
    let value = points * 10

    if (points === 0) {
      // Avoid leaving an easy fifteen or thirty-one, or the middle of a run.
      if (next === 5 || next === 21) value -= 4
      const previous = sequence[sequence.length - 1]
      if (previous && Math.abs(previous.rank - card.rank) <= 2 && previous.rank !== card.rank) value -= 0.8
    }
    if (count === 0) {
      if (cardValue(card) < 5) value += 2
      if (card.rank === 5) value -= 3
      if (hand.filter((other) => other.rank === card.rank).length > 1) value += 1
    }
    // Hold low cards back for the go.
    value += cardValue(card) * 0.15 + Math.random() * 0.2

    if (value > bestValue) {
      bestValue = value
      best = card
    }
  }
  return best
}
