import { cardName, type Card } from '../../game/cards'
import type { Phase, Player } from '../../game/engine'

export function tableStatus({ phase, seat, names, dealer, discarded, chosen, turn, count, winner }: {
  phase: Phase
  seat: Player | null
  names: Record<Player, string>
  dealer: Player
  discarded: Record<Player, boolean>
  chosen: Card[]
  turn: Player | null
  count: number
  winner: Player | null
}): string {
  switch (phase) {
    case 'discard': {
      if (seat && !discarded[seat]) {
        const crib = dealer === seat ? 'your crib' : `${names[dealer]}’s crib`
        if (chosen.length === 2) return `${chosen.map(cardName).join(' and ')} for ${crib}.`
        return `Choose ${chosen.length === 1 ? '1 more' : '2 cards'} for ${crib}.`
      }
      if (!discarded.you && !discarded.opp) return 'Both players are discarding.'
      if (discarded.you && discarded.opp) return 'The crib is ready.'
      return `${names[discarded.you ? 'opp' : 'you']} is discarding.`
    }
    case 'cut': return 'Turning the starter…'
    case 'pegging':
      if (!turn) return 'Counting hands…'
      if (turn !== seat) return `${names[turn]} to play.`
      return count === 0 ? 'Lead a card.' : 'Play up to 31.'
    case 'show': return 'Counting hands'
    case 'game-over': return winner === seat && seat ? 'You win' : winner ? `${names[winner]} wins` : 'Game over'
  }
}
