import { cardValue, newDeck, shuffle, type Card } from './cards'
import type { BotDifficulty } from './bot-difficulty'
import { scoreHandTotal, scorePegging, sumPoints } from './scoring'

/** Chooses two cards to lay away by averaging the kept hand over every possible starter. */
export function chooseDiscard(hand: Card[], isDealer: boolean, difficulty: BotDifficulty = 'normal'): Card[] {
  if (difficulty === 'easy') return shuffle(hand).slice(0, 2)
  const held = new Set(hand.map((card) => card.id))
  const starters = newDeck().filter((card) => !held.has(card.id))
  // Compare every toss against the same unseen cards so the candidates get an equal draw.
  const samples: [Card, Card, Card][] = []
  const passes = difficulty === 'pro' ? 3 : difficulty === 'hard' ? 1 : 0
  for (let pass = 0; pass < passes; pass++) {
    const deck = shuffle(starters)
    deck.forEach((card, i) => samples.push([card, deck[(i + 1) % deck.length], deck[(i + 2) % deck.length]]))
  }
  let best = hand.slice(0, 2)
  let bestValue = -Infinity

  for (let i = 0; i < hand.length; i++) {
    for (let j = i + 1; j < hand.length; j++) {
      const toss = [hand[i], hand[j]]
      const keep = hand.filter((_, k) => k !== i && k !== j)
      const [a, b, c, d] = keep
      const expected = starters.reduce((sum, starter) => sum + scoreHandTotal(a, b, c, d, starter), 0) / starters.length
      const crib = samples.length
        ? samples.reduce((sum, [first, second, cut]) => sum + scoreHandTotal(toss[0], toss[1], first, second, cut, true), 0) / samples.length
        : cribValue(toss)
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

type PeggingKnowledge = {
  knownCards?: Card[]
  opponentOut?: boolean
  pointsToWin?: number
  opponentPointsToWin?: number
}

export function choosePlay(hand: Card[], sequence: Card[], count: number, difficulty: BotDifficulty = 'normal', knowledge: PeggingKnowledge = {}): Card | null {
  const playable = hand.filter((card) => count + cardValue(card) <= 31)
  if (!playable.length) return null
  if (difficulty === 'easy') return playable[Math.floor(Math.random() * playable.length)]
  if (difficulty === 'hard' || difficulty === 'pro') {
    const known = new Set([...hand, ...sequence, ...(knowledge.knownCards ?? [])].map(card => card.id))
    const unseen = newDeck().filter(card => !known.has(card.id))
    let best = playable[0]
    let bestValue = -Infinity
    for (const card of playable) {
      const next = count + cardValue(card)
      const played = [...sequence, card]
      const points = sumPoints(scorePegging(played, next))
      if (points >= (knowledge.pointsToWin ?? Infinity)) return card
      const remaining = hand.filter(other => other.id !== card.id)
      const replies = knowledge.opponentOut || next === 31 ? [] : unseen.filter(reply => next + cardValue(reply) <= 31)
      let value = points + cardValue(card) * 0.01
      if (replies.length) {
        let risk = 0
        let worst = -Infinity
        for (const reply of replies) {
          const replyCount = next + cardValue(reply)
          const afterReply = [...played, reply]
          const replyPoints = sumPoints(scorePegging(afterReply, replyCount))
          let loss = replyPoints
          if (difficulty === 'pro') {
            if (replyPoints >= (knowledge.opponentPointsToWin ?? Infinity)) loss += 15
            else if (replyCount < 31) loss -= bestContinuation(remaining, afterReply, replyCount) * 0.8
          }
          risk += loss
          worst = Math.max(worst, loss)
        }
        value -= difficulty === 'pro' ? 0.65 * risk / replies.length + 0.35 * worst : risk / replies.length
      } else if (next < 31) {
        value += 1 + bestContinuation(remaining, played, next)
      }
      if (value > bestValue) {
        bestValue = value
        best = card
      }
    }
    return best
  }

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

function bestContinuation(hand: Card[], sequence: Card[], count: number) {
  let best = 0
  for (const card of hand) {
    const next = count + cardValue(card)
    if (next <= 31) best = Math.max(best, sumPoints(scorePegging([...sequence, card], next)))
  }
  return best
}
