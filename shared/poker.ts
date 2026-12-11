import { newDeck, type Card } from '../src/game/cards'
import { pokerPotShares } from './poker-pots'
import { createGameDeck } from '../src/game/deck-shuffle'
import { assignPokerBotStyles, choosePokerBotAction, POKER_BOT_PROFILES, type PokerBotStyle } from './poker-bots'

export const POKER_SMALL_BLIND = 5
export const POKER_BIG_BLIND = 10
export const POKER_BUY_IN = 1000

export type PokerStreet = 'preflop' | 'flop' | 'turn' | 'river' | 'finished'
export type PokerAction = { type: 'fold' | 'check' | 'call' } | { type: 'raise'; to: number }
export interface PokerPublicAction { playerId: string; type: PokerAction['type']; chips: number }
export type PokerPlayer = { id: string; name: string; bot?: boolean; botStyle?: PokerBotStyle; stack?: number }

export interface PokerSeatView {
  id: string
  name: string
  bot: boolean
  botStyle?: PokerBotStyle
  stack: number
  bet: number
  contributed: number
  folded: boolean
  inHand: boolean
  hole: Card[]
}

interface PokerSeat extends PokerSeatView {
  needsAction: boolean
  lastActedAt: number | null
}

export interface PokerResult { id: string; amount: number; hand: string; best: Card[] }
export interface PokerPot { amount: number; winnerIds: string[] }
export interface PokerLegal { toCall: number; minRaiseTo: number; maxRaiseTo: number; canRaise: boolean }

interface PokerTable {
  handNumber: number
  street: PokerStreet
  board: Card[]
  button: number
  smallBlind: number
  bigBlind: number
  actorId: string | null
  currentBet: number
  results: PokerResult[]
  pots: PokerPot[]
  log: string[]
  /** Public actions in this hand, in betting order. Older stored hands lack this field. */
  actions?: PokerPublicAction[]
}

/** Private authority state. Return pokerView() across the network. */
export interface PokerGame extends PokerTable {
  seats: PokerSeat[]
  deck: Card[]
  lastFullRaise: number
  showdown: boolean
}

export interface PokerView extends PokerTable {
  seats: PokerSeatView[]
  pot: number
  legal: PokerLegal | null
}

const handNames = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush']

// All poker state and views are JSON values, including on older Android 12 WebViews.
function copyPokerData<T>(value: T): T {
  return typeof globalThis.structuredClone === 'function' ? globalThis.structuredClone(value) : JSON.parse(JSON.stringify(value))
}

function scoreFive(cards: Card[]) {
  const ranks = cards.map(c => c.rank === 1 ? 14 : c.rank).sort((a, b) => b - a)
  const groups = new Map<number, number>()
  for (const rank of ranks) groups.set(rank, (groups.get(rank) ?? 0) + 1)
  const ordered = [...groups].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  const flush = cards.every(c => c.suit === cards[0].suit)
  const wheel = ranks.join(',') === '14,5,4,3,2'
  const straight = groups.size === 5 && (ranks[0] - ranks[4] === 4 || wheel)
  let category = 0
  if (straight && flush) category = 8
  else if (ordered[0][1] === 4) category = 7
  else if (ordered[0][1] === 3 && ordered[1][1] === 2) category = 6
  else if (flush) category = 5
  else if (straight) category = 4
  else if (ordered[0][1] === 3) category = 3
  else if (ordered[0][1] === 2 && ordered[1][1] === 2) category = 2
  else if (ordered[0][1] === 2) category = 1
  const kickers = straight ? [wheel ? 5 : ranks[0]] : ordered.map(group => group[0])
  let score = category
  for (let index = 0; index < 5; index++) score = score * 15 + (kickers[index] ?? 0)
  return { score, category }
}

export function bestPokerHand(cards: Card[]): { score: number; hand: string; best: Card[] } {
  if (cards.length < 5 || cards.length > 7) throw new Error('A poker hand needs five to seven cards.')
  let result = { score: -1, hand: '', best: [] as Card[] }
  for (let a = 0; a < cards.length - 4; a++)
    for (let b = a + 1; b < cards.length - 3; b++)
      for (let c = b + 1; c < cards.length - 2; c++)
        for (let d = c + 1; d < cards.length - 1; d++)
          for (let e = d + 1; e < cards.length; e++) {
            const best = [cards[a], cards[b], cards[c], cards[d], cards[e]]
            const { score, category } = scoreFive(best)
            if (score > result.score) result = { score, hand: handNames[category], best }
          }
  return result
}

const clockwise = (from: number, length: number) =>
  Array.from({ length }, (_, offset) => (from + offset + 1 + length) % length)

function nextFunded(seats: PokerSeat[], from: number) {
  return clockwise(from, seats.length).find(index => seats[index].stack > 0)!
}

function commit(seat: PokerSeat, chips: number) {
  seat.stack -= chips
  seat.bet += chips
  seat.contributed += chips
}

function dealHand(players: PokerPlayer[], proposedButton: number, handNumber: number): PokerGame {
  const styles = assignPokerBotStyles(players)
  const seats: PokerSeat[] = players.map(p => {
    const stack = p.stack ?? POKER_BUY_IN
    if (!Number.isSafeInteger(stack) || stack < 0) throw new Error('Invalid chip stack.')
    return { id: p.id, name: p.name, bot: p.bot === true, ...(p.bot ? { botStyle: styles.get(p.id)! } : {}), stack, bet: 0, contributed: 0,
      inHand: stack > 0, folded: false, hole: [], needsAction: stack > 0, lastActedAt: null }
  })
  const funded = seats.filter(s => s.inHand)
  if (funded.length < 2) throw new Error('At least two seats need chips to deal.')
  const button = seats[proposedButton].inHand ? proposedButton : nextFunded(seats, proposedButton)
  const smallBlind = funded.length === 2 ? button : nextFunded(seats, button)
  const bigBlind = nextFunded(seats, smallBlind)
  const deck = createGameDeck({ competitive: true })
  // Deal left of the button. Heads-up the button posts the small blind and gets the last card.
  const dealOrder = clockwise(button, seats.length).filter(i => seats[i].inHand)
  for (let pass = 0; pass < 2; pass++) for (const index of dealOrder) seats[index].hole.push(deck.pop()!)
  const g: PokerGame = { handNumber, street: 'preflop', seats, deck, board: [], button, smallBlind, bigBlind,
    actorId: null, currentBet: POKER_BIG_BLIND, lastFullRaise: POKER_BIG_BLIND, results: [], pots: [], showdown: false, log: [], actions: [] }
  for (const [index, blind, name] of [[smallBlind, POKER_SMALL_BLIND, 'small'], [bigBlind, POKER_BIG_BLIND, 'big']] as const) {
    const seat = seats[index]
    commit(seat, Math.min(blind, seat.stack))
    g.log.push(`${seat.name} posts the ${name} blind (${seat.bet}).`)
  }
  advanceTurn(g, bigBlind)
  return g
}

function validatePlayers(players: PokerPlayer[]) {
  if (players.length < 2 || players.length > 6 || new Set(players.map(p => p.id)).size !== players.length ||
    players.some(p => !p.id || !p.name)) throw new Error('Choose two to six distinct players.')
}

export function newPokerGame(players: PokerPlayer[], button = 0): PokerGame {
  validatePlayers(players)
  if (!Number.isInteger(button) || button < 0 || button >= players.length) throw new Error('Invalid button position.')
  return dealHand(players, button, 1)
}

function refundUncalled(game: PokerGame) {
  const [first, second] = [...game.seats].sort((a, b) => b.bet - a.bet)
  const excess = first.bet - second.bet
  if (excess <= 0) return
  first.stack += excess
  first.contributed -= excess
  first.bet -= excess
  game.log.push(`${excess} uncalled chips returned to ${first.name}.`)
}

function finish(game: PokerGame) {
  const live = game.seats.filter(s => s.inHand && !s.folded)
  game.showdown = live.length > 1
  const hands = new Map(live.map(s => [s.id, game.showdown
    ? bestPokerHand([...s.hole, ...game.board]) : { score: 0, hand: 'Won by folds', best: [] as Card[] }]))
  const levels = [...new Set(game.seats.map(s => s.contributed).filter(n => n > 0))].sort((a, b) => a - b)
  // Odd chips go to the first tied winner clockwise from the button.
  const ordered = clockwise(game.button, game.seats.length).map(i => game.seats[i])
  let previous = 0
  let previousEligibleCount = 0
  for (const level of levels) {
    const amount = (level - previous) * game.seats.filter(s => s.contributed >= level).length
    const eligible = ordered.filter(s => hands.has(s.id) && (s.contributed >= level || live.length === 1))
    // If everyone in a side pot stands up, its dead chips fall to the nearest
    // lower pot that still has an eligible player.
    if (!eligible.length && game.pots.length) {
      game.pots[game.pots.length - 1].amount += amount
      previous = level
      continue
    }
    const score = Math.max(...eligible.map(s => hands.get(s.id)!.score))
    const winners = eligible.filter(s => hands.get(s.id)!.score === score)
    if (!winners.length) throw new Error('Invalid pot eligibility.')
    const ids = winners.map(s => s.id)
    const precedingPot = game.pots[game.pots.length - 1]
    // A folded contribution must not create an artificial side pot (or an extra odd chip).
    // Merge pots by eligibility below before dividing.
    if (precedingPot && eligible.length === previousEligibleCount) {
      precedingPot.amount += amount
    } else {
      game.pots.push({ amount, winnerIds: ids })
    }
    previousEligibleCount = eligible.length
    previous = level
  }
  const awards = new Map<string, number>()
  for (const pot of game.pots) {
    for (const share of pokerPotShares(pot)) awards.set(share.id, (awards.get(share.id) ?? 0) + share.amount)
  }
  for (const seat of game.seats) {
    const amount = awards.get(seat.id) ?? 0
    if (amount > 0) {
      seat.stack += amount
      const { hand, best } = hands.get(seat.id)!
      game.results.push({ id: seat.id, amount, hand, best })
      game.log.push(`${seat.name} wins ${amount}. ${hand}.`)
    }
    seat.bet = 0
    seat.needsAction = false
  }
  game.currentBet = 0
  game.actorId = null
  game.street = 'finished'
}

function advanceTurn(game: PokerGame, after: number) {
  const live = game.seats.filter(s => s.inHand && !s.folded)
  if (live.length > 1) {
    const funded = live.filter(s => s.stack > 0)
    // A lone funded player can only match an actual wager, never an unposted part of a blind.
    if (funded.length === 1) {
      game.currentBet = Math.max(...game.seats.map(s => s.bet))
      funded[0].needsAction = funded[0].bet < game.currentBet
    }
    const next = clockwise(after, game.seats.length).find(i => {
      const seat = game.seats[i]
      return seat.inHand && !seat.folded && seat.stack > 0 && seat.needsAction
    })
    if (next !== undefined) {
      game.actorId = game.seats[next].id
      return
    }
  }
  refundUncalled(game)
  if (live.length === 1 || game.street === 'river') {
    finish(game)
    return
  }
  game.street = game.street === 'preflop' ? 'flop' : game.street === 'flop' ? 'turn' : 'river'
  game.deck.pop() // Burn one face down before each new street.
  for (let i = 0; i < (game.street === 'flop' ? 3 : 1); i++) game.board.push(game.deck.pop()!)
  game.currentBet = 0
  game.lastFullRaise = POKER_BIG_BLIND
  game.log.push(game.street[0].toUpperCase() + game.street.slice(1))
  for (const seat of game.seats) {
    seat.bet = 0
    seat.needsAction = seat.inHand && !seat.folded && seat.stack > 0
    seat.lastActedAt = null
  }
  advanceTurn(game, game.button)
}

function legalActions(game: PokerGame, seat: PokerSeat): PokerLegal {
  const maxRaiseTo = seat.bet + seat.stack
  const minimum = game.currentBet + game.lastFullRaise
  const reopened = seat.lastActedAt === null || game.currentBet - seat.lastActedAt >= game.lastFullRaise
  const opponentCanAct = game.seats.some(s => s.id !== seat.id && s.inHand && !s.folded && s.stack > 0)
  return { toCall: Math.min(seat.stack, Math.max(0, game.currentBet - seat.bet)),
    minRaiseTo: Math.min(minimum, maxRaiseTo), maxRaiseTo,
    canRaise: maxRaiseTo > game.currentBet && reopened && opponentCanAct }
}

export function actPoker(state: PokerGame, playerId: string, action: PokerAction): PokerGame {
  if (state.street === 'finished' || state.actorId !== playerId) throw new Error('Wait for your turn.')
  const game = copyPokerData(state)
  const index = game.seats.findIndex(s => s.id === playerId)
  const seat = game.seats[index]
  const legal = legalActions(game, seat)
  let description: string
  switch (action?.type) {
    case 'fold':
      seat.folded = true
      description = 'folds'
      break
    case 'check':
      if (legal.toCall > 0) throw new Error('A bet must be called, raised or folded.')
      description = 'checks'
      break
    case 'call':
      if (!legal.toCall) throw new Error('You can check for free.')
      commit(seat, legal.toCall)
      description = `calls ${legal.toCall}`
      break
    case 'raise': {
      if (!legal.canRaise || !Number.isSafeInteger(action.to) || action.to < legal.minRaiseTo || action.to > legal.maxRaiseTo)
        throw new Error('Choose a legal raise amount.')
      description = game.currentBet ? `raises to ${action.to}` : `bets ${action.to}`
      game.lastFullRaise = Math.max(game.lastFullRaise, action.to - game.currentBet)
      game.currentBet = action.to
      commit(seat, action.to - seat.bet)
      for (const other of game.seats)
        if (other.inHand && !other.folded && other.stack > 0 && other.bet < action.to) other.needsAction = true
      break
    }
    default: throw new Error('Unknown poker action.')
  }
  seat.needsAction = false
  seat.lastActedAt = game.currentBet
  game.actions ??= []
  game.actions.push({ playerId, type: action.type, chips: state.seats[index].stack - seat.stack })
  game.log.push(`${seat.name} ${description}${!seat.stack && !seat.folded ? ' (all-in)' : ''}.`)
  advanceTurn(game, index)
  return game
}

/** Relinquish a seat immediately without spending any more of its owner's chips. */
export function standPokerHand(state: PokerGame, playerId: string): PokerGame {
  const index = state.seats.findIndex(s => s.id === playerId && !s.bot)
  if (index < 0) throw new Error('You are not seated at this table.')
  const game = copyPokerData(state)
  const seat = game.seats[index]
  seat.bot = true
  if (game.street === 'finished' || !seat.inHand || seat.folded || seat.stack === 0) return game
  game.actions ??= []
  game.actions.push({ playerId, type: 'fold', chips: 0 })
  game.log.push(`${seat.name} stands up and folds.`)
  seat.folded = true
  seat.needsAction = false
  // A player can stand outside their turn. Start the search at the original
  // actor so another player's outstanding decision isn't skipped.
  const actor = game.seats.findIndex(s => s.id === game.actorId)
  advanceTurn(game, actor - 1)
  return game
}

export function pokerView(game: PokerGame, viewerId: string | null): PokerView {
  const { handNumber, street, button, smallBlind, bigBlind, actorId, currentBet } = game
  const viewer = game.seats.find(s => s.id === viewerId)
  const styles = assignPokerBotStyles(game.seats)
  return copyPokerData({
    handNumber, street, button, smallBlind, bigBlind, actorId, currentBet, board: game.board,
    pot: game.seats.reduce((total, seat) => total + seat.contributed, 0),
    results: game.results, pots: game.pots, log: game.log, actions: game.actions ?? [],
    legal: viewer && actorId === viewerId ? legalActions(game, viewer) : null,
    seats: game.seats.map(({ id, name, bot, stack, bet, contributed, folded, inHand, hole }) => ({
      id, name, bot, ...(bot ? { botStyle: styles.get(id)! } : {}), stack, bet, contributed, folded, inHand,
      hole: id === viewerId || (game.showdown && inHand && !folded) ? hole : [],
    })),
  })
}

export function topUpPoker(state: PokerGame, playerId: string): PokerGame {
  if (state.street !== 'finished') throw new Error('Add free chips between hands.')
  const game = copyPokerData(state)
  const seat = game.seats.find(s => s.id === playerId)
  if (!seat) throw new Error('That seat is not at the table.')
  if (seat.stack >= POKER_BUY_IN) throw new Error('Your stack is already funded.')
  game.log.push(`${seat.name} adds ${POKER_BUY_IN - seat.stack} free chips.`)
  seat.stack = POKER_BUY_IN
  return game
}

/** An optional next-deal lineup can replace seats in place or append new ones. */
export function nextPokerHand(game: PokerGame, lineup: PokerPlayer[] = game.seats): PokerGame {
  if (game.street !== 'finished') throw new Error('Finish this hand before dealing.')
  validatePlayers(lineup)
  if (lineup.length < game.seats.length) throw new Error('Preserve seat positions when dealing the next hand.')
  const previousStyles = assignPokerBotStyles(game.seats)
  const players = lineup.map(s => ({
    ...s,
    ...(s.bot && previousStyles.has(s.id) ? { botStyle: previousStyles.get(s.id)! } : {}),
    stack: s.stack === undefined || (s.bot && s.stack === 0) ? POKER_BUY_IN : s.stack,
  }))
  const twoFunded = players.filter(s => s.stack).length === 2
  const button = twoFunded && players[game.bigBlind].stack > 0
    ? game.bigBlind : (game.button + 1) % players.length
  return dealHand(players, button, game.handNumber + 1)
}

// Estimate strength using only the bot's own cards and the public board.
function botEquity(view: PokerView, seat: PokerSeatView, samples: number, random: () => number): number {
  const known = new Set([...view.board, ...seat.hole].map(c => c.id))
  const unseen = newDeck().filter(card => !known.has(card.id))
  const opponents = view.seats.filter(s => s.id !== seat.id && s.inHand && !s.folded).length
  let wins = 0
  for (let run = 0; run < samples; run++) {
    const deck = unseen.slice()
    const draw = () => {
      const i = Math.floor(random() * deck.length)
      const card = deck[i]
      deck[i] = deck[deck.length - 1]
      deck.pop()
      return card
    }
    const board = view.board.slice()
    while (board.length < 5) board.push(draw())
    const ours = bestPokerHand([...seat.hole, ...board]).score
    let tied = 1
    for (let opponent = 0; opponent < opponents; opponent++) {
      const theirs = bestPokerHand([draw(), draw(), ...board]).score
      if (theirs > ours) { tied = 0; break }
      if (theirs === ours) tied++
    }
    if (tied) wins += 1 / tied
  }
  return wins / samples
}

export function advancePokerBot(game: PokerGame, random = Math.random): PokerGame {
  const actor = game.seats.find(s => s.id === game.actorId)
  if (!actor?.bot) return game
  const view = pokerView(game, actor.id)
  const seat = view.seats.find(s => s.id === actor.id)!
  const equity = botEquity(view, seat, POKER_BOT_PROFILES[seat.botStyle!].samples, random)
  const action = choosePokerBotAction(view, seat, equity, random(), POKER_BIG_BLIND)
  return actPoker(game, actor.id, action)
}

export function advancePokerBots(state: PokerGame): PokerGame {
  let game = state
  while (game.seats.some(s => s.id === game.actorId && s.bot)) game = advancePokerBot(game)
  return game
}
