import { cardValue, type Card } from './cards'

export type ScoreKind =
  | 'fifteen'
  | 'thirty-one'
  | 'pair'
  | 'pair-royal'
  | 'double-pair-royal'
  | 'run'
  | 'flush'
  | 'nobs'

export type ScoreItem = {
  kind: ScoreKind
  points: number
  cards: Card[]
}

export type HandScore = {
  items: ScoreItem[]
  total: number
}

export const sumPoints = (items: ScoreItem[]) => items.reduce((sum, item) => sum + item.points, 0)

// Five cards have 6,175 possible physical rank combinations. Distinct ranks occupy
// separate base-six digits, so this key is independent of suit and card order.
const rankDigit = Array.from({ length: 14 }, (_, rank) => rank === 0 ? 0 : 6 ** (rank - 1))
const rankScores = new Map<number, number>()

function fiveCardRankPoints(cards: Card[]): number {
  const pips = cards.map(cardValue)
  const pipTotal = pips.reduce((total, value) => total + value, 0)
  let points = pipTotal === 15 ? 2 : 0
  for (let i = 0; i < 5; i++) {
    if (pipTotal - pips[i] === 15) points += 2 // Four-card fifteen.
    for (let j = i + 1; j < 5; j++) {
      const pair = pips[i] + pips[j]
      if (pair === 15) points += 2
      if (pipTotal - pair === 15) points += 2 // The other three cards.
    }
  }
  const counts = new Uint8Array(14)
  for (const card of cards) counts[card.rank]++
  let runLength = 0
  let runWays = 1
  for (let rank = 1; rank <= 14; rank++) {
    const copies = counts[rank] ?? 0 // The final empty rank closes a run ending on a king.
    if (copies) {
      points += copies * (copies - 1) // Two points for each distinct pair.
      runLength++
      runWays *= copies
    } else {
      if (runLength >= 3) points += runLength * runWays
      runLength = 0
      runWays = 1
    }
  }
  return points
}

/** Exact four-card hand or crib total for callers that do not need a scoring breakdown. */
export function scoreHandTotal(a: Card, b: Card, c: Card, d: Card, starter: Card, isCrib = false): number {
  const key = rankDigit[a.rank] + rankDigit[b.rank] + rankDigit[c.rank] + rankDigit[d.rank] + rankDigit[starter.rank]
  const flush = a.suit === b.suit && a.suit === c.suit && a.suit === d.suit
    ? (a.suit === starter.suit ? 5 : isCrib ? 0 : 4) : 0
  const nobs = (a.rank === 11 && a.suit === starter.suit) || (b.rank === 11 && b.suit === starter.suit)
    || (c.rank === 11 && c.suit === starter.suit) || (d.rank === 11 && d.suit === starter.suit)
  let ranks = rankScores.get(key)
  if (ranks === undefined) {
    ranks = fiveCardRankPoints([a, b, c, d, starter])
    rankScores.set(key, ranks)
  }
  return ranks + flush + Number(nobs)
}

/** Scores a four-card hand or crib with the starter, in the order players count aloud. */
export function scoreHand(hand: Card[], starter: Card, isCrib = false): HandScore {
  const cards = [...hand, starter]
  const items: ScoreItem[] = []

  for (let mask = 1; mask < 1 << cards.length; mask++) {
    const subset = cards.filter((_, i) => mask & (1 << i))
    if (subset.length > 1 && subset.reduce((sum, card) => sum + cardValue(card), 0) === 15) {
      items.push({ kind: 'fifteen', points: 2, cards: subset })
    }
  }

  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      if (cards[i].rank === cards[j].rank) items.push({ kind: 'pair', points: 2, cards: [cards[i], cards[j]] })
    }
  }

  // Only the longest runs count; duplicated ranks multiply them (double and triple runs).
  const byRank = new Map<number, Card[]>()
  for (const card of cards) byRank.set(card.rank, [...(byRank.get(card.rank) ?? []), card])
  for (let start = 1; start <= 13; start++) {
    if (!byRank.has(start) || byRank.has(start - 1)) continue
    let end = start
    while (byRank.has(end + 1)) end++
    const length = end - start + 1
    if (length < 3) continue
    let runs: Card[][] = [[]]
    for (let rank = start; rank <= end; rank++) {
      runs = runs.flatMap((run) => (byRank.get(rank) ?? []).map((card) => [...run, card]))
    }
    for (const run of runs) items.push({ kind: 'run', points: length, cards: run })
  }

  const suit = hand[0]?.suit
  if (suit && hand.every((card) => card.suit === suit)) {
    if (starter.suit === suit) items.push({ kind: 'flush', points: 5, cards })
    else if (!isCrib) items.push({ kind: 'flush', points: 4, cards: [...hand] })
  }

  const nobs = hand.find((card) => card.rank === 11 && card.suit === starter.suit)
  if (nobs) items.push({ kind: 'nobs', points: 1, cards: [nobs, starter] })

  return { items, total: sumPoints(items) }
}

/** Points for the card just laid during the play, given the cards since the count last reset. */
export function scorePegging(sequence: Card[], count: number): ScoreItem[] {
  const items: ScoreItem[] = []
  const last = sequence[sequence.length - 1]
  if (!last) return items

  if (count === 15) items.push({ kind: 'fifteen', points: 2, cards: [...sequence] })
  if (count === 31) items.push({ kind: 'thirty-one', points: 2, cards: [...sequence] })

  let same = 1
  while (same < sequence.length && sequence[sequence.length - 1 - same].rank === last.rank) same++
  if (same === 2) items.push({ kind: 'pair', points: 2, cards: sequence.slice(-2) })
  if (same === 3) items.push({ kind: 'pair-royal', points: 6, cards: sequence.slice(-3) })
  if (same >= 4) items.push({ kind: 'double-pair-royal', points: 12, cards: sequence.slice(-4) })

  for (let length = sequence.length; length >= 3; length--) {
    const ranks = sequence
      .slice(-length)
      .map((card) => card.rank)
      .sort((a, b) => a - b)
    if (ranks.every((rank, i) => i === 0 || rank === ranks[i - 1] + 1)) {
      items.push({ kind: 'run', points: length, cards: sequence.slice(-length) })
      break
    }
  }

  return items
}

const WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
  'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven',
  'twenty-eight', 'twenty-nine',
]

export const numberWord = (value: number) => WORDS[value] ?? String(value)

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function playName(item: ScoreItem) {
  switch (item.kind) {
    case 'fifteen':
      return 'fifteen'
    case 'thirty-one':
      return 'thirty-one'
    case 'pair':
      return 'a pair'
    case 'pair-royal':
      return 'a pair royal'
    case 'double-pair-royal':
      return 'a double pair royal'
    case 'run':
      return `a run of ${numberWord(item.cards.length)}`
    case 'flush':
      return 'a flush'
    case 'nobs':
      return 'his nobs'
  }
}

/** "Fifteen for two", or "Fifteen two, and a pair is four" when one card scores twice. */
export function peggingPhrase(items: ScoreItem[]) {
  if (items.length === 1) return capitalize(`${playName(items[0])} for ${numberWord(items[0].points)}`)
  let running = 0
  const parts = items.map((item, i) => {
    running += item.points
    return i === 0 ? `${playName(item)} ${numberWord(running)}` : `and ${playName(item)} is ${numberWord(running)}`
  })
  return capitalize(parts.join(', '))
}

/** Short label for one line of the show breakdown. */
export function itemLabel(item: ScoreItem) {
  switch (item.kind) {
    case 'fifteen':
      return 'Fifteen'
    case 'pair':
      return 'Pair'
    case 'run':
      return `Run of ${numberWord(item.cards.length)}`
    case 'flush':
      return `Flush of ${numberWord(item.cards.length)}`
    case 'nobs':
      return 'His nobs'
    default:
      return capitalize(playName(item))
  }
}

/** The count as a player would say it: "Fifteen two, fifteen four, and a pair is six." */
export function showPhrase(items: ScoreItem[]) {
  if (!items.length) return 'Zero points.'
  let running = 0
  const parts = items.map((item) => {
    running += item.points
    const total = numberWord(running)
    switch (item.kind) {
      case 'fifteen':
        return `fifteen ${total}`
      case 'run':
        return `a run of ${numberWord(item.cards.length)} is ${total}`
      default:
        return `${playName(item)} is ${total}`
    }
  })
  if (parts.length > 1) parts[parts.length - 1] = `and ${parts[parts.length - 1]}`
  return `${capitalize(parts.join(', '))}.`
}
