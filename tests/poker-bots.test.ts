import assert from 'node:assert/strict'
import test from 'node:test'
import { actPoker, advancePokerBot, newPokerGame, nextPokerHand, pokerView, type PokerView } from '../shared/poker'
import { assignPokerBotStyles, choosePokerBotAction, type PokerBotStyle } from '../shared/poker-bots'

const players = ['You', 'Miles', 'June', 'Ruth', 'Eli', 'Tess'].map((name, index) => ({ id: name, name, bot: index > 0 }))

test('practice and Wi-Fi lineups keep the returning bot styles when seats change, including older saves', () => {
  let game = newPokerGame(players)
  const expected = [undefined, 'careful', 'bullish', 'measured', 'risk-taker', 'trapper']
  const styles = () => pokerView(game, null).seats.map(s => s.botStyle)
  assert.deepEqual(styles(), expected)
  for (const seat of game.seats) delete seat.botStyle
  assert.deepEqual(styles(), expected)
  while (game.actorId) game = actPoker(game, game.actorId, { type: 'fold' })
  const lineup = game.seats.map(({ id, name, bot, stack }) => ({ id, name, bot, stack }))
  lineup[1] = { id: 'Player 2', name: 'Player 2', bot: false, stack: 1000 }
  game = nextPokerHand(game, lineup)
  assert.deepEqual(styles(), [undefined, undefined, ...expected.slice(2)])
  const allBots = players.map(p => ({ ...p, bot: true, botStyle: 'risk-taker' as const }))
  const assigned = [...assignPokerBotStyles(allBots).values()]
  assert.equal(assigned.filter(style => style === 'risk-taker').length, 1)
  assert.equal(new Set(assigned).size, 5)
})

function choose(view: PokerView, style: PokerBotStyle, equity: number, roll: number) {
  const seat = view.seats.find(s => s.id === view.actorId)!
  return choosePokerBotAction(view, { ...seat, botStyle: style }, equity, roll, 10)
}

test('a marginal call, pressured pot and short-stack shove are distinct, legal style decisions', () => {
  const game = newPokerGame(players)
  const view = pokerView(game, game.actorId)
  // At this price a call needs 40% equity. Careful and bullish players disagree.
  assert.deepEqual(choose(view, 'careful', .36, .95), { type: 'fold' })
  assert.deepEqual(choose(view, 'bullish', .36, .95), { type: 'call' })
  assert.deepEqual(choose(view, 'bullish', .8, .55), { type: 'raise', to: 30 })
  assert.deepEqual(choose(view, 'careful', .8, .55), { type: 'call' })
  assert.notDeepEqual(choose(view, 'risk-taker', .9, .1), { type: 'raise', to: view.legal!.maxRaiseTo })
  const shortGame = newPokerGame(players.map(p => ({ ...p, stack: 110 })))
  const short = pokerView(shortGame, shortGame.actorId)
  assert.deepEqual(choose(short, 'risk-taker', .5, .1), { type: 'raise', to: 110 })
  assert.deepEqual(choose(short, 'risk-taker', .5, .95), { type: 'call' })
  assert.deepEqual(choose(short, 'risk-taker', .05, .1), { type: 'fold' })
  short.legal!.canRaise = false
  assert.deepEqual(choose(short, 'risk-taker', .99, 0), { type: 'call' })
})

test('a bot decision is independent of unseen cards held elsewhere at the table', () => {
  const game = newPokerGame(players.map(p => ({ ...p, bot: true })))
  const changed = structuredClone(game)
  for (const seat of changed.seats.filter(s => s.id !== game.actorId)) {
    const old = seat.hole
    seat.hole = changed.deck.splice(0, 2)
    changed.deck.push(...old)
  }
  changed.deck.reverse()
  const random = () => {
    let state = 123
    return () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32)
  }
  assert.deepEqual(advancePokerBot(game, random()).log, advancePokerBot(changed, random()).log)
})
