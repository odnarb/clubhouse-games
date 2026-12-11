import type { PokerPot, PokerSeatView, PokerView } from './poker'

export function pokerPotShares(pot: PokerPot) {
  const winners = pot.winnerIds.length
  return pot.winnerIds.map((id, index) => ({
    id,
    amount: Math.floor(pot.amount / winners) + Number(index < pot.amount % winners),
  }))
}

export interface TablePot extends PokerPot {
  /** Maximum contribution from one seat participating in this layer. */
  cap: number
}

/** Keep an uncalled raise at its seat until another player matches it. */
export function tablePots(game: Pick<PokerView, 'street' | 'seats' | 'pots'>): TablePot[] {
  const settled = game.street === 'finished'
  const funded = game.seats.map(s => s.contributed).sort((a, b) => b - a)
  const ceiling = (settled ? funded[0] : funded[1]) ?? 0
  const live = game.seats.filter(s => s.inHand && !s.folded)
  const caps = live.filter(s => (settled || s.stack === 0) && s.contributed > 0 && s.contributed < ceiling)
    .map(s => s.contributed)
  const levels = [...new Set([...caps, ceiling])].sort((a, b) => a - b)
  const bands: TablePot[] = []
  let lower = 0
  for (const cap of levels) {
    const amount = game.seats.reduce((sum, s) => sum + Math.max(0, Math.min(cap, s.contributed) - lower), 0)
    const prior = bands[bands.length - 1]
    if (prior && (live.length === 1 || live.every(s => s.contributed <= lower))) {
      prior.cap = cap
      prior.amount += amount
    } else {
      bands.push({ cap, amount, winnerIds: [] })
    }
    lower = cap
  }
  // The game authority owns both the payout amounts and the odd-chip order.
  return settled ? game.pots.map((pot, index) => ({ ...pot, cap: bands[index]?.cap ?? ceiling })) : bands
}

type Pocket = { seat: string; place: 'stack' | 'bet' } | { pot: number }
export type ChipTransfer = { from: Pocket; to: Pocket; amount: number; phase: 'wager' | 'sweep' | 'award' }

/** Each poll can include several seats acting, a street transition, and a payout. */
export function chipTransfers(before: PokerView | null, after: PokerView, pots = tablePots(after)): ChipTransfer[] {
  if (!before || after.handNumber < before.handNumber) return []
  const newHand = after.handNumber !== before.handNumber
  if (newHand && (after.handNumber !== before.handNumber + 1 || after.street !== 'preflop')) return []
  if (!newHand && before.street === 'finished') return []
  const movements: ChipTransfer[] = []
  const oldSeats = new Map<string, PokerSeatView>(before.seats.map(s => [s.id, s]))
  for (const seat of after.seats) {
    const old = newHand ? undefined : oldSeats.get(seat.id)
    if (!newHand && !old) continue
    const stack = { seat: seat.id, place: 'stack' } as const
    const bet = { seat: seat.id, place: 'bet' } as const
    const delta = seat.contributed - (old?.contributed ?? 0)
    if (delta > 0) movements.push({ from: stack, to: bet, amount: delta, phase: 'wager' })
    if (delta < 0) movements.push({ from: bet, to: stack, amount: -delta, phase: 'wager' })
    const alreadySwept = old ? old.contributed - old.bet : 0
    const swept = seat.contributed - seat.bet
    let lower = 0
    pots.forEach((pot, index) => {
      const amount = Math.min(swept, pot.cap) - Math.max(alreadySwept, lower)
      if (amount > 0) movements.push({ from: bet, to: { pot: index }, amount, phase: 'sweep' })
      lower = pot.cap
    })
  }
  if (after.street === 'finished') {
    pots.forEach((pot, index) => {
      for (const share of pokerPotShares(pot)) {
        if (share.amount > 0) movements.push({ from: { pot: index }, to: { seat: share.id, place: 'stack' }, amount: share.amount, phase: 'award' })
      }
    })
  }
  return movements
}
