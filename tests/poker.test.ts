import test from 'node:test'
import assert from 'node:assert/strict'
import { newDeck, type Card, type Suit } from '../src/game/cards'
import { actPoker, advancePokerBots, bestPokerHand, newPokerGame, nextPokerHand, pokerView, topUpPoker, type PokerGame } from '../shared/poker'

function table(stacks: number[]) {
  return newPokerGame(stacks.map((stack, i) => ({ id: String(i), name: `Player ${i}`, stack })))
}

function cards(text: string): Card[] {
  return text.split(' ').map(value => {
    const rank = 'A23456789TJQK'.indexOf(value[0]) + 1
    const suit = value[1] as Suit
    return { rank, suit, id: `${rank}${suit}` }
  })
}

function setRunout(game: PokerGame, hands: string[], board: string) {
  game.seats.forEach((s, i) => { s.hole = cards(hands[i]) })
  const community = cards(board)
  const used = new Set([...game.seats.flatMap(s => s.hole), ...community].map(c => c.id))
  const remaining = newDeck().filter(c => !used.has(c.id))
  const draws = [remaining.pop()!, ...community.slice(0, 3), remaining.pop()!, community[3], remaining.pop()!, community[4]]
  game.deck = [...remaining, ...draws.reverse()]
}

test('deal, blind option, street order, raise price and immutable private views', () => {
  let game = table([1000, 1000, 1000])
  assert.deepEqual([game.button, game.smallBlind, game.bigBlind, game.actorId], [0, 1, 2, '0'])
  assert.equal(new Set([...game.deck, ...game.seats.flatMap(s => s.hole)].map(c => c.id)).size, 52)
  const view = pokerView(game, '0')
  assert.deepEqual(view.seats.map(s => s.hole.length), [2, 0, 0])
  assert.equal('deck' in view, false)
  view.seats[0].hole[0].rank = -1
  assert.notEqual(game.seats[0].hole[0].rank, -1)
  assert.throws(() => actPoker(game, '1', { type: 'call' }))
  assert.throws(() => actPoker(game, '0', { type: 'check' }))
  assert.throws(() => actPoker(game, '0', { type: 'raise', to: 19 }))
  assert.throws(() => actPoker(game, '0', { type: 'raise', to: 30.1 }))
  assert.throws(() => topUpPoker(game, '0'))
  const previous = game
  game = actPoker(game, '0', { type: 'call' })
  assert.equal(previous.seats[0].stack, 1000)
  game = actPoker(game, '1', { type: 'call' })
  assert.equal(pokerView(game, '2').legal!.toCall, 0)
  game = actPoker(game, '2', { type: 'check' })
  assert.deepEqual([game.street, game.actorId, game.board.length], ['flop', '1', 3])
  game = actPoker(game, '1', { type: 'raise', to: 40 })
  assert.deepEqual(pokerView(game, '2').legal, { toCall: 40, minRaiseTo: 80, maxRaiseTo: 990, canRaise: true })
})

test('heads-up button acts first preflop and last postflop; uncalled blind returns without revealing', () => {
  let game = table([1000, 1000])
  assert.deepEqual([game.button, game.smallBlind, game.bigBlind, game.actorId], [0, 0, 1, '0'])
  const folded = actPoker(game, '0', { type: 'fold' })
  assert.equal(folded.street, 'finished')
  assert.equal(pokerView(folded, '0').pot, 10)
  assert.equal(folded.results[0].amount, 10)
  assert.deepEqual(folded.seats.map(s => s.stack), [995, 1005])
  assert.deepEqual(pokerView(folded, 'spectator').seats.map(s => s.hole), [[], []])
  assert.deepEqual(nextPokerHand(folded).smallBlind, 1)
  assert.equal(topUpPoker(folded, '0').seats[0].stack, 1000)
  game = actPoker(game, '0', { type: 'call' })
  game = actPoker(game, '1', { type: 'check' })
  assert.equal(game.actorId, '1')
})

test('older WebViews can play, inspect private views and refill without structuredClone', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'structuredClone')!
  Object.defineProperty(globalThis, 'structuredClone', { ...descriptor, value: undefined })
  try {
    const game = table([1000, 1000])
    const view = pokerView(game, '0')
    view.seats[0].hole.length = 0
    assert.equal(game.seats[0].hole.length, 2)
    const folded = actPoker(game, '0', { type: 'fold' })
    assert.equal(topUpPoker(folded, '0').seats[0].stack, 1000)
    assert.equal(game.street, 'preflop')
  } finally { Object.defineProperty(globalThis, 'structuredClone', descriptor) }
})

test('a lone funded small blind against a short all-in big blind runs out with the difference refunded', () => {
  const game = table([100, 3])
  assert.equal(game.street, 'finished')
  assert.equal(game.board.length, 5)
  assert.equal(game.seats[0].contributed, 3)
  assert.equal(pokerView(game, '').pot, 6)
  assert.equal(game.seats.reduce((sum, s) => sum + s.stack, 0), 103)
})

test('three unequal all-ins pay separate main and side winners and return the unmatched chips', () => {
  let game = table([100, 250, 400])
  setRunout(game, ['AS AH', 'KS KH', 'QC QS'], '2H 7D 9C JS 3D')
  game = actPoker(game, '0', { type: 'raise', to: 100 })
  game = actPoker(game, '1', { type: 'raise', to: 250 })
  assert.equal(pokerView(game, '2').legal!.canRaise, false)
  game = actPoker(game, '2', { type: 'call' })
  assert.deepEqual(game.pots, [{ amount: 300, winnerIds: ['0'] }, { amount: 300, winnerIds: ['1'] }])
  assert.deepEqual(game.seats.map(s => s.stack), [300, 300, 150])
  assert.deepEqual(pokerView(game, '').seats.map(s => s.hole.length), [2, 2, 2])
  assert.deepEqual(game.results.map(s => s.best.length), [5, 5])
})

test('board plays for both players; chips from folded seats do not create side pots or leak cards', () => {
  let game = table([100, 100, 100])
  setRunout(game, ['2S 3S', '4C 5C', '6D 7D'], 'TH JH QH KH AH')
  game = actPoker(game, '0', { type: 'raise', to: 100 })
  game = actPoker(game, '1', { type: 'fold' })
  game = actPoker(game, '2', { type: 'call' })
  assert.deepEqual(game.pots, [{ amount: 205, winnerIds: ['2', '0'] }])
  assert.deepEqual(game.seats.map(s => s.stack), [102, 95, 103])
  assert.deepEqual(pokerView(game, '0').seats.map(s => s.hole.length), [2, 0, 2])
  assert.equal(game.results[0].hand, 'Straight flush')
})

test('uncalled portion of an oversized wager is identified before showdown', () => {
  let game = table([100, 50])
  game = actPoker(game, '0', { type: 'raise', to: 100 })
  game = actPoker(game, '1', { type: 'call' })
  assert.equal(game.seats[0].contributed, 50)
  assert.equal(game.results.reduce((sum, a) => sum + a.amount, 0), 100)
  assert.ok(game.log.some(line => line.includes('50 uncalled')))
})

test('short all-in does not reopen a raise to a player who has already called', () => {
  let game = table([100, 100, 15])
  game = actPoker(game, '0', { type: 'call' })
  game = actPoker(game, '1', { type: 'call' })
  game = actPoker(game, '2', { type: 'raise', to: 15 })
  assert.equal(pokerView(game, '0').legal!.canRaise, false)
  assert.throws(() => actPoker(game, '0', { type: 'raise', to: 25 }))
})

test('ace-low straights, kickers, a second three of a kind, and flush kickers', () => {
  const rank = (s: string) => bestPokerHand(cards(s))
  assert.equal(rank('AS 2H 3D 4C 5C 7H 8S').hand, 'Straight')
  assert.ok(rank('2S 3H 4D 5C 6C 7H 8S').score > rank('AS 2H 3D 4C 5C 7H 8S').score)
  assert.ok(rank('QH QC AS 9D 6H 2S 4D').score > rank('QH QD JS 9D 6H 2S 4D').score)
  assert.equal(rank('AS AH AD 2S 2H 2C 3S').hand, 'Full house')
  assert.ok(rank('AH JH 9H 7H 4H 3C 2C').score > rank('AH JH 9H 7H 3H KC QC').score)
})

test('an offline six-seat game driven by bots and a calling player reaches a settled hand', () => {
  let game = newPokerGame(Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: String(i), bot: i !== 0 })))
  let moves = 0
  while (game.street !== 'finished' && moves++ < 100) {
    game = advancePokerBots(game)
    if (game.actorId === '0') game = actPoker(game, '0', { type: pokerView(game, '0').legal!.toCall ? 'call' : 'check' })
  }
  assert.equal(game.street, 'finished')
  assert.equal(game.seats.reduce((sum, s) => sum + s.stack, 0), 6000)
})
