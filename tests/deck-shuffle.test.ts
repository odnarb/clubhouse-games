import assert from 'node:assert/strict'
import test from 'node:test'
import { isRed, newDeck, type Card } from '../src/game/cards'
import { createGameDeck, riffleShuffle } from '../src/game/deck-shuffle'

// Reproducible Mulberry32 draws for exercising distributions and exact deal replay.
function seededRandomInt(seed: number) {
  return (bound: number) => {
    seed = (seed + 0x6d2b79f5) >>> 0
    let word = Math.imul(seed ^ seed >>> 15, seed | 1)
    word ^= word + Math.imul(word ^ word >>> 7, word | 61)
    return Math.floor(((word ^ word >>> 14) >>> 0) / 0x1_0000_0000 * bound)
  }
}

const ranksAndSuits = (cards: Card[]) => cards.map(card => card.id).sort()
const canonical = newDeck()

test('one riffle allows imperfect cuts and variable-length packets, preserving both halves', () => {
  const pack = Object.freeze(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
  // Cut 3/5. Drop left, left, right, right, right, left, then the last two right cards.
  const draws = [1,1,0,0,0,1,0,0, 0,0,5,4,3,0]
  const merged = riffleShuffle(pack, bound => {
    const next = draws.shift()
    assert.ok(next !== undefined && next >= 0 && next < bound)
    return next
  })
  assert.deepEqual(merged, ['a','b','d','e','f','c','g','h'])
  assert.equal(draws.length, 0)
  assert.deepEqual(riffleShuffle(pack, bound => bound - 1), ['h','a','b','c','d','e','f','g'])
  assert.deepEqual(riffleShuffle([], () => assert.fail()), [])
  assert.deepEqual(riffleShuffle(['a'], () => assert.fail()), ['a'])
})

test('casual deals reuse valid collected packs; competitive and incomplete packs always start fresh', () => {
  const reversed = Object.freeze([...canonical].reverse())
  for (const competitive of [true, false]) {
    const deal = (previous?: readonly Card[]) =>
      createGameDeck({ competitive, previous, randomInt: seededRandomInt(9348) })
    const fresh = deal()
    if (competitive) {
      assert.deepEqual(deal(canonical), fresh)
      assert.deepEqual(deal(reversed), fresh)
    } else {
      assert.notDeepEqual(deal(canonical), deal(reversed))
      assert.notDeepEqual(deal(canonical), fresh)
    }
    assert.deepEqual(deal(canonical.slice(1)), fresh)
    assert.deepEqual(deal([canonical[1], ...canonical.slice(1)]), fresh)
    assert.deepEqual(deal([{ ...canonical[0], rank: 2 }, ...canonical.slice(1)]), fresh)
    assert.deepEqual(deal([undefined as unknown as Card, ...canonical.slice(1)]), fresh)
    assert.deepEqual(ranksAndSuits(deal(reversed)), ranksAndSuits(canonical))
  }
  assert.deepEqual(ranksAndSuits(createGameDeck()), ranksAndSuits(canonical))
})

test('every deal includes the configured number of riffles and a final independent cut', () => {
  for (const competitive of [false, true]) {
    const choices = competitive ? 2 : 3
    for (let choice = 0; choice < choices; choice++) {
      const bounds: number[] = []
      const initialDraws = competitive ? 51 : 0
      const result = createGameDeck({ competitive, previous: canonical, randomInt: bound => {
        const call = bounds.length
        bounds.push(bound)
        if (call < initialDraws) return bound - 1 // Fisher–Yates leaves the canonical deck in place.
        if (call === initialDraws) return choice
        return bound === 37 ? 36 : 0 // Identity interleave. Choose the farthest legal final cut.
      } })
      assert.deepEqual(bounds.slice(0, initialDraws),
        Array.from({ length: initialDraws }, (_, index) => 52 - index))
      assert.equal(bounds[initialDraws], choices)
      const riffleBounds = [...Array<number>(52).fill(2), 52]
      const passes = (competitive ? 4 : 3) + choice
      assert.deepEqual(bounds.slice(initialDraws + 1, -1), Array.from({ length: passes }, () => riffleBounds).flat())
      assert.equal(bounds.at(-1), 37)
      assert.deepEqual(result, [...canonical.slice(44), ...canonical.slice(0, 44)])
    }
  }
})

test('competitive top cards vary across every position in the pack and successive hands have expected overlap', () => {
  const randomInt = seededRandomInt(0xf12dca)
  const topCards = new Set<string>()
  const seen = new Set<string>()
  let prevHand = new Set<string>()
  let overlap = 0
  let red = 0
  const samples = 2500
  for (let i = 0; i < samples; i++) {
    const cards = createGameDeck({ competitive: true, previous: canonical, randomInt })
    assert.deepEqual(ranksAndSuits(cards), ranksAndSuits(canonical))
    topCards.add(cards[0].id)
    if (isRed(cards[0].suit)) red++
    const hand = cards.slice(0, 6).map(card => card.id)
    seen.add(hand.join(','))
    overlap += hand.filter(id => prevHand.has(id)).length
    prevHand = new Set(hand)
  }
  assert.equal(topCards.size, 52)
  assert.equal(seen.size, samples)
  assert.ok(Math.abs(red / samples - 0.5) < 0.05)
  assert.ok(Math.abs(overlap / (samples - 1) - 36 / 52) < 0.09)
})
