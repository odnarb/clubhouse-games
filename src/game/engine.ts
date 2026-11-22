import { lastItem } from '../last-item'
import { cardValue, newDeck, shuffle, sortHand, type Card } from './cards'
import { peggingPhrase, scoreHand, scorePegging, showPhrase, sumPoints, type HandScore } from './scoring'

import { emptyHandPoints, type HandLedger } from './scorecard'
export type Player = 'you' | 'opp'

export const other = (player: Player): Player => (player === 'you' ? 'opp' : 'you')

export type Phase = 'discard' | 'cut' | 'pegging' | 'show' | 'game-over'

export type GameEventKind = 'info' | 'card' | 'peg' | 'say-go' | 'go' | 'last' | 'heels' | 'show'

export type GameEvent = {
  id: number
  kind: GameEventKind
  player: Player
  points: number
  label: string
}

export type Played = { card: Card; by: Player }

export type PegState = {
  count: number
  /** Cards laid since the count last reset. */
  sequence: Played[]
  /** The finished sequence, kept on the table until the next card is laid. */
  previous: Played[]
  remaining: Record<Player, Card[]>
  turn: Player
  goBy: Player | null
  lastBy: Player | null
  done: boolean
}

export type ShowStep = {
  owner: Player
  isCrib: boolean
  cards: Card[]
  score: HandScore
}

/** Each player's two pegs; the higher one is the score. Start holes are 0 and -1. */
export type PegPair = { a: number; b: number }

export type GameState = {
  phase: Phase
  /** Display names for the two seats. The bottom seat is 'you'. */
  names: Record<Player, string>
  /** 121 for a full game, 61 for a short game. */
  target: number
  hand: number
  dealer: Player
  deck: Card[]
  hands: Record<Player, Card[]>
  crib: Card[]
  discarded: Record<Player, boolean>
  starter: Card | null
  peg: PegState
  show: { steps: ShowStep[]; index: number } | null
  pegs: Record<Player, PegPair>
  winner: Player | null
  events: GameEvent[]
  nextEventId: number
  scorecard?: HandLedger[]
}

export type GameAction =
  | { type: 'new-game'; deck: Card[]; cut: Record<Player, Card>; names: Record<Player, string>; target: number }
  | { type: 'next-hand'; deck: Card[] }
  | { type: 'discard'; player: Player; cardIds: string[] }
  | { type: 'cut'; index: number }
  | { type: 'play'; player: Player; cardId: string }
  | { type: 'go'; player: Player }
  | { type: 'start-show' }
  | { type: 'show-next' }

export const scoreOf = (state: GameState, player: Player) =>
  Math.max(0, state.pegs[player].a, state.pegs[player].b)

export const cardValueFits = (card: Card, count: number) => count + cardValue(card) <= 31

export const canPlay = (cards: Card[], count: number) => cards.some((card) => cardValueFits(card, count))

export type GameOptions = { names?: Record<Player, string>; target?: number }

/** Random inputs live in actions so the reducer stays pure. */
export function newGameAction({ names = { you: 'You', opp: 'Opponent' }, target = 121 }: GameOptions = {}): GameAction {
  let [you, opp] = shuffle(newDeck())
  while (you.rank === opp.rank) [you, opp] = shuffle(newDeck())
  return { type: 'new-game', deck: shuffle(newDeck()), cut: { you, opp }, names, target }
}

export function createGame(options: GameOptions = {}): GameState {
  return gameReducer(blankState(0), newGameAction(options))
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.type === 'new-game') {
    const fresh = blankState(state.nextEventId)
    const { you, opp } = action.cut
    fresh.names = action.names
    fresh.target = action.target
    fresh.dealer = you.rank < opp.rank ? 'you' : 'opp'
    emit(fresh, 'info', fresh.dealer, 0, cutMessage(fresh, you, opp))
    deal(fresh, action.deck)
    return fresh
  }
  if (state.phase === 'game-over') return state

  // Android 12 can still host an older System WebView without structuredClone.
  // GameState contains only JSON values, so the fallback preserves reducer purity.
  const s: GameState = typeof globalThis.structuredClone === 'function'
    ? globalThis.structuredClone(state)
    : JSON.parse(JSON.stringify(state))
  switch (action.type) {
    case 'next-hand':
      if (s.phase !== 'show' || s.show?.index !== 2) return state
      s.dealer = other(s.dealer)
      deal(s, action.deck)
      return s
    case 'discard':
      return discard(s, action.player, action.cardIds) ? s : state
    case 'cut': {
      if (s.phase !== 'cut' || !Number.isInteger(action.index) || action.index < 0 || action.index >= s.deck.length) return state
      const starter = s.deck[action.index]
      s.starter = starter
      s.deck = s.deck.filter((card) => card.id !== starter.id)
      s.phase = 'pegging'
      s.peg = { ...emptyPeg(other(s.dealer)), remaining: { you: [...s.hands.you], opp: [...s.hands.opp] } }
      if (starter.rank === 11) award(s, s.dealer, 2, 'heels', 'His heels for two')
      return s
    }
    case 'play':
      return play(s, action.player, action.cardId) ? s : state
    case 'go':
      return callGo(s, action.player) ? s : state
    case 'start-show': {
      if (s.phase !== 'pegging' || !s.peg.done || !s.starter) return state
      const pone = other(s.dealer)
      const starter = s.starter
      s.show = {
        index: 0,
        steps: [
          { owner: pone, isCrib: false, cards: s.hands[pone], score: scoreHand(s.hands[pone], starter) },
          { owner: s.dealer, isCrib: false, cards: s.hands[s.dealer], score: scoreHand(s.hands[s.dealer], starter) },
          { owner: s.dealer, isCrib: true, cards: sortHand(s.crib), score: scoreHand(s.crib, starter, true) },
        ],
      }
      s.phase = 'show'
      countShowStep(s)
      return s
    }
    case 'show-next':
      if (s.phase !== 'show' || !s.show || s.show.index >= 2) return state
      s.show.index += 1
      countShowStep(s)
      return s
    default:
      return state
  }
}

function blankState(nextEventId: number): GameState {
  return {
    phase: 'discard',
    names: { you: 'You', opp: 'Opponent' },
    target: 121,
    hand: 0,
    dealer: 'opp',
    deck: [],
    hands: { you: [], opp: [] },
    crib: [],
    discarded: { you: false, opp: false },
    starter: null,
    peg: emptyPeg('you'),
    show: null,
    pegs: { you: { a: 0, b: -1 }, opp: { a: 0, b: -1 } },
    winner: null,
    events: [],
    nextEventId,
  }
}

function emptyPeg(turn: Player): PegState {
  return {
    count: 0,
    sequence: [],
    previous: [],
    remaining: { you: [], opp: [] },
    turn,
    goBy: null,
    lastBy: null,
    done: false,
  }
}

const RANK_WORDS = ['', 'ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king']
const withArticle = (rank: number) => `${rank === 1 || rank === 8 ? 'an' : 'a'} ${RANK_WORDS[rank]}`

function cutMessage(s: GameState, you: Card, opp: Card) {
  const dealer = s.names[s.dealer]
  const deals = dealer === 'You' ? 'you deal' : `${dealer} deals`
  return `${s.names.you} cut ${withArticle(you.rank)}, ${s.names.opp} ${withArticle(opp.rank)}. Low card: ${deals}.`
}

function deal(s: GameState, deck: Card[]) {
  const pone = other(s.dealer)
  const hands: Record<Player, Card[]> = { you: [], opp: [] }
  deck.slice(0, 12).forEach((card, i) => hands[i % 2 === 0 ? pone : s.dealer].push(card))
  s.hands = { you: sortHand(hands.you), opp: sortHand(hands.opp) }
  s.deck = deck.slice(12)
  s.crib = []
  s.discarded = { you: false, opp: false }
  s.starter = null
  s.peg = emptyPeg(pone)
  s.show = null
  s.phase = 'discard'
  s.hand += 1
  s.scorecard ??= []
  s.scorecard.push({ number: s.hand, dealer: s.dealer, you: emptyHandPoints(), opp: emptyHandPoints() })
}

function emit(s: GameState, kind: GameEventKind, player: Player, points: number, label: string) {
  s.events = [...s.events.slice(-30), { id: s.nextEventId++, kind, player, points, label }]
}

/** Pegs points by leapfrogging the back peg past the front one. Returns true when the game ends. */
function award(s: GameState, player: Player, points: number, kind: GameEventKind, label: string) {
  if (points > 0) {
    const pegs = s.pegs[player]
    const previous = Math.max(pegs.a, pegs.b)
    const target = Math.min(s.target, previous + points)
    const row = lastItem(s.scorecard)
    if (row?.number === s.hand) {
      const category = kind === 'heels' ? 'heels' : kind !== 'show' ? 'pegging'
        : s.show?.steps[s.show.index].isCrib ? 'crib' : 'hand'
      row[player][category] += target - previous
    }
    if (pegs.a <= pegs.b) pegs.a = target
    else pegs.b = target
  }
  emit(s, kind, player, points, label)
  if (scoreOf(s, player) >= s.target) {
    s.phase = 'game-over'
    s.winner = player
    return true
  }
  return false
}

function discard(s: GameState, player: Player, cardIds: string[]) {
  if (s.phase !== 'discard' || s.discarded[player] || cardIds.length !== 2 || new Set(cardIds).size !== 2) return false
  const hand = s.hands[player]
  const tossed = hand.filter((card) => cardIds.includes(card.id))
  if (tossed.length !== 2) return false
  s.hands[player] = hand.filter((card) => !cardIds.includes(card.id))
  s.crib.push(...tossed)
  s.discarded[player] = true
  if (s.discarded.you && s.discarded.opp) s.phase = 'cut'
  return true
}

function play(s: GameState, player: Player, cardId: string) {
  const peg = s.peg
  if (s.phase !== 'pegging' || peg.done || peg.turn !== player) return false
  const card = peg.remaining[player].find((c) => c.id === cardId)
  if (!card || peg.count + cardValue(card) > 31) return false

  if (!peg.sequence.length) peg.previous = []
  peg.remaining[player] = peg.remaining[player].filter((c) => c.id !== cardId)
  peg.count += cardValue(card)
  peg.sequence.push({ card, by: player })
  peg.lastBy = player
  emit(s, 'card', player, 0, '')

  const items = scorePegging(
    peg.sequence.map((played) => played.card),
    peg.count,
  )
  if (items.length && award(s, player, sumPoints(items), 'peg', peggingPhrase(items))) return true

  const opponent = other(player)
  if (!peg.remaining.you.length && !peg.remaining.opp.length) {
    if (peg.count !== 31 && award(s, player, 1, 'last', 'One for last card')) return true
    peg.done = true
    return true
  }

  if (peg.count === 31) restartCount(peg, opponent)
  else peg.turn = peg.goBy === opponent ? player : opponent
  resolveTurn(s)
  return true
}

function callGo(s: GameState, player: Player) {
  const peg = s.peg
  if (s.phase !== 'pegging' || peg.done || peg.turn !== player) return false
  if (!peg.remaining[player].length || canPlay(peg.remaining[player], peg.count)) return false
  emit(s, 'say-go', player, 0, 'Go')
  peg.goBy = player
  peg.turn = other(player)
  resolveTurn(s)
  return true
}

function restartCount(peg: PegState, next: Player) {
  peg.previous = peg.sequence
  peg.sequence = []
  peg.count = 0
  peg.goBy = null
  peg.turn = next
}

/** Applies automatic passes (empty hands, the point for the go) until someone has to act. */
function resolveTurn(s: GameState) {
  const peg = s.peg
  for (let guard = 0; guard < 12 && s.phase === 'pegging'; guard++) {
    const current = peg.turn
    const opponent = other(current)
    if (canPlay(peg.remaining[current], peg.count)) return

    const holding = peg.remaining[current].length > 0
    if (peg.goBy === opponent || (!holding && !canPlay(peg.remaining[opponent], peg.count))) {
      // Nobody can continue the count: whoever laid the last card takes one for the go.
      const last = peg.lastBy ?? opponent
      if (award(s, last, 1, 'go', 'One for the go')) return
      restartCount(peg, other(last))
      continue
    }
    if (!holding) {
      peg.goBy = current
      peg.turn = opponent
      continue
    }
    // The current player holds cards that don't fit: they have to call go.
    return
  }
}

function countShowStep(s: GameState) {
  if (!s.show) return
  const step = s.show.steps[s.show.index]
  award(s, step.owner, step.score.total, 'show', showPhrase(step.score.items))
}
