import assert from 'node:assert/strict'
import test from 'node:test'
import { newDeck, sortHand } from '../src/game/cards'
import { moveHandCard, orderedHand, restorePositions, savedPositions } from '../src/fireside/table/hand-order'

const deck = newDeck()
const deal = [deck[45], deck[3], deck[20], deck[5], deck[32], deck[13]]
const ids = (cards: typeof deal) => cards.map(card => card.id)

test('each deal opens sorted and reordering keeps identity, discards and plays independent', () => {
  const sorted = orderedHand(deal, [])
  assert.deepEqual(sorted, sortHand(deal))
  const moved = moveHandCard(sorted, sorted[0].id, 4)
  assert.deepEqual(moved, [sorted[1], sorted[2], sorted[3], sorted[4], sorted[0], sorted[5]])
  assert.deepEqual(moveHandCard(moved, sorted[0].id, 0), sorted)
  const kept = deal.filter(card => card !== sorted[1] && card !== sorted[3])
  assert.deepEqual(orderedHand(kept, ids(moved)), moved.filter(card => kept.includes(card)))
  assert.deepEqual(orderedHand([kept[1], kept[0]], ids(moved)), moved.filter(card => kept.slice(0, 2).includes(card)))
  assert.equal(moveHandCard(moved, 'missing', 0), moved)
  assert.equal(moveHandCard(moved, moved[0].id, 8), moved)
})

test('resume restores only a valid positional permutation for the same deal and size', () => {
  const sorted = sortHand(deal)
  const moved = moveHandCard(sorted, sorted[4].id, 1)
  const encoded = savedPositions(moved, '7:3')
  assert.deepEqual(Object.keys(JSON.parse(encoded)).sort(), ['deal', 'places'])
  assert.deepEqual(restorePositions(encoded, '7:3', deal), ids(moved))
  assert.deepEqual(restorePositions(encoded, '8:3', deal), [])
  assert.deepEqual(restorePositions(encoded, '7:4', deal), [])
  assert.deepEqual(restorePositions(encoded, '7:3', deal.slice(2)), [])
  for (const places of [[0, 1, 1, 3, 4, 5], [0, 1, 2, 3, 4, 6], [0, 1, 2, 3, '4', 5]]) {
    assert.deepEqual(restorePositions(JSON.stringify({ deal: '7:3', places }), '7:3', deal), [])
  }
  assert.deepEqual(restorePositions('broken', '7:3', deal), [])
})
