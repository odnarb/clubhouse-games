import assert from 'node:assert/strict'
import test from 'node:test'
import { availableFinish, careerLevel, creditArchivedHands, creditHand, handXp, levelFloor, matchCareerReceipt, newlyCountedHands, recordedGameXp, recordMatchHand } from '../shared/career'
import { newDeck } from '../src/game/cards'
import { createGame, gameReducer } from '../src/game/engine'
import { reviewedShowSteps, settleShowForReview } from '../src/game/score-review'
import { emptyHandPoints } from '../src/game/scorecard'
import { DEFAULT_TOURNAMENT_RULES } from '../shared/table-rules'

test('career levels advance from completed games and unlock finishes at exact thresholds', () => {
  for (let level = 1; level < 80; level++) {
    const threshold = levelFloor(level)
    assert.equal(careerLevel(threshold), level)
    if (level > 1) assert.equal(careerLevel(threshold - 1), level - 1)
  }
  assert.deepEqual([1, 2, 3, 4, 5].map(levelFloor), [0, 50, 125, 225, 350])
  assert.equal(availableFinish('honey', 49), 'room')
  assert.equal(availableFinish('honey', 50), 'honey')
  assert.equal(availableFinish('maple', 350), 'maple')
  assert.equal(availableFinish('constructor', 9999), 'room')
  assert.equal(availableFinish('maple', Infinity), 'room')
})

test('older retained games credit only provable finishes', () => {
  const record = { you: 61, them: 30 }
  assert.equal(recordedGameXp({ ...record, reason: 'completed' }), 25)
  assert.equal(recordedGameXp(record), 0)
  assert.equal(recordedGameXp({ ...record, them: 121 }), 25)
  assert.equal(recordedGameXp({ ...record, reason: 'disconnect' }), 0)
  assert.equal(recordedGameXp({ ...record, reason: 'forfeit' }), 0)
})

test('hand bonuses use one tier; historical best uses actual shown cards even if the peg stopped at the finish', () => {
  assert.deepEqual([0, 11, 12, 15, 16, 29].map(handXp), [0, 0, 5, 5, 10, 10])
  const card = (id: string) => newDeck().find(c => c.id === id)!
  const hand = { cards: ['5S', '5H', '5C', '11D'].map(card), starter: card('5D'), points: 29 }
  const row = { number: 1, dealer: 'you' as const, you: { ...emptyHandPoints(), hand: 1 }, opp: emptyHandPoints(), cards: {
    starter: hand.starter, plays: [], shown: [
      { owner: 'opp' as const, isCrib: false, cards: hand.cards },
      { owner: 'you' as const, isCrib: true, cards: hand.cards },
      { owner: 'you' as const, isCrib: false, cards: hand.cards },
    ],
  } }
  const saved = { reason: 'completed', you: 61, them: 58, scorecard: [row] }
  const base = { bestHand: null, careerXp: 25 }
  assert.deepEqual(creditArchivedHands(base, { ...saved, reason: 'forfeit' }), base)
  const result = creditArchivedHands(base, saved)
  assert.deepEqual(result, { bestHand: hand, careerXp: 35 })
  assert.equal(creditHand(result, { ...hand }).bestHand, result.bestHand)
})

test('manual hands wait for the muggins review and credit their full card value only to their owner', () => {
  const card = (id: string) => newDeck().find(c => c.id === id)!
  const game = createGame({ rules: DEFAULT_TOURNAMENT_RULES })
  game.phase = 'pegging'
  game.peg.done = true
  game.dealer = 'opp'
  game.hands.you = ['5S', '5H', '5C', '11D'].map(card)
  game.hands.opp = ['3H', '4C', '8C', '9H'].map(card)
  game.crib = ['2H', '10C', '2S', '13C'].map(card)
  game.starter = card('5D')
  const shown = gameReducer(game, { type: 'start-show' })
  const declared = gameReducer(shown, { type: 'declare-count', player: 'you', points: 26 })
  assert.deepEqual(newlyCountedHands(game, shown), [])
  assert.deepEqual(newlyCountedHands(shown, declared), [])
  assert.deepEqual(reviewedShowSteps(settleShowForReview(declared)), [])
  const reviewed = settleShowForReview(gameReducer(declared, { type: 'claim-muggins', player: 'opp', points: 3 }))
  assert.equal(reviewed.pendingCount?.owner, 'opp')
  assert.equal(reviewedShowSteps(reviewed).length, 1)
  assert.equal(reviewedShowSteps(reviewed)[0].receipt?.claimCredit, 3)
  assert.deepEqual(newlyCountedHands(declared, reviewed), [{ owner: 'you', hand: {
    points: 29, cards: game.hands.you, starter: game.starter,
  } }])
  assert.deepEqual(newlyCountedHands(reviewed, reviewed), [])
})

test('automatic review credits both hands once, preserves ledger order and stops immediately at a win', () => {
  const card = (id: string) => newDeck().find(c => c.id === id)!
  const game = createGame({ target: 61 })
  game.dealer = 'opp'
  game.phase = 'pegging'
  game.peg.done = true
  game.hands.you = ['5S', '5H', '5C', '11D'].map(card)
  game.hands.opp = ['4H', '4C', '8C', '9H'].map(card)
  game.crib = ['2H', '10C', '2S', '13C'].map(card)
  game.starter = card('5D')
  const first = gameReducer(game, { type: 'start-show' })
  const review = settleShowForReview(first)
  assert.equal(review.hand, 1)
  assert.deepEqual(review.scorecard?.[0].cards?.shown.map(row => row.isCrib), [false, false, true])
  assert.deepEqual(newlyCountedHands(game, review).map(item => item.owner), ['you', 'opp'])
  assert.deepEqual(newlyCountedHands(first, review).map(item => item.owner), ['opp'])
  assert.deepEqual(newlyCountedHands(review, review), [])
  assert.equal(settleShowForReview(review), review)

  game.pegs.you.a = 60
  const won = settleShowForReview(gameReducer(game, { type: 'start-show' }))
  assert.equal(won.winner, 'you')
  assert.deepEqual(reviewedShowSteps(won).map(step => step.owner), ['you'])
  assert.deepEqual(newlyCountedHands(game, won).map(item => item.owner), ['you'])
})

test('match receipts keep the first equal best, sum each tier, isolate seats and distinguish old games', () => {
  const game = createGame()
  const [a,b,c,d,starter,e] = newDeck()
  const hand = { cards: [a,b,c,d], starter, points: 16 }
  recordMatchHand(game, 'you', hand)
  recordMatchHand(game, 'you', { ...hand, cards: [a,b,c,e] })
  recordMatchHand(game, 'you', { ...hand, points: 12 })
  assert.equal(matchCareerReceipt(game, 'you', 'completed'), null)
  game.phase = 'game-over'
  game.winner = 'opp'
  const receipt = { bestHand: hand, goodHands: 1, greatHands: 2, handXp: 25, completionXp: 25, totalXp: 50 }
  assert.deepEqual(matchCareerReceipt(game, 'you', 'completed'), receipt)
  assert.deepEqual(matchCareerReceipt(game, 'opp', 'completed'), {
    bestHand: null, goodHands: 0, greatHands: 0, handXp: 0, completionXp: 25, totalXp: 25,
  })
  for (const reason of ['forfeit', 'disconnect'] as const)
    assert.deepEqual(matchCareerReceipt(game, 'you', reason), { ...receipt, totalXp: 25, completionXp: 0 })
  assert.equal(matchCareerReceipt(game, null, 'completed'), null)
  delete game.matchHands
  recordMatchHand(game, 'you', hand)
  assert.equal(matchCareerReceipt(game, 'you', 'completed'), null)
})
