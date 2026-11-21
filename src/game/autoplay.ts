import { chooseDiscard, choosePlay } from './ai'
import { newDeck, shuffle } from './cards'
import { createGame, gameReducer, scoreOf, type GameAction, type GameState, type Player } from './engine'

export type SeatKind = 'human' | 'bot'
export type Seats = Record<Player, SeatKind>

export type AutoStep = { delay: number; action: GameAction }

/**
 * The next thing that happens without a human: a bot's move or an automatic phase change.
 * `autoShow` advances the show and the next deal too (tables where nobody needs to read it).
 */
export function nextAutoStep(state: GameState, seats: Seats, autoShow: boolean): AutoStep | null {
  switch (state.phase) {
    case 'discard': {
      const seat = (['opp', 'you'] as Player[]).find((p) => seats[p] === 'bot' && !state.discarded[p])
      if (!seat) return null
      return {
        delay: 900 + Math.random() * 900,
        action: {
          type: 'discard',
          player: seat,
          cardIds: chooseDiscard(state.hands[seat], state.dealer === seat).map((card) => card.id),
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
        action: state.show.index < 2 ? { type: 'show-next' } : { type: 'next-hand', deck: shuffle(newDeck()) },
      }
    default:
      return null
  }
}

/** Plays a whole bot-versus-bot game instantly. */
export function simulateGame(names: Record<Player, string>, target: number) {
  let state = createGame({ names, target })
  const bots: Seats = { you: 'bot', opp: 'bot' }
  for (let i = 0; i < 8000 && state.phase !== 'game-over'; i++) {
    const step = nextAutoStep(state, bots, true)
    if (!step) break
    state = gameReducer(state, step.action)
  }
  return { state, winner: state.winner, scores: { you: scoreOf(state, 'you'), opp: scoreOf(state, 'opp') } }
}
