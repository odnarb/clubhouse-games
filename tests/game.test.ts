import assert from 'node:assert/strict'
import test from 'node:test'
import { chooseDiscard, choosePlay } from '../src/game/ai'
import { nextAutoStep, simulateGame, type Seats } from '../src/game/autoplay'
import { BOT_DIFFICULTIES } from '../src/game/bot-difficulty'
import { cardValue, newDeck, shuffle, type Card, type Suit } from '../src/game/cards'
import { createGame, gameReducer, resolveForcedGo, scoreOf, type GameState, type Played, type Player } from '../src/game/engine'
import { personalScorecard } from '../src/game/scorecard'
import { scoreHand, scoreHandTotal, scorePegging, sumPoints, type ScoreKind } from '../src/game/scoring'

const card = (rank: number, suit: Suit): Card => ({ id: `${rank}${suit}`, rank, suit })
const cards = (...ids: string[]) => ids.map((id) => card(Number(id.slice(0, -1)), id.slice(-1) as Suit))
const pointsOf = (items: ReturnType<typeof scorePegging>, kind: ScoreKind) =>
  sumPoints(items.filter((item) => item.kind === kind))

test('bot totals match the scoring breakdown across starter choices, flushes, nobs and duplicate ranks', () => {
  const packs = [
    cards('11S', '3S', '4S', '5S', '6S'),
    cards('11S', '3S', '4S', '5S', '6D'),
    cards('11S', '3D', '4C', '5H', '6S'),
    cards('5H', '5D', '5C', '11S', '5S'),
    cards('3C', '3D', '4C', '4D', '5H'),
  ]
  const deck = newDeck()
  seeded(4319, () => {
    for (let sample = 0; sample < 750; sample++) packs.push(shuffle(deck).slice(0, 5))
  })
  for (const pack of packs) for (const starter of pack) {
    const hand = pack.filter(card => card !== starter)
    for (const crib of [false, true]) {
      assert.equal(scoreHandTotal(hand[0], hand[1], hand[2], hand[3], starter, crib), scoreHand(hand, starter, crib).total)
    }
  }
})

/** Keep all deck, cut, and bot tie-break choices repeatable. */
function seeded<T>(seed: number, run: () => T): T {
  const previous = Math.random
  let value = seed >>> 0
  Math.random = () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0
    return value / 0x100000000
  }
  try { return run() } finally { Math.random = previous }
}

function fresh(target = 121): GameState {
  return seeded(17, () => gameReducer(createGame(), {
    type: 'new-game', deck: newDeck(), cut: { you: card(13, 'S'), opp: card(1, 'H') },
    names: { you: 'You', opp: 'Bot' }, target,
  }))
}

function cutReady(): GameState {
  let state = fresh()
  for (const player of ['you', 'opp'] as Player[]) {
    state = gameReducer(state, { type: 'discard', player, cardIds: state.hands[player].slice(0, 2).map((c) => c.id) })
  }
  return state
}

function pegging(you: Card[], opp: Card[], sequence: Played[], turn: Player): GameState {
  const state = fresh()
  state.phase = 'pegging'
  state.starter = card(1, 'C')
  state.peg = {
    count: sequence.reduce((total, play) => total + cardValue(play.card), 0),
    sequence, previous: [], remaining: { you, opp }, turn,
    goBy: null, lastBy: sequence.at(-1)?.by ?? null, done: false,
  }
  return state
}

const laid = (ids: string[], last: Player = 'opp'): Played[] =>
  cards(...ids).map((c, index, all) => ({ card: c, by: (all.length - 1 - index) % 2 ? (last === 'you' ? 'opp' : 'you') : last }))

test('all bot settings make legal discards, respect the pegging limit, and finish a short game', () => {
  for (const level of BOT_DIFFICULTIES) seeded(83, () => {
    const six = cards('5D', '6S', '7H', '10D', '3C', '4H')
    const toss = chooseDiscard(six, false, level)
    assert.equal(new Set(toss).size, 2)
    assert.ok(toss.every(c => six.includes(c)))
    assert.equal(choosePlay(cards('4D', '7D'), cards('10C', '10H', '8C'), 28, level), null)
    assert.equal(choosePlay(cards('4D', '3D'), cards('10C', '10H', '8C'), 28, level)?.id, '3D')
    assert.equal(simulateGame({ you: 'East', opp: 'West' }, 61, undefined, level).state.phase, 'game-over')
  })
})

test('changing difficulty changes the next bot decision at the same table', () => {
  const state = pegging(cards('1H', '3H'), cards('7H', '4S', '5H', '1S'), laid(['1D', '6S']), 'opp')
  state.hands.opp = state.peg.remaining.opp
  const plays = BOT_DIFFICULTIES.map(level => seeded(123, () => {
    const step = nextAutoStep(state, { you: 'human', opp: 'bot' }, false, level)
    assert.equal(step?.action.type, 'play')
    return step?.action.type === 'play' ? step.action.cardId : null
  }))
  assert.ok(new Set(plays).size >= 3)
  const rearranged = { ...state, peg: { ...state.peg, remaining: { ...state.peg.remaining, you: cards('13H', '12C') } } }
  const pro = (s: GameState) => seeded(123, () => nextAutoStep(s, { you: 'human', opp: 'bot' }, false, 'pro')?.action)
  assert.deepEqual(pro(state), pro(rearranged))
})

test('deck has 52 distinct cards, correct pip values, and immutable shuffling', () => {
  const deck = newDeck()
  assert.equal(deck.length, 52)
  assert.equal(new Set(deck.map((c) => c.id)).size, 52)
  assert.deepEqual([cardValue(card(1, 'S')), cardValue(card(11, 'D')), cardValue(card(13, 'H'))], [1, 10, 10])
  const before = structuredClone(deck)
  const shuffled = seeded(4, () => shuffle(deck))
  assert.deepEqual(deck, before)
  assert.deepEqual(shuffled.map((c) => c.id).sort(), deck.map((c) => c.id).sort())
  assert.notDeepEqual(shuffled, deck)
})

test('maximum 29 hand scores eight fifteens, six pairs, and nobs', () => {
  const score = scoreHand(cards('5H', '5D', '5C', '11S'), card(5, 'S'))
  assert.equal(score.total, 29)
  assert.equal(pointsOf(score.items, 'fifteen'), 16)
  assert.equal(pointsOf(score.items, 'pair'), 12)
  assert.equal(pointsOf(score.items, 'nobs'), 1)
})

test('duplicated ranks multiply only the longest hand runs', () => {
  const double = scoreHand(cards('3S', '3H', '4C', '5D'), card(6, 'S'))
  assert.equal(pointsOf(double.items, 'run'), 8)
  assert.equal(double.total, 14)
  const triple = scoreHand(cards('3S', '3H', '3C', '4D'), card(5, 'S'))
  assert.equal(pointsOf(triple.items, 'run'), 9)
  assert.equal(triple.total, 21)
  const doubleDouble = scoreHand(cards('3S', '3H', '4S', '4H'), card(5, 'D'))
  assert.equal(pointsOf(doubleDouble.items, 'run'), 12)
  assert.equal(doubleDouble.total, 20)
})

test('hand flushes and crib flushes follow their different starter rule', () => {
  const hand = cards('1S', '3S', '7S', '9S')
  assert.equal(pointsOf(scoreHand(hand, card(13, 'C')).items, 'flush'), 4)
  assert.equal(pointsOf(scoreHand(hand, card(13, 'C'), true).items, 'flush'), 0)
  assert.equal(pointsOf(scoreHand(hand, card(13, 'S')).items, 'flush'), 5)
  assert.equal(pointsOf(scoreHand(hand, card(13, 'S'), true).items, 'flush'), 5)
  assert.equal(pointsOf(scoreHand(cards('3S', '4S', '5S', '9H'), card(6, 'S')).items, 'flush'), 0)
})

test('nobs belongs to a jack in the hand, and aces are low in runs', () => {
  assert.equal(pointsOf(scoreHand(cards('11H', '2D', '8S', '13C'), card(5, 'H')).items, 'nobs'), 1)
  assert.equal(pointsOf(scoreHand(cards('1S', '2D', '4H', '8C'), card(11, 'S')).items, 'nobs'), 0)
  assert.equal(pointsOf(scoreHand(cards('1S', '2D', '3H', '8C'), card(12, 'S')).items, 'run'), 3)
  assert.equal(pointsOf(scoreHand(cards('12S', '13D', '1H', '8C'), card(6, 'S')).items, 'run'), 0)
})

test('pegging combines fifteens/pairs and scores only a distinct consecutive suffix', () => {
  assert.equal(sumPoints(scorePegging(cards('5S', '5H', '5D'), 15)), 8)
  assert.equal(pointsOf(scorePegging(cards('7S', '7H', '7D', '7C'), 28), 'double-pair-royal'), 12)
  assert.equal(pointsOf(scorePegging(cards('4S', '2H', '3D'), 9), 'run'), 3)
  assert.equal(pointsOf(scorePegging(cards('9S', '3H', '5D', '4C', '6S'), 27), 'run'), 4)
  assert.equal(pointsOf(scorePegging(cards('2S', '3H', '3D', '4C'), 12), 'run'), 0)
  assert.equal(pointsOf(scorePegging(cards('3S', '3H', '4C', '2D'), 12), 'run'), 3)
  assert.equal(pointsOf(scorePegging(cards('1S', '2H', '3D', '4C', '5S', '6H', '7D'), 28), 'run'), 7)
})

test('deal alternates cards with pone first, and discard must be exactly two owned cards', () => {
  const state = fresh()
  assert.equal(state.dealer, 'opp')
  assert.deepEqual(state.hands.you.map((c) => c.rank), [1, 3, 5, 7, 9, 11])
  assert.deepEqual(state.hands.opp.map((c) => c.rank), [2, 4, 6, 8, 10, 12])
  assert.equal(state.deck.length, 40)
  for (const cardIds of [[], ['1S'], ['1S', '1S'], ['1S', '3S', '1S'], ['1S', '13H']]) {
    assert.equal(gameReducer(state, { type: 'discard', player: 'you', cardIds }), state)
  }
  const before = structuredClone(state)
  const next = gameReducer(state, { type: 'discard', player: 'you', cardIds: ['1S', '3S'] })
  assert.deepEqual(state, before)
  assert.equal(next.hands.you.length, 4)
  assert.equal(next.crib.length, 2)
  assert.equal(gameReducer(next, { type: 'discard', player: 'you', cardIds: ['5S', '7S'] }), next)
})

test('cut rejects invalid indices, removes the starter, and gives heels to the dealer', () => {
  const state = cutReady()
  for (const index of [-1, 0.5, NaN, Infinity, state.deck.length]) {
    assert.equal(gameReducer(state, { type: 'cut', index }), state)
  }
  const jackIndex = state.deck.findIndex((c) => c.rank === 11)
  const next = gameReducer(state, { type: 'cut', index: jackIndex })
  assert.equal(next.starter?.rank, 11)
  assert.equal(next.deck.length, 39)
  assert.equal(next.deck.some((c) => c.id === next.starter?.id), false)
  assert.equal(next.peg.turn, 'you')
  assert.equal(scoreOf(next, 'opp'), 2)
  assert.equal(scoreOf(next, 'you'), 0)
})

test('reducer remains pure on older Android WebViews without structuredClone', () => {
  const previous = globalThis.structuredClone
  const state = fresh()
  const before = JSON.parse(JSON.stringify(state))
  try {
    globalThis.structuredClone = undefined as unknown as typeof structuredClone
    const next = gameReducer(state, { type: 'discard', player: 'you', cardIds: ['1S', '3S'] })
    assert.equal(next.hands.you.length, 4)
    assert.deepEqual(state, before)
  } finally {
    globalThis.structuredClone = previous
  }
})

test('illegal plays, out-of-turn moves, and unnecessary Go never mutate the game', () => {
  const state = pegging(cards('4S', '6D'), cards('5H'), laid(['9S', '10H', '10C']), 'you')
  assert.equal(gameReducer(state, { type: 'play', player: 'you', cardId: '4S' }), state)
  assert.equal(gameReducer(state, { type: 'play', player: 'opp', cardId: '5H' }), state)
  assert.equal(gameReducer(state, { type: 'play', player: 'you', cardId: '1C' }), state)
  const available = pegging(cards('2S'), cards('10H'), laid(['8S', '7H', '10C']), 'you')
  assert.equal(gameReducer(available, { type: 'go', player: 'you' }), available)
})

test('when neither player can fit a card, Go awards one to the last player and resets', () => {
  const state = pegging(cards('4S', '6D'), cards('5H'), laid(['9S', '10H', '10C']), 'you')
  const next = gameReducer(state, { type: 'go', player: 'you' })
  assert.equal(scoreOf(next, 'opp'), 1)
  assert.equal(next.peg.count, 0)
  assert.equal(next.peg.turn, 'you')
  assert.equal(next.peg.goBy, null)
  assert.equal(next.peg.previous.length, 3)
})

test('one player can continue after Go, then the other leads and receives last card once', () => {
  let state = pegging(cards('3S', '2D'), cards('10D'), laid(['8S', '7H', '10C'], 'you'), 'opp')
  state = gameReducer(state, { type: 'go', player: 'opp' })
  assert.equal(state.peg.turn, 'you')
  state = gameReducer(state, { type: 'play', player: 'you', cardId: '3S' })
  assert.equal(state.peg.turn, 'you')
  assert.equal(state.peg.count, 28)
  state = gameReducer(state, { type: 'play', player: 'you', cardId: '2D' })
  assert.equal(scoreOf(state, 'you'), 1)
  assert.equal(state.peg.count, 0)
  assert.equal(state.peg.turn, 'opp')
  state = gameReducer(state, { type: 'play', player: 'opp', cardId: '10D' })
  assert.equal(state.peg.done, true)
  assert.equal(scoreOf(state, 'opp'), 1)
  assert.equal(state.events.filter((event) => event.kind === 'go').length, 1)
  assert.equal(state.events.filter((event) => event.kind === 'last').length, 1)
})

test('31 scores two without a separate go/last point, including the final card', () => {
  let state = pegging(cards('1D', '6S'), cards('5H'), laid(['10S', '10H', '10C']), 'you')
  state = gameReducer(state, { type: 'play', player: 'you', cardId: '1D' })
  assert.equal(scoreOf(state, 'you'), 2)
  assert.equal(state.peg.count, 0)
  assert.equal(state.peg.turn, 'opp')
  assert.equal(state.events.some((event) => event.kind === 'go' || event.kind === 'last'), false)
  state = pegging(cards('1D'), [], laid(['10S', '10H', '10C']), 'you')
  state = gameReducer(state, { type: 'play', player: 'you', cardId: '1D' })
  assert.equal(state.peg.done, true)
  assert.equal(scoreOf(state, 'you'), 2)
  assert.equal(state.events.some((event) => event.kind === 'last'), false)
})

test('an empty opponent hand is automatically passed after 31', () => {
  let state = pegging(cards('1D', '6S'), [], laid(['10S', '10H', '10C']), 'you')
  state = gameReducer(state, { type: 'play', player: 'you', cardId: '1D' })
  assert.equal(state.peg.turn, 'you')
  assert.equal(state.peg.count, 0)
  state = gameReducer(state, { type: 'play', player: 'you', cardId: '6S' })
  assert.equal(scoreOf(state, 'you'), 3)
  assert.equal(state.peg.done, true)
})

test('pegs leapfrog and the game ends immediately on pegging or heels', () => {
  let state = pegging(cards('1D', '6S'), cards('5H'), laid(['10C', '4D']), 'you')
  state.pegs.you = { a: 120, b: 118 }
  state = gameReducer(state, { type: 'play', player: 'you', cardId: '1D' })
  assert.equal(state.phase, 'game-over')
  assert.equal(state.winner, 'you')
  assert.deepEqual(state.pegs.you, { a: 120, b: 121 })
  assert.equal(gameReducer(state, { type: 'start-show' }), state)
  state = cutReady()
  state.pegs.opp = { a: 117, b: 119 }
  state = gameReducer(state, { type: 'cut', index: state.deck.findIndex((c) => c.rank === 11) })
  assert.equal(state.phase, 'game-over')
  assert.equal(state.winner, 'opp')
})

function showReady(): GameState {
  const state = fresh()
  state.phase = 'pegging'
  state.peg.done = true
  state.starter = card(5, 'S')
  state.hands = { you: cards('5H', '5D', '5C', '11S'), opp: cards('1S', '2D', '3C', '4H') }
  state.crib = cards('7S', '8H', '9D', '10C')
  return state
}

test('show counts pone, dealer, then crib once; next hand changes dealer and keeps scores', () => {
  let state = gameReducer(showReady(), { type: 'start-show' })
  assert.equal(state.show?.steps[0].owner, 'you')
  assert.equal(scoreOf(state, 'you'), 29)
  assert.equal(gameReducer(state, { type: 'start-show' }), state)
  assert.equal(gameReducer(state, { type: 'next-hand', deck: newDeck() }), state)
  state = gameReducer(state, { type: 'show-next' })
  assert.equal(scoreOf(state, 'opp'), 7)
  state = gameReducer(state, { type: 'show-next' })
  assert.equal(state.show?.steps[2].isCrib, true)
  assert.equal(scoreOf(state, 'opp'), 15)
  assert.equal(gameReducer(state, { type: 'show-next' }), state)
  state = gameReducer(state, { type: 'next-hand', deck: newDeck() })
  assert.equal(state.dealer, 'you')
  assert.equal(state.hand, 2)
  assert.equal(state.phase, 'discard')
  assert.equal(scoreOf(state, 'you'), 29)
  assert.equal(scoreOf(state, 'opp'), 15)
})

test('pone winning during show stops before the dealer counts', () => {
  let state = showReady()
  state.pegs.you = { a: 100, b: 98 }
  state = gameReducer(state, { type: 'start-show' })
  assert.equal(state.phase, 'game-over')
  assert.equal(state.winner, 'you')
  assert.equal(scoreOf(state, 'opp'), 0)
  assert.equal(gameReducer(state, { type: 'show-next' }), state)
  for (const seat of ['you', 'opp'] as const) {
    const log = personalScorecard(state.scorecard!, seat)[0].cards!
    assert.deepEqual(log.shown, [{ owner: seat === 'you' ? 'you' : 'opp', isCrib: false, cards: state.hands.you }])
  }
})

test('personal archives project private discards, public starter and each accepted play in either seating order', () => {
  const start = fresh()
  let state = cutReady()
  const cut = state.deck.findIndex(card => card.rank !== 11)
  state = gameReducer(state, { type: 'cut', index: cut })
  const player = state.peg.turn
  const played = state.hands[player][0]
  state = gameReducer(state, { type: 'play', player, cardId: played.id })
  for (const seat of ['you', 'opp'] as const) {
    const [row] = personalScorecard(state.scorecard!, seat)
    assert.equal('pockets' in row, false)
    assert.deepEqual(row.cards, {
      dealt: start.hands[seat], discarded: start.hands[seat].slice(0, 2), starter: state.starter,
      plays: [{ by: seat === player ? 'you' : 'opp', card: played, count: cardValue(played) }], shown: [],
    })
  }
  const atThirty = pegging(cards('2S', '6S'), cards('2H', '5H'), laid(['10D', '10S', '10H']), 'you')
  const go = gameReducer(atThirty, { type: 'go', player: 'you' })
  assert.deepEqual(go.scorecard![0].cards!.plays, [{by: 'you', card: null, count: 30}])
  const atTwentyOne = pegging(cards('10S', '2S'), cards('3C', '9C'), laid(['10D', '10H', '1S']), 'you')
  const thirtyOne = gameReducer(atTwentyOne, {type: 'play', player: 'you', cardId: '10S'})
  assert.equal(thirtyOne.peg.count, 0)
  assert.deepEqual(thirtyOne.scorecard![0].cards!.plays, [{by: 'you', card: card(10, 'S'), count: 31}])
})

test('bot choices always use two distinct held discards and legal pegging cards', () => {
  seeded(81, () => {
    for (let i = 0; i < 12; i++) {
      const hand = shuffle(newDeck()).slice(0, 6)
      const discard = chooseDiscard(hand, i % 2 === 0)
      assert.equal(new Set(discard.map((c) => c.id)).size, 2)
      assert.ok(discard.every((c) => hand.some((h) => h.id === c.id)))
      for (let count = 0; count <= 31; count++) {
        const choice = choosePlay(hand, [], count)
        const legal = hand.filter((c) => count + cardValue(c) <= 31)
        assert.equal(choice === null, legal.length === 0)
        if (choice) assert.ok(legal.some((c) => c.id === choice.id))
      }
    }
  })
})

function assertGameInvariants(state: GameState) {
  assert.ok(state.peg.count >= 0 && state.peg.count <= 31)
  assert.equal(state.peg.count, state.peg.sequence.reduce((total, p) => total + cardValue(p.card), 0))
  const physical = [...state.hands.you, ...state.hands.opp, ...state.crib, ...state.deck, ...(state.starter ? [state.starter] : [])]
  assert.equal(physical.length, 52)
  assert.equal(new Set(physical.map((c) => c.id)).size, 52)
  for (const player of ['you', 'opp'] as Player[]) {
    assert.ok(scoreOf(state, player) >= 0 && scoreOf(state, player) <= state.target)
    assert.ok(state.peg.remaining[player].every((c) => state.hands[player].some((held) => held.id === c.id)))
  }
}

test('twenty seeded full bot games terminate with legal state and monotone scores', () => {
  const seats: Seats = { you: 'bot', opp: 'bot' }
  for (let seed = 1; seed <= 20; seed++) seeded(seed, () => {
    let state = createGame({ target: seed % 2 ? 61 : 121 })
    let steps = 0
    while (state.phase !== 'game-over' && steps++ < 3000) {
      assertGameInvariants(state)
      const step = nextAutoStep(state, seats, true)
      assert.ok(step, `bot game ${seed} stalled in ${state.phase}`)
      const next = gameReducer(state, step.action)
      assert.notEqual(next, state, `bot game ${seed} proposed a rejected ${step.action.type}`)
      assert.ok(scoreOf(next, 'you') >= scoreOf(state, 'you'))
      assert.ok(scoreOf(next, 'opp') >= scoreOf(state, 'opp'))
      state = next
    }
    assertGameInvariants(state)
    assert.equal(state.phase, 'game-over', `seed ${seed} exceeded step bound`)
    assert.ok(state.winner)
    assert.equal(scoreOf(state, state.winner), state.target)
    for (const seat of ['you','opp'] as const) {
      assert.deepEqual(state.scorecard!.map(hand => hand.number),
        Array.from({length: state.hand}, (_, i) => i + 1))
      const total = state.scorecard!.reduce((sum, row) =>
        sum + row[seat].pegging + row[seat].hand + row[seat].crib + row[seat].heels, 0)
      assert.equal(total, scoreOf(state, seat))
      for (const row of state.scorecard!) if (row.dealer !== seat) {
        assert.equal(row[seat].crib, 0)
        assert.equal(row[seat].heels, 0)
      }
    }
  })
})

test('human-versus-bot flow pauses for the human and completes with explicit show controls', () => {
  seeded(423, () => {
    let state = createGame({ target: 61 })
    let humanMoves = 0
    for (let step = 0; step < 3000 && state.phase !== 'game-over'; step++) {
      const automatic = nextAutoStep(state, { you: 'human', opp: 'bot' }, false)
      if (automatic) { state = gameReducer(state, automatic.action); continue }
      humanMoves++
      if (state.phase === 'discard') {
        state = gameReducer(state, { type: 'discard', player: 'you', cardIds: chooseDiscard(state.hands.you, state.dealer === 'you').map((c) => c.id) })
      } else if (state.phase === 'pegging') {
        assert.equal(state.peg.turn, 'you')
        const choice = choosePlay(state.peg.remaining.you, state.peg.sequence.map((p) => p.card), state.peg.count)
        state = gameReducer(state, choice ? { type: 'play', player: 'you', cardId: choice.id } : { type: 'go', player: 'you' })
      } else if (state.phase === 'show') {
        state = gameReducer(state, state.show!.index < 2 ? { type: 'show-next' } : { type: 'next-hand', deck: shuffle(newDeck()) })
      } else assert.fail(`unexpected pause in ${state.phase}`)
      assertGameInvariants(state)
    }
    assert.ok(humanMoves > 0)
    assert.equal(state.phase, 'game-over')
  })
})

test('instant tournament simulation also returns a completed game', () => {
  const result = seeded(993, () => simulateGame({ you: 'Bot One', opp: 'Bot Two' }, 61))
  assert.equal(result.state.phase, 'game-over')
  assert.ok(result.winner)
  assert.equal(result.scores[result.winner], 61)
})

const tournamentRules = { manualPegging: true, muggins: true }
const declare = (state: GameState, player: Player, points: number) =>
  gameReducer(state, { type: 'declare-count', player, points })
const review = (state: GameState, player: Player, points: number) =>
  gameReducer(state, { type: 'claim-muggins', player, points })

test('manual show counts pone, dealer and crib in order, without advancing past either seat', () => {
  let state = gameReducer({ ...showReady(), rules: tournamentRules }, { type: 'start-show' })
  assert.equal(scoreOf(state, 'you'), 0)
  assert.equal(state.pendingCount?.source, 'hand')
  assert.equal(declare(state, 'opp', 29), state)
  for (const invalid of [30, -1, NaN, 2.5]) assert.equal(declare(state, 'you', invalid), state)
  assert.equal(review(state, 'opp', 2), state)
  assert.equal(gameReducer(state, { type: 'show-next' }), state)
  state = declare(state, 'you', 26)
  assert.equal(state.lastCount, undefined)
  assert.equal(scoreOf(state, 'you'), 26)
  assert.equal(declare(state, 'you', 29), state)
  assert.equal(review(state, 'you', 3), state)
  assert.equal(gameReducer(state, { type: 'show-next' }), state)
  // Any seat can leave and reload the serialized pending stage before finishing it.
  state = review(JSON.parse(JSON.stringify(state)), 'opp', 2)
  const firstReceipt = { owner: 'you', source: 'hand', declared: 26, credited: 26, claim: 2, claimCredit: 2 }
  assert.deepEqual(state.lastCount, firstReceipt)
  assert.equal(scoreOf(state, 'opp'), 2)
  assert.equal(review(state, 'opp', 1), state)
  state = gameReducer(state, { type: 'show-next' })
  assert.equal(state.pendingCount?.owner, 'opp')
  assert.deepEqual(state.lastCount, firstReceipt)
  const overcount = declare(state, 'opp', 8)
  assert.deepEqual(overcount.lastCount, firstReceipt)
  assert.equal(overcount.pendingCount?.declared, 8)
  assert.equal(overcount.events.at(-1)?.points, 0)
  assert.equal(declare(overcount, 'opp', 7), overcount)
  assert.equal(overcount.events.at(-1)?.label, 'Declared 8')
  const bot = nextAutoStep(overcount, { you: 'bot', opp: 'human' }, false)
  assert.deepEqual(bot?.action, { type: 'claim-muggins', player: 'you', points: 7 })
  const resolved = review(overcount, 'you', 7)
  assert.equal(scoreOf(resolved, 'you'), 33)
  assert.deepEqual(resolved.lastCount, { owner: 'opp', source: 'hand', declared: 8, credited: 0, claim: 7, claimCredit: 7 })
  state = declare(state, 'opp', 7)
  assert.equal(state.pendingCount?.stage, 'muggins')
  state = review(state, 'you', 0)
  assert.equal(state.lastCount?.claim, 0)
  assert.equal(state.lastCount?.claimCredit, 0)
  state = gameReducer(state, { type: 'show-next' })
  assert.equal(state.pendingCount?.source, 'crib')
  assert.equal(gameReducer(state, { type: 'next-hand', deck: newDeck() }), state)
  state = review(declare(state, 'opp', 0), 'you', 8)
  assert.equal(state.scorecard?.[0].you.crib, 8)
  assert.equal(state.scorecard?.[0].opp.crib, 0)
  state = gameReducer(state, { type: 'next-hand', deck: newDeck() })
  assert.equal(state.hand, 2)
  assert.equal(state.lastCount, null)
  assert.deepEqual(state.rules, tournamentRules)
})

test('muggins overclaim uses the one review, and passing or disabling review forfeits missed points', () => {
  const start = gameReducer({ ...showReady(), rules: tournamentRules }, { type: 'start-show' })
  for (const claim of [2, 0]) {
    const state = review(declare(start, 'you', 28), 'opp', claim)
    assert.equal(state.pendingCount, null)
    assert.equal(scoreOf(state, 'opp'), 0)
    assert.deepEqual(state.lastCount, { owner: 'you', source: 'hand', declared: 28, credited: 28, claim, claimCredit: 0 })
    assert.equal(review(state, 'opp', 1), state)
    assert.equal(state.events.at(-1)?.label, claim ? 'Muggins claim too high' : 'Passed on muggins')
  }
  const disabled = gameReducer({ ...showReady(), rules: { manualPegging: false, muggins: false } }, { type: 'start-show' })
  const result = declare(disabled, 'you', 18)
  assert.equal(result.pendingCount, null)
  assert.equal(result.lastCount?.claim, null)
  assert.equal(scoreOf(result, 'you'), 18)
  assert.equal(scoreOf(result, 'opp'), 0)
})

test('peg-out honors declaration first and allows an opponent to win on a missed point', () => {
  const start = showReady()
  start.rules = tournamentRules
  start.pegs = { you: { a: 120, b: 119 }, opp: { a: 120, b: 119 } }
  const count = gameReducer(start, { type: 'start-show' })
  const win = declare(count, 'you', 27)
  assert.equal(win.winner, 'you')
  assert.equal(win.pendingCount, null)
  assert.deepEqual(win.lastCount, { owner: 'you', source: 'hand', declared: 27, credited: 1, claim: null, claimCredit: 0 })
  const steal = review(declare(count, 'you', 0), 'opp', 9)
  assert.equal(steal.winner, 'opp')
  assert.equal(steal.pendingCount, null)
  assert.deepEqual(steal.lastCount, { owner: 'you', source: 'hand', declared: 0, credited: 0, claim: 9, claimCredit: 1 })
})

test('a 31 remains visible through muggins, then resets once; final 31 excludes last card', () => {
  for (const final of [false, true]) {
    const start = pegging(final ? cards('1D') : cards('1D', '6S'), final ? [] : cards('5H'), laid(['10S', '10H', '10C']), 'you')
    start.rules = tournamentRules
    let state = gameReducer(start, { type: 'play', player: 'you', cardId: '1D' })
    assert.equal(state.pendingCount?.total, 2)
    assert.equal(state.peg.count, 31)
    assert.equal(state.peg.sequence.length, 4)
    assert.equal(gameReducer(state, { type: 'play', player: 'opp', cardId: '5H' }), state)
    state = declare(state, 'you', 0)
    assert.equal(state.peg.count, 31)
    state = review(state, 'opp', 2)
    assert.equal(scoreOf(state, 'opp'), 2)
    assert.equal(state.peg.done, final)
    assert.equal(state.pendingCount, null)
    if (!final) assert.equal(state.peg.count, 0)
  }
})

test('zero plays still get blind review, last card is included, and go scores before the next lead', () => {
  let start = pegging(cards('4S'), cards('8D'), [], 'you')
  start.rules = tournamentRules
  let state = gameReducer(start, { type: 'play', player: 'you', cardId: '4S' })
  assert.equal(state.pendingCount?.total, 0)
  state = declare(state, 'you', 0)
  assert.equal(state.pendingCount?.stage, 'muggins')
  state = review(state, 'opp', 0)
  state = gameReducer(state, { type: 'play', player: 'opp', cardId: '8D' })
  assert.equal(state.pendingCount?.total, 1)
  state = review(declare(state, 'opp', 1), 'you', 0)
  assert.equal(state.peg.done, true)
  start = pegging(cards('4S', '6D'), cards('5H'), laid(['9S', '10H', '10C']), 'you')
  start.rules = tournamentRules
  state = gameReducer(start, { type: 'go', player: 'you' })
  assert.equal(state.pendingCount?.source, 'go')
  assert.equal(state.pendingCount?.owner, 'opp')
  assert.equal(state.peg.count, 29)
  state = review(declare(state, 'opp', 0), 'you', 1)
  assert.equal(state.peg.count, 0)
  assert.equal(state.peg.turn, 'you')
  assert.equal(scoreOf(state, 'you'), 1)
})

test('heels and pegging are automatic when manual pegging is disabled', () => {
  const cut = cutReady()
  const jack = cut.deck.findIndex(c => c.rank === 11)
  let state = gameReducer({ ...cut, rules: tournamentRules }, { type: 'cut', index: jack })
  assert.equal(state.pendingCount?.source, 'heels')
  assert.equal(nextAutoStep(state, { you: 'bot', opp: 'human' }, true), null)
  state = review(declare(state, 'opp', 1), 'you', 1)
  assert.equal(scoreOf(state, 'you'), 1)
  assert.equal(state.scorecard?.[0].you.heels, 1)
  const optional = { manualPegging: false, muggins: true }
  state = gameReducer({ ...cut, rules: optional }, { type: 'cut', index: jack })
  assert.equal(state.pendingCount, undefined)
  assert.equal(scoreOf(state, 'opp'), 2)
  const peg = pegging(cards('5S'), [], laid(['10D']), 'you')
  state = gameReducer({ ...peg, rules: optional }, { type: 'play', player: 'you', cardId: '5S' })
  assert.equal(scoreOf(state, 'you'), 3)
  assert.equal(state.pendingCount, undefined)
})

test('blocked seats pass immediately in both directions, including games with legacy Go settings', () => {
  assert.equal(createGame({ autoGo: false }).autoGo, true)
  for (const autoGo of [false, undefined, true]) for (const player of ['you', 'opp'] as const) {
    const opponent = player === 'you' ? 'opp' : 'you'
    for (const lowCard of [true, false]) {
      const active = cards('8S', lowCard ? '1C' : '9C'), blocked = cards('10C')
      const start = pegging(player === 'you' ? active : blocked, player === 'opp' ? active : blocked, laid(['10D', '9H'], opponent), player)
      const next = gameReducer({ ...start, autoGo }, { type: 'play', player, cardId: '8S' })
      assert.deepEqual(next.events.filter(e => e.kind === 'say-go').map(e => e.player), [opponent])
      assert.deepEqual(next.scorecard![0].cards!.plays.filter(p => !p.card), [{ by: opponent, card: null, count: 27 }])
      assert.equal(next.peg.turn, lowCard ? player : opponent)
      assert.equal(next.peg.count, lowCard ? 27 : 0)
      assert.equal(scoreOf(next, player), lowCard ? 3 : 4) // The 8 also completed a three-card run.
      assert.equal(gameReducer(next, { type: 'go', player: opponent }), next)
      assert.equal(resolveForcedGo(next), next)
    }
  }
})

test('an already blocked saved turn can resume once and win with the point for Go', () => {
  const state = pegging(cards('9C'), cards('10C'), laid(['10D', '9H', '8S'], 'you'), 'opp')
  state.autoGo = false
  state.pegs.you.a = state.target - 1
  const next = resolveForcedGo(state)
  assert.equal(state.winner, null)
  assert.equal(next.winner, 'you')
  assert.deepEqual(next.events.slice(-2).map(e => e.kind), ['say-go', 'go'])
  assert.equal(resolveForcedGo(next), next)
})

test('an automatic Go waits for manual pegging and muggins before settling the count', () => {
  const start = pegging(cards('8S', '9C'), cards('10C'), laid(['10D', '9H']), 'you')
  let state = gameReducer({ ...start, autoGo: false, rules: tournamentRules }, { type: 'play', player: 'you', cardId: '8S' })
  assert.equal(state.pendingCount?.source, 'play')
  state = declare(state, 'you', 0)
  assert.equal(resolveForcedGo(state), state)
  assert.ok(!state.events.some(event => event.kind === 'say-go'))
  state = review(state, 'opp', 0)
  assert.equal(state.events.filter(event => event.kind === 'say-go').length, 1)
  assert.equal(state.pendingCount?.source, 'go')
  state = review(declare(state, 'you', 1), 'opp', 0)
  assert.equal(scoreOf(state, 'you'), 1)
  assert.equal(state.peg.count, 0)
  assert.equal(state.peg.turn, 'opp')
})

test('automatic tournament scoring matches casual scoring through an entire game', () => seeded(348, () => {
  let casual = createGame({ target: 61, autoGo: true })
  const rules = { ...tournamentRules, manualCounting: false }
  let tournament = { ...casual, rules } as GameState
  while (casual.phase !== 'game-over') {
    const step = nextAutoStep(casual, { you: 'bot', opp: 'bot' }, true)
    assert.ok(step)
    assert.notEqual(step.action.type, 'go')
    casual = gameReducer(casual, step.action)
    tournament = gameReducer(tournament, step.action)
    assert.deepEqual(tournament, { ...casual, rules })
  }
}))

test('bot-only tournament games resume from pending declarations or reviews with intact scoring', () => {
  for (const stage of ['declare', 'muggins'] as const) seeded(711, () => {
    let start = gameReducer({ ...showReady(), rules: tournamentRules }, { type: 'start-show' })
    start.target = 29
    if (stage === 'muggins') start = declare(start, 'you', 0)
    const result = simulateGame(start.names, start.target, JSON.parse(JSON.stringify(start)))
    assert.equal(result.state.winner, stage === 'declare' ? 'you' : 'opp')
    assert.equal(result.state.hand, 1)
  })
  for (const manualPegging of [false, true]) seeded(279, () => {
    const start = createGame({ rules: { muggins: true, manualPegging } })
    const result = simulateGame(start.names, start.target, start)
    assert.equal(result.state.phase, 'game-over')
    assert.ok(result.winner)
    assert.equal(result.scores[result.winner], 121)
    assertGameInvariants(result.state)
  })
})

test('accurate manual counts reproduce automatic scores and turns through a full match for every rules combination', () => {
  const seats: Seats = { you: 'bot', opp: 'bot' }
  for (const manualPegging of [false, true]) for (const muggins of [false, true]) seeded(97, () => {
    let casual = createGame()
    let tournament: GameState = { ...casual, rules: { manualPegging, muggins } }
    while (casual.phase !== 'game-over') {
      const step = nextAutoStep(casual, seats, true)
      assert.ok(step)
      casual = gameReducer(casual, step.action)
      tournament = gameReducer(tournament, step.action)
      while (tournament.pendingCount) {
        const countStep = nextAutoStep(tournament, seats, true)
        assert.ok(countStep)
        const next = gameReducer(tournament, countStep.action)
        assert.notEqual(next, tournament)
        tournament = next
      }
      assert.equal(tournament.phase, casual.phase)
      assert.equal(tournament.peg.turn, casual.peg.turn)
      assert.equal(tournament.peg.count, casual.peg.count)
      assert.equal(tournament.peg.done, casual.peg.done)
      assert.equal(scoreOf(tournament, 'you'), scoreOf(casual, 'you'))
      assert.equal(scoreOf(tournament, 'opp'), scoreOf(casual, 'opp'))
      assert.deepEqual(tournament.scorecard, casual.scorecard)
    }
    assert.equal(tournament.winner, casual.winner)
  })
})
