import type { PokerAction, PokerPlayer, PokerSeatView, PokerView } from './poker'

export type PokerBotStyle = 'careful' | 'bullish' | 'measured' | 'risk-taker' | 'trapper'

export const POKER_BOT_PROFILES = {
  careful: {
    label: 'Careful', description: 'Waits for value, folds marginal calls and keeps bets small.',
    callMargin: -.04, valueEdge: .46, raiseChance: .53, bluffChance: .01, potFraction: .42, samples: 24,
  },
  bullish: {
    label: 'Bullish', description: 'Opens more pots and puts pressure on opponents with larger bets.',
    callMargin: .055, valueEdge: .24, raiseChance: .78, bluffChance: .12, potFraction: .8, samples: 18,
  },
  measured: {
    label: 'Measured', description: 'Weighs the price of a call and usually bets about half the pot.',
    callMargin: .015, valueEdge: .35, raiseChance: .61, bluffChance: .04, potFraction: .55, samples: 24,
  },
  'risk-taker': {
    label: 'Risk-taker', description: 'Plays a wider range and sometimes moves all in with a short stack or a strong hand.',
    callMargin: .075, valueEdge: .21, raiseChance: .7, bluffChance: .09, potFraction: 1, samples: 18,
  },
  trapper: {
    label: 'Trapper', description: 'Often checks or calls early, then looks for a bigger raise on the turn or river.',
    callMargin: .025, valueEdge: .41, raiseChance: .32, bluffChance: .025, potFraction: .78, samples: 24,
  },
} as const

const mix: readonly PokerBotStyle[] = ['careful', 'bullish', 'measured', 'risk-taker', 'trapper']

/** Keep returning bots' styles and fill open roles, including on pre-style saves. */
export function assignPokerBotStyles(players: readonly PokerPlayer[]) {
  const styles = new Map<string, PokerBotStyle>()
  const used = new Set<PokerBotStyle>()
  for (const player of players) {
    const style = player.botStyle
    if (!player.bot || !style || !mix.includes(style)) continue
    if (style === 'risk-taker' && used.has(style)) continue
    styles.set(player.id, style)
    used.add(style)
  }
  for (const player of players) {
    if (!player.bot || styles.has(player.id)) continue
    const style = mix.find(candidate => !used.has(candidate)) ?? 'measured'
    styles.set(player.id, style)
    used.add(style)
  }
  return styles
}

/** Strength is estimated from this seat's cards and the public board; roll is uniform in [0, 1). */
export function choosePokerBotAction(view: PokerView, seat: PokerSeatView, equity: number, roll: number, bigBlind: number): PokerAction {
  const legal = view.legal!
  const style = seat.botStyle ?? 'measured'
  const profile = POKER_BOT_PROFILES[style]
  const potAfterCall = view.pot + legal.toCall
  const odds = legal.toCall / Math.max(1, potAfterCall)
  const liveSeats = view.seats.filter(player => player.inHand && !player.folded).length
  const fairShare = 1 / liveSeats
  const valueThreshold = fairShare + (1 - fairShare) * profile.valueEdge
  if (legal.toCall && equity + profile.callMargin < odds) return { type: 'fold' }
  if (legal.canRaise) {
    const short = seat.stack <= Math.max(12 * bigBlind, 1.2 * potAfterCall)
    const shove = short ? equity >= fairShare + .03 : equity >= .85 && potAfterCall >= seat.stack * .22
    if (style === 'risk-taker' && shove && roll < (short ? .4 : .21)) {
      return { type: 'raise', to: legal.maxRaiseTo }
    }
    const lateTrap = style === 'trapper' && (view.street === 'turn' || view.street === 'river')
    const valueRaise = equity >= valueThreshold && roll < (lateTrap ? .76 : profile.raiseChance)
    const bluff = !legal.toCall && roll < profile.bluffChance / Math.max(1, liveSeats - 1)
    if (valueRaise || bluff) {
      const target = view.currentBet + Math.round(potAfterCall * profile.potFraction)
      return { type: 'raise', to: Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, target)) }
    }
  }
  return legal.toCall ? { type: 'call' } : { type: 'check' }
}
