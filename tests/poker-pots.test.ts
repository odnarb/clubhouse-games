import assert from 'node:assert/strict'
import test from 'node:test'
import { actPoker, newPokerGame, nextPokerHand, pokerView, type PokerGame } from '../shared/poker'
import { chipTransfers, pokerPotShares, tablePots } from '../shared/poker-pots'

function table(stacks: number[]) {
  return newPokerGame(stacks.map((stack, i) => ({ id: String(i), name: 'Seat ' + i, stack })))
}
const view = (game: PokerGame) => pokerView(game, null)

test('live pots start at matched all-in caps, keeping an unanswered raise at its seat', () => {
  let game = table([500, 15, 500, 500])
  game = actPoker(game, '3', { type: 'call' })
  game = actPoker(game, '0', { type: 'call' })
  game = actPoker(game, '1', { type: 'raise', to: 15 })
  assert.deepEqual(tablePots(view(game)).map(p => p.amount), [40])
  game = actPoker(game, '2', { type: 'call' })
  game = actPoker(game, '3', { type: 'fold' })
  game = actPoker(game, '0', { type: 'call' })
  const open = actPoker(game, '2', { type: 'raise', to: 100 })
  assert.deepEqual(tablePots(view(open)).map(p => p.amount), [55])
  assert.equal(view(open).pot, 155)
  assert.deepEqual(chipTransfers(view(game), view(open)).map(t => [t.phase, t.amount]), [['wager', 100]])
  const called = actPoker(open, '0', { type: 'call' })
  assert.deepEqual(tablePots(view(called)).map(p => p.amount), [55, 200])
  const settledStreet = chipTransfers(view(open), view(called))
  assert.deepEqual(settledStreet.filter(t => t.phase === 'sweep').map(t => [t.to, t.amount]), [[{ pot: 1 }, 100], [{ pot: 1 }, 100]])
  assert.deepEqual(chipTransfers(view(called), view(called)), [])
})

test('return an overbet, sweep matched wagers only, pay each stack once and post next blinds', () => {
  const game = table([100, 50])
  const raised = actPoker(game, '0', { type: 'raise', to: 100 })
  const won = actPoker(raised, '1', { type: 'call' })
  const moves = chipTransfers(view(raised), view(won))
  assert.ok(moves.some(t => t.phase === 'wager' && 'place' in t.to && t.to.place === 'stack' && t.amount === 50))
  assert.equal(moves.filter(t => t.phase === 'sweep').reduce((sum, t) => sum + t.amount, 0), 100)
  assert.deepEqual(moves.filter(t => t.phase === 'award').map(t => [t.to, t.amount]), won.pots.flatMap(p =>
    pokerPotShares(p).map(s => [{ seat: s.id, place: 'stack' }, s.amount])))
  assert.deepEqual(chipTransfers(null, view(won)), [])
  assert.deepEqual(chipTransfers(view(won), view(won)), [])
  const next = nextPokerHand(won, won.seats.map(s => ({ id: s.id, name: s.name, stack: 100 })))
  assert.deepEqual(chipTransfers(view(won), view(next)).map(t => t.amount).sort((a,b) => a-b), [5, 10])
})

test('split-pot payouts use the authority’s order for the odd chip', () => {
  assert.deepEqual(pokerPotShares({ amount: 55, winnerIds: ['1', '0'] }), [{ id: '1', amount: 28 }, { id: '0', amount: 27 }])
})
