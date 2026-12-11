import { newDeck, SUITS, type Card } from './cards'

type RandomInt = (maxExclusive: number) => number

const entropy = new Uint32Array(128)
let entropyIndex = entropy.length

// Reject the short tail of the uint32 range so every legal index is equally likely.
function secureRandomInt(maxExclusive: number): number {
  const range = 0x1_0000_0000
  const limit = range - range % maxExclusive
  let value: number
  do {
    if (entropyIndex === entropy.length) {
      globalThis.crypto.getRandomValues(entropy)
      entropyIndex = 0
    }
    value = entropy[entropyIndex++]
  } while (value >= limit)
  return value % maxExclusive
}

/** Make an imperfect cut, then interleave the halves without disturbing their internal order. */
export function riffleShuffle<T>(cards: readonly T[], randomInt: RandomInt = secureRandomInt): T[] {
  const size = cards.length
  if (size < 2) return [...cards]

  let cut = 0
  for (let i = 0; i < size; i++) cut += randomInt(2)
  cut = Math.max(1, Math.min(size - 1, cut))

  // Drawing in proportion to each half's size naturally releases runs of one or more cards.
  let left = 0
  let right = cut
  const result: T[] = []
  while (left < cut && right < size) {
    const leftRemaining = cut - left
    const takeLeft = randomInt(leftRemaining + size - right) < leftRemaining
    result.push(takeLeft ? cards[left++] : cards[right++])
  }
  return result.concat(cards.slice(left, cut), cards.slice(right))
}

function completePack(cards: readonly Card[] | undefined): cards is readonly Card[] {
  if (!Array.isArray(cards) || cards.length !== 52) return false
  const ids = new Set<string>()
  for (const card of cards) {
    if (!card || !Number.isInteger(card.rank) || card.rank < 1 || card.rank > 13 ||
        !SUITS.includes(card.suit) || card.id !== `${card.rank}${card.suit}`) return false
    ids.add(card.id)
  }
  return ids.size === 52
}

function uniformDeck(randomInt: RandomInt): Card[] {
  const cards = newDeck()
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

/** Live competitive deals always start fresh. A casual table can gather its previous physical pack. */
export function createGameDeck({ competitive = false, previous, randomInt = secureRandomInt }: {
  competitive?: boolean
  previous?: readonly Card[]
  randomInt?: RandomInt
} = {}): Card[] {
  let cards = !competitive && completePack(previous) ? previous : uniformDeck(randomInt)
  const passes = competitive ? 4 + randomInt(2) : 3 + randomInt(3)
  for (let i = 0; i < passes; i++) cards = riffleShuffle(cards, randomInt)
  // Make a final, independent player's cut with at least eight cards in each packet.
  const cut = 8 + randomInt(cards.length - 15)
  return [...cards.slice(cut), ...cards.slice(0, cut)]
}
