import { lastItem } from '../last-item'
import type { MatchHandRewards } from '../../shared/career'
import { countsManually, pegsManually, type TournamentRules } from '../../shared/table-rules'
import { cardValue, sortHand, type Card } from './cards'
import { createGameDeck } from './deck-shuffle'
import { peggingPhrase, scoreHand, scorePegging, showPhrase, sumPoints, type HandScore } from './scoring'

import { emptyHandPoints, type GameHandLedger } from './scorecard'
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
  play?: { card: Card; count: number }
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
  receipt?: CountReceipt
}

export type CountSource = 'hand' | 'crib' | 'play' | 'go' | 'heels'

export type PendingCount = {
  owner: Player
  source: CountSource
  stage: 'declare' | 'muggins'
  declared: number | null
  /** The answer stays private until the opponent's single review is complete. */
  total: number
}

export type CountReceipt = {
  owner: Player
  source: CountSource
  declared: number
  credited: number
  /** Null when there was no review; zero when the opponent passed. */
  claim: number | null
  claimCredit: number
}

/** Each player's two pegs; the higher one is the score. Start holes are 0 and -1. */
export type PegPair = { a: number; b: number }

export type GameState = {
  phase: Phase
  rules?: TournamentRules
  autoGo?: boolean
  pendingCount?: PendingCount | null
  lastCount?: CountReceipt | null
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
  scorecard?: GameHandLedger[]
  /** Private reward evidence for games started after match receipts were introduced. */
  matchHands?: Partial<Record<Player, MatchHandRewards>>
}

export type GameAction =
  | { type: 'new-game'; deck: Card[]; cut: Record<Player, Card>; names: Record<Player, string>; target: number; rules?: TournamentRules; autoGo?: boolean }
  | { type: 'next-hand'; deck: Card[] }
  | { type: 'discard'; player: Player; cardIds: string[] }
  | { type: 'cut'; index: number }
  | { type: 'play'; player: Player; cardId: string }
  | { type: 'go'; player: Player }
  | { type: 'start-show' }
  | { type: 'show-next' }
  | { type: 'declare-count'; player: Player; points: number }
  | { type: 'claim-muggins'; player: Player; points: number }

export const scoreOf = (state: GameState, player: Player) =>
  Math.max(0, state.pegs[player].a, state.pegs[player].b)

export const cardValueFits = (card: Card, count: number) => count + cardValue(card) <= 31

export const canPlay = (cards: Card[], count: number) => cards.some((card) => cardValueFits(card, count))

export type GameOptions = { names?: Record<Player, string>; target?: number; rules?: TournamentRules; competitive?: boolean; autoGo?: boolean }

/** Random inputs live in actions so the reducer stays pure. */
export function newGameAction({ names = { you: 'You', opp: 'Opponent' }, target = 121, rules, competitive = !!rules }: GameOptions = {}): GameAction {
  const cuts = createGameDeck()
  const you = cuts[0]
  const opp = cuts.find(card => card.rank !== you.rank)!
  return { type: 'new-game', deck: createGameDeck({ competitive }), cut: { you, opp }, names, target, ...(rules && { rules }), autoGo: true }
}

/** The stock, starter, two kept hands and crib are the physical pack. Peg/show records repeat those cards. */
export function collectDeck(state: GameState): Card[] {
  return [
    ...state.deck, ...(state.starter ? [state.starter] : []),
    ...state.hands[other(state.dealer)], ...state.hands[state.dealer], ...state.crib,
  ]
}

export function nextHandAction(state: GameState, competitive = !!state.rules): GameAction {
  return { type: 'next-hand', deck: createGameDeck({ previous: competitive ? undefined : collectDeck(state), competitive }) }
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
    if (action.rules) fresh.rules = { ...action.rules }
    fresh.autoGo = true
    fresh.dealer = you.rank < opp.rank ? 'you' : 'opp'
    emit(fresh, 'info', fresh.dealer, 0, cutMessage(fresh, you, opp))
    deal(fresh, action.deck)
    return fresh
  }
  if (state.phase === 'game-over') return state
  if (state.pendingCount && action.type !== 'declare-count' && action.type !== 'claim-muggins') return state

  // Android 12 can still host an older System WebView without structuredClone.
  // GameState contains only JSON values, so the fallback preserves reducer purity.
  const s: GameState = typeof globalThis.structuredClone === 'function'
    ? globalThis.structuredClone(state)
    : JSON.parse(JSON.stringify(state))
  switch (action.type) {
    case 'declare-count':
    case 'claim-muggins':
      return submitCount(s, action) ? s : state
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
      const cards = currentLedger(s)?.cards
      if (cards) cards.starter = starter
      s.deck = s.deck.filter((card) => card.id !== starter.id)
      s.phase = 'pegging'
      s.peg = { ...emptyPeg(other(s.dealer)), remaining: { you: [...s.hands.you], opp: [...s.hands.opp] } }
      if (starter.rank === 11) {
        if (pegsManually(s.rules)) requestCount(s, s.dealer, 'heels', 2)
        else award(s, s.dealer, 2, 'heels', 'His heels for two')
      }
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
      const crib = sortHand(s.crib)
      s.show = {
        index: 0,
        steps: [
          { owner: pone, isCrib: false, cards: s.hands[pone], score: scoreHand(s.hands[pone], starter) },
          { owner: s.dealer, isCrib: false, cards: s.hands[s.dealer], score: scoreHand(s.hands[s.dealer], starter) },
          { owner: s.dealer, isCrib: true, cards: crib, score: scoreHand(crib, starter, true) },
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
    matchHands: {},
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
  if (s.lastCount) s.lastCount = null
  s.phase = 'discard'
  s.hand += 1
  s.scorecard ??= []
  s.scorecard.push({
    number: s.hand, dealer: s.dealer, you: emptyHandPoints(), opp: emptyHandPoints(),
    cards: { starter: null, plays: [], shown: [] },
    pockets: { you: { dealt: s.hands.you, discarded: [] }, opp: { dealt: s.hands.opp, discarded: [] } },
  })
}

function currentLedger(s: GameState) {
  const row = lastItem(s.scorecard)
  return row?.number === s.hand ? row : undefined
}

function emit(s: GameState, kind: GameEventKind, player: Player, points: number, label: string, play?: GameEvent['play']) {
  s.events = [...s.events.slice(-30), { id: s.nextEventId++, kind, player, points, label, ...(play && { play }) }]
}

/** Pegs points by leapfrogging the back peg past the front one. Returns true when the game ends. */
function award(s: GameState, player: Player, points: number, kind: GameEventKind, label: string) {
  if (points > 0) {
    const pegs = s.pegs[player]
    const previous = Math.max(pegs.a, pegs.b)
    const target = Math.min(s.target, previous + points)
    const row = currentLedger(s)
    if (row) {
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
  const pocket = currentLedger(s)?.pockets?.[player]
  if (pocket) pocket.discarded = tossed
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
  currentLedger(s)?.cards?.plays.push({ by: player, card, count: peg.count })
  peg.sequence.push({ card, by: player })
  peg.lastBy = player
  emit(s, 'card', player, 0, '', { card, count: peg.count })

  const items = scorePegging(
    peg.sequence.map((played) => played.card),
    peg.count,
  )
  if (pegsManually(s.rules)) {
    const last = !peg.remaining.you.length && !peg.remaining.opp.length && peg.count !== 31
    requestCount(s, player, 'play', sumPoints(items) + (last ? 1 : 0))
    return true
  }
  if (items.length && award(s, player, sumPoints(items), 'peg', peggingPhrase(items))) return true
  if (!peg.remaining.you.length && !peg.remaining.opp.length && peg.count !== 31) {
    if (award(s, player, 1, 'last', 'One for last card')) return true
  }
  finishPlay(s, player)
  return true
}

function finishPlay(s: GameState, player: Player) {
  const peg = s.peg
  if (!peg.remaining.you.length && !peg.remaining.opp.length) {
    peg.done = true
    return
  }
  const opponent = other(player)
  if (peg.count === 31) restartCount(peg, opponent)
  else peg.turn = peg.goBy === opponent ? player : opponent
  resolveTurn(s)
}

/** An older saved hand can be waiting for the active player to call Go. */
export function forcedGoAction(s: GameState): Extract<GameAction, { type: 'go' }> | null {
  const { peg } = s
  if (s.phase !== 'pegging' || s.pendingCount || peg.done ||
    !peg.remaining[peg.turn].length || canPlay(peg.remaining[peg.turn], peg.count)) return null
  return { type: 'go', player: peg.turn }
}

export function resolveForcedGo(s: GameState): GameState {
  const action = forcedGoAction(s)
  return action ? gameReducer(s, action) : s
}

function callGo(s: GameState, player: Player) {
  const peg = s.peg
  if (s.phase !== 'pegging' || peg.done || peg.turn !== player) return false
  if (!peg.remaining[player].length || canPlay(peg.remaining[player], peg.count)) return false
  recordGo(s, player)
  resolveTurn(s)
  return true
}

function recordGo(s: GameState, player: Player) {
  currentLedger(s)?.cards?.plays.push({ by: player, card: null, count: s.peg.count })
  emit(s, 'say-go', player, 0, 'Go')
  s.peg.goBy = player
  s.peg.turn = other(player)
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
      if (pegsManually(s.rules)) {
        requestCount(s, last, 'go', 1)
        return
      }
      if (award(s, last, 1, 'go', 'One for the go')) return
      restartCount(peg, other(last))
      continue
    }
    if (!holding) {
      peg.goBy = current
      peg.turn = opponent
      continue
    }
    recordGo(s, current)
  }
}

function countShowStep(s: GameState) {
  if (!s.show) return
  const step = s.show.steps[s.show.index]
  currentLedger(s)?.cards?.shown.push({ owner: step.owner, isCrib: step.isCrib, cards: step.cards })
  if (countsManually(s.rules)) requestCount(s, step.owner, step.isCrib ? 'crib' : 'hand', step.score.total)
  else award(s, step.owner, step.score.total, 'show', showPhrase(step.score.items))
}

function requestCount(s: GameState, owner: Player, source: CountSource, total: number) {
  s.pendingCount = { owner, source, total, stage: 'declare', declared: null }
}

const countEvent: Record<CountSource, GameEventKind> = {
  hand: 'show', crib: 'show', play: 'peg', go: 'go', heels: 'heels',
}

function submitCount(s: GameState, action: { type: 'declare-count' | 'claim-muggins'; player: Player; points: number }) {
  const count = s.pendingCount
  const { player, points } = action
  if (!count || !Number.isInteger(points) || points < 0 || points > 29) return false
  const kind = countEvent[count.source]
  let credited: number
  let claim: number | null = null
  let claimCredit = 0
  if (action.type === 'declare-count') {
    if (count.stage !== 'declare' || count.owner !== player) return false
    count.declared = points
    credited = points <= count.total ? Math.min(points, s.target - scoreOf(s, player)) : 0
    const won = award(s, player, credited, kind, `Declared ${points}`)
    if (!won && s.rules?.muggins) {
      count.stage = 'muggins'
      return true
    }
  } else {
    if (count.stage !== 'muggins' || player !== other(count.owner) || count.declared === null) return false
    // An excessive claim consumes the review: repeated guesses must not reveal the answer.
    credited = count.declared <= count.total ? count.declared : 0
    claim = points
    if (points > 0 && points <= count.total - credited) {
      claimCredit = Math.min(points, s.target - scoreOf(s, player))
      award(s, player, claimCredit, kind, `Muggins for ${points}`)
    } else {
      emit(s, 'info', player, 0, points ? 'Muggins claim too high' : 'Passed on muggins')
    }
  }
  if (count.declared !== null && count.declared > count.total) {
    emit(s, 'info', count.owner, 0, `Count of ${count.declared} was too high. No points.`)
  }
  const receipt = { owner: count.owner, source: count.source, declared: count.declared, credited, claim, claimCredit }
  if (s.show && (count.source === 'hand' || count.source === 'crib')) {
    // Older saves retained only the most recent receipt. Keep it when the next count finishes.
    const prior = s.show.steps[s.show.index - 1]
    const last = s.lastCount
    if (prior && !prior.receipt && last?.owner === prior.owner && last.source === (prior.isCrib ? 'crib' : 'hand'))
      prior.receipt = last
    s.show.steps[s.show.index].receipt = receipt
  }
  s.lastCount = receipt
  s.pendingCount = null
  if (s.phase !== 'game-over') {
    if (count.source === 'play') finishPlay(s, count.owner)
    if (count.source === 'go') {
      restartCount(s.peg, other(count.owner))
      resolveTurn(s)
    }
  }
  return true
}
