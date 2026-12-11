import {
  advancePokerBot, nextPokerHand, pokerView, POKER_BUY_IN, standPokerHand,
  type PokerGame, type PokerView,
} from './poker'

export const PRACTICE_PLAYER_ID = 'practice-you'
const HOUSE_SEAT_ID = 'practice-house'
export type PracticePoker = PokerGame & { watching?: { stack: number | null; seatRequested: boolean } }

// Capture the final stack once. It can still change through an all-in payout
// or the return of an unmatched wager after the player has stood up.
function saveSettledStack(game: PracticePoker): PracticePoker {
  const watching = game.watching
  if (!watching || watching.stack !== null || game.street !== 'finished') return game
  const seat = game.seats.find(s => s.id === PRACTICE_PLAYER_ID)
  if (!seat) throw new Error('Your original seat is missing from this hand.')
  return { ...game, watching: { ...watching, stack: seat.stack } }
}

export function standPractice(game: PracticePoker): PracticePoker {
  if (game.watching) return game
  return saveSettledStack({
    ...standPokerHand(game, PRACTICE_PLAYER_ID),
    watching: { stack: null, seatRequested: false },
  })
}

export function sitPractice(game: PracticePoker): PracticePoker {
  if (!game.watching || game.watching.seatRequested) return game
  return { ...game, watching: { ...game.watching, seatRequested: true } }
}

export function stepPracticeBot(game: PracticePoker): PracticePoker {
  return saveSettledStack(advancePokerBot(game))
}

export function viewPractice(game: PracticePoker): PokerView {
  return pokerView(game, game.watching ? null : PRACTICE_PLAYER_ID)
}

export function nextPracticeHand(game: PracticePoker): PracticePoker {
  if (!game.watching) return nextPokerHand(game)
  const watching = saveSettledStack(game).watching!
  if (watching.stack === null || game.street !== 'finished') throw new Error('Finish the hand before dealing.')
  const lineup = game.seats.map(seat => {
    if (seat.id !== PRACTICE_PLAYER_ID && seat.id !== HOUSE_SEAT_ID) return seat
    if (watching.seatRequested) {
      return { id: PRACTICE_PLAYER_ID, name: 'You', stack: watching.stack || POKER_BUY_IN, bot: false }
    }
    // The substitute's wins and losses only belong to the house.
    if (seat.id === PRACTICE_PLAYER_ID) return { id: HOUSE_SEAT_ID, name: 'House player', stack: POKER_BUY_IN, bot: true }
    return seat
  })
  const next = nextPokerHand(game, lineup)
  return watching.seatRequested ? next : { ...next, watching }
}
