import { chooseDiscard, choosePlay } from './ai'
import type { BotDifficulty } from './bot-difficulty'
import { createGame, gameReducer, nextHandAction, other, scoreOf, type GameAction, type GameState, type Player } from './engine'

export type SeatKind = 'human' | 'bot'
export type Seats = Record<Player, SeatKind>

export type AutoStep = { delay: number; action: GameAction }

/**
 * The next thing that happens without a human: a bot's move or an automatic phase change.
 * `autoShow` advances the show and the next deal too (tables where nobody needs to read it).
 */
export function nextAutoStep(state: GameState, seats: Seats, autoShow: boolean, difficulty: BotDifficulty = 'normal', competitive = !!state.rules): AutoStep | null {
  const count = state.pendingCount
  if (count) {
    const declaring = count.stage === 'declare'
    const player = declaring ? count.owner : other(count.owner)
    if (seats[player] !== 'bot') return null
    const declared = count.declared ?? 0
    let points = count.total - (declared <= count.total ? declared : 0)
    if (declaring && state.rules?.muggins && seats[other(player)] === 'human' && state.phase === 'show' && state.show) {
      // A practice opponent occasionally overlooks a scoring combination in a busy hand.
      const { items } = state.show.steps[state.show.index].score
      const missChance = { easy: 0.4, normal: 0.2, hard: 0.06, pro: 0 }
      if (items.length >= 3 && Math.random() < missChance[difficulty]) points -= items[items.length - 1].points
    }
    return { delay: 1200, action: { type: declaring ? 'declare-count' : 'claim-muggins', player, points } }
  }
  switch (state.phase) {
    case 'discard': {
      const seat = (['opp', 'you'] as Player[]).find((p) => seats[p] === 'bot' && !state.discarded[p])
      if (!seat) return null
      return {
        delay: 900 + Math.random() * 900,
        action: {
          type: 'discard',
          player: seat,
          cardIds: chooseDiscard(state.hands[seat], state.dealer === seat, difficulty).map((card) => card.id),
        },
      }
    }
    case 'cut':
      return { delay: 800, action: { type: 'cut', index: Math.floor(Math.random() * state.deck.length) } }
    case 'pegging': {
      if (state.peg.done) return { delay: 1700, action: { type: 'start-show' } }
      const seat = state.peg.turn
      if (seats[seat] !== 'bot') return null
      const card = choosePlay(
        state.peg.remaining[seat],
        state.peg.sequence.map((played) => played.card),
        state.peg.count,
        difficulty,
        {
          knownCards: [...state.hands[seat], ...state.peg.previous.map(play => play.card), ...(state.starter ? [state.starter] : [])],
          opponentOut: state.peg.goBy === other(seat) || !state.peg.remaining[other(seat)].length,
          pointsToWin: state.target - scoreOf(state, seat),
          opponentPointsToWin: state.target - scoreOf(state, other(seat)),
        },
      )
      return {
        delay: 1000 + Math.random() * 700,
        action: card ? { type: 'play', player: seat, cardId: card.id } : { type: 'go', player: seat },
      }
    }
    case 'show':
      if (!autoShow || !state.show) return null
      return {
        delay: 2600,
        action: state.show.index < 2 ? { type: 'show-next' } : nextHandAction(state, competitive),
      }
    default:
      return null
  }
}

/** Advance one bot decision at a time so the phone can yield between moves. */
export function* botGameSteps(state: GameState, difficulty: BotDifficulty, competitive: boolean) {
  const bots: Seats = { you: 'bot', opp: 'bot' }
  for (let i = 0; i < 8000 && state.phase !== 'game-over'; i++) {
    const step = nextAutoStep(state, bots, true, difficulty, competitive)
    if (!step) break
    state = gameReducer(state, step.action)
    yield state
  }
}

export function simulateGame(names: Record<Player, string>, target: number, initialGame?: GameState, difficulty: BotDifficulty = 'normal', competitive = !!initialGame?.rules) {
  let state = initialGame ?? createGame({ names, target, competitive })
  for (const next of botGameSteps(state, difficulty, competitive)) state = next
  return { state, winner: state.winner, scores: { you: scoreOf(state, 'you'), opp: scoreOf(state, 'opp') } }
}
