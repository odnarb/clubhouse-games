import test from 'node:test'
import assert from 'node:assert/strict'
import { actPoker, newPokerGame, pokerView, standPokerHand } from '../shared/poker'
import { nextPracticeHand, PRACTICE_PLAYER_ID, sitPractice, standPractice, stepPracticeBot, viewPractice, type PracticePoker } from '../shared/poker-practice'

const you = PRACTICE_PLAYER_ID
function practice(stack = 1000): PracticePoker {
  return newPokerGame([{ id: you, name: 'You', stack }, { id: 'other', name: 'Miles', bot: true }])
}

function finishPractice(game: PracticePoker) {
  for (let i = 0; i < 100 && game.street !== 'finished'; i++) game = stepPracticeBot(game)
  assert.equal(game.street, 'finished')
  return game
}

test('standing outside the turn preserves the pending action and hides the departing hand', () => {
  const original = newPokerGame(['a','b','c','d'].map(id => ({ id, name: id })))
  const observer = standPokerHand(original, 'a')
  assert.equal(observer.actorId, original.actorId)
  assert.equal(observer.seats[0].folded, true)
  assert.equal(original.seats[0].folded, false)
  const publicView = pokerView(observer, null)
  assert.equal(publicView.legal, null)
  assert.ok(publicView.seats.every(s => !s.hole.length))
  const actorStands = standPokerHand(original, original.actorId!)
  assert.equal(actorStands.actorId, 'a')
  assert.ok(!actorStands.seats.find(s => s.id === 'a')!.folded)
})

test('offline watching survives reload and house chips never change the player balance', () => {
  const watching = standPractice(practice(304))
  assert.equal(watching.street, 'finished')
  assert.equal(watching.watching?.stack, 299)
  assert.ok(viewPractice(watching).seats.every(s => !s.hole.length))
  let game = nextPracticeHand(watching)
  assert.equal(game.handNumber, 2)
  assert.ok(game.seats.every(s => s.bot))
  game = finishPractice(JSON.parse(JSON.stringify(game)))
  assert.equal(game.watching?.stack, 299)
  game = nextPracticeHand(game)
  const queued = sitPractice(game)
  assert.equal(queued.watching?.seatRequested, true)
  assert.deepEqual(viewPractice(queued).seats.map(s => s.hole.length), [0, 0])
  game = nextPracticeHand(finishPractice(queued))
  assert.equal(game.watching, undefined)
  const seat = game.seats.find(s => s.id === you)!
  assert.equal(seat.stack + seat.bet, 299)
  assert.equal(viewPractice(game).seats.find(s => s.id === you)!.hole.length, 2)
})

test('a player who stands all-in remains eligible and banks the actual award', () => {
  const game = newPokerGame([{id:you,name:'You',stack:20},{id:'b',name:'B'},{id:'c',name:'C'}])
  const raised = actPoker(game, you, {type:'raise',to:20})
  const watching = standPractice(raised)
  assert.equal(watching.seats[0].folded, false)
  assert.equal(watching.watching?.stack, null)
  assert.ok(viewPractice(watching).seats.every(s => !s.hole.length))
  let settled = actPoker(watching, 'b', {type:'fold'})
  settled = actPoker(settled, 'c', {type:'fold'})
  const next = nextPracticeHand(sitPractice(settled))
  const seat = next.seats.find(s => s.id === you)!
  assert.equal(seat.stack + seat.bet, 35)
})
