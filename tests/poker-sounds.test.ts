import assert from 'node:assert/strict'
import test from 'node:test'
import { actPoker, newPokerGame, pokerView, standPokerHand } from '../shared/poker.ts'
import { isOlderPokerSoundFrame, pokerSoundEvents } from '../src/poker/poker-sound-events.ts'

const seats = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]

test('Android 12 WebView 91 can play a fold and payout without Array.at', () => {
  const before = newPokerGame(seats)
  const old = pokerView(before, 'a')
  const won = pokerView(actPoker(before, 'a', { type: 'fold' }), 'a')
  const descriptor = Object.getOwnPropertyDescriptor(Array.prototype, 'at')!
  let cues
  try {
    Object.defineProperty(Array.prototype, 'at', { ...descriptor, value: undefined })
    cues = pokerSoundEvents(old, won, 'a')
  } finally {
    Object.defineProperty(Array.prototype, 'at', descriptor)
  }
  assert.deepEqual(cues, ['fold', 'chips'])
})

test('a resumed old hand starts recording only accepted actions and the same poll remains silent', () => {
  const start = newPokerGame(seats)
  delete start.actions
  const original = pokerView(start, 'a')
  assert.deepEqual(original.actions, [])
  assert.deepEqual(pokerSoundEvents(null, original, 'a'), ['turn'])
  assert.throws(() => actPoker(start, 'a', { type: 'check' }))
  assert.equal(start.actions, undefined)
  const called = actPoker(start, 'a', { type: 'call' })
  assert.deepEqual(called.actions, [{ playerId: 'a', type: 'call', chips: 5 }])
  const calledView = pokerView(called, 'a')
  assert.deepEqual(pokerSoundEvents(original, calledView, 'a'), ['chips'])
  assert.deepEqual(pokerSoundEvents(calledView, pokerView(called, 'a'), 'a'), [])
  const checked = actPoker(called, 'b', { type: 'check' })
  assert.deepEqual(pokerSoundEvents(calledView, pokerView(checked, 'a'), 'a'), ['knock'])
  assert.equal(isOlderPokerSoundFrame(pokerView(checked, 'a'), calledView), true)
  const backToMe = actPoker(checked, 'b', { type: 'check' })
  assert.deepEqual(pokerSoundEvents(original, pokerView(backToMe, 'a'), 'a'), ['chips', 'knock', 'turn'])
  assert.deepEqual(pokerSoundEvents(original, pokerView(backToMe, null), null), ['knock'])
})

test('fold and payout are heard once, and joining a settled hand is quiet', () => {
  const game = newPokerGame(seats)
  const folded = actPoker(game, 'a', { type: 'fold' })
  const end = pokerView(folded, 'a')
  assert.deepEqual(pokerSoundEvents(pokerView(game, 'a'), end, 'a'), ['fold', 'chips'])
  assert.deepEqual(pokerSoundEvents(null, end, 'a'), [])
  assert.deepEqual(pokerSoundEvents(end, pokerView(folded, 'a'), 'a'), [])
  assert.deepEqual(pokerSoundEvents(end, { ...end, handNumber: 2, street: 'preflop', actorId: 'a' }, 'a'), ['deal', 'turn'])
})

test('public action history carries only seat, choice and chips newly committed', () => {
  const game = newPokerGame([...seats, { id: 'c', name: 'C' }])
  const raised = actPoker(game, 'a', { type: 'raise', to: 40 })
  const reraised = actPoker(raised, 'b', { type: 'raise', to: 1000 })
  const stood = standPokerHand(reraised, 'a')
  assert.deepEqual(pokerView(stood, null).actions, [
    { playerId: 'a', type: 'raise', chips: 40 }, { playerId: 'b', type: 'raise', chips: 995 },
    { playerId: 'a', type: 'fold', chips: 0 },
  ])
  assert.deepEqual(pokerSoundEvents(pokerView(reraised, 'c'), pokerView(stood, 'c'), 'c'), ['fold'])
})
