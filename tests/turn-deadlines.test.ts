import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextTurnDeadlines } from '../shared/turn-deadlines'
import { DEAL_DURATION_MS } from '../shared/deal-timing'
import { createGame, gameReducer, other } from '../src/game/engine'
import { nextAutoStep } from '../src/game/autoplay'

test('turn deadlines survive the other discard, end during cut, and follow each new play', () => {
  const game = createGame({ names: { you: 'Ada', opp: 'Jo' }, target: 121 })
  const initial = nextTurnDeadlines(null, game, undefined, 15, 100)
  assert.deepEqual(initial, { you: 15100 + DEAL_DURATION_MS, opp: 15100 + DEAL_DURATION_MS })
  assert.deepEqual(nextTurnDeadlines(game, game, undefined, 15, 100), { you: 15100, opp: 15100 })
  const nextHand = { ...game, hand: game.hand + 1 }
  assert.deepEqual(nextTurnDeadlines(game, nextHand, initial, 15, 60000),
    { you: 75000 + DEAL_DURATION_MS, opp: 75000 + DEAL_DURATION_MS })
  const second = gameReducer(game, { type: 'discard', player: 'opp', cardIds: game.hands.opp.slice(0, 2).map(c => c.id) })
  const awaiting = nextTurnDeadlines(game, second, initial, 15, 22000)
  assert.deepEqual(awaiting, { you: 15100 + DEAL_DURATION_MS })
  const cut = gameReducer(second, { type: 'discard', player: 'you', cardIds: second.hands.you.slice(0, 2).map(c => c.id) })
  assert.deepEqual(nextTurnDeadlines(second, cut, awaiting, 15, 24000), {})
  const pegging = gameReducer(cut, { type: 'cut', index: 0 })
  const actor = pegging.peg.turn
  const firstPlay = nextTurnDeadlines(cut, pegging, {}, 15, 25000)
  assert.deepEqual(firstPlay, { [actor]: 40000 })
  const played = gameReducer(pegging, { type: 'play', player: actor, cardId: pegging.peg.remaining[actor][0].id })
  assert.deepEqual(nextTurnDeadlines(pegging, played, firstPlay, 15, 30000), { [other(actor)]: 45000 })
  assert.deepEqual(nextTurnDeadlines(pegging, played, firstPlay, 0, 30000), {})
})

test('count declarations, reviews, and individual show acknowledgements have independent deadlines', () => {
  let game = createGame({ names: { you: 'Ada', opp: 'Jo' }, target: 121, rules: { manualPegging: true, muggins: true } })
  for (let i = 0; i < 300 && !(game.phase === 'show' && game.pendingCount?.stage === 'declare'); i++) {
    const step = nextAutoStep(game, { you: 'bot', opp: 'bot' }, true)!
    game = gameReducer(game, step.action)
  }
  const pending = game.pendingCount!
  assert.equal(game.phase, 'show')
  const declared = gameReducer(game, { type: 'declare-count', player: pending.owner, points: pending.total })
  assert.deepEqual(nextTurnDeadlines(game, declared, {}, 30, 200), { [other(pending.owner)]: 30200 })
  const counted = gameReducer(declared, { type: 'claim-muggins', player: other(pending.owner), points: 0 })
  const both = nextTurnDeadlines(declared, counted, {}, 30, 600)
  assert.deepEqual(both, { you: 30600, opp: 30600 })
  assert.deepEqual(nextTurnDeadlines(counted, counted, both, 30, 800, [], ['opp']), { you: 30600 })
})
