import { other, type GameState, type Player } from '../src/game/engine'
import { DEAL_DURATION_MS } from './deal-timing'

export function turnDecisionKey(game: GameState | null, seat: Player, acknowledged: readonly Player[]) {
  if (!game || game.phase === 'game-over') return null
  const count = game.pendingCount
  if (count) {
    const actor = count.stage === 'declare' ? count.owner : other(count.owner)
    return seat === actor ? `${game.hand}:${count.stage}:${count.source}:${game.nextEventId}` : null
  }
  if (game.phase === 'discard' && !game.discarded[seat]) return `${game.hand}:discard`
  if (game.phase === 'pegging' && !game.peg.done && game.peg.turn === seat && game.peg.remaining[seat].length)
    return `${game.hand}:play:${game.nextEventId}`
  if (game.phase === 'show' && game.show && !acknowledged.includes(seat))
    return `${game.hand}:show:${game.show.index}`
  return null
}

/** A deadline belongs to a particular decision. The other seat's simultaneous discard or
 * acknowledgement, a refreshed snapshot, and time spent away do not extend it. */
export function nextTurnDeadlines(
  previous: GameState | null,
  next: GameState | null,
  deadlines: Partial<Record<Player, number>> | undefined,
  seconds: number,
  now: number,
  previousAcknowledged: readonly Player[] = [],
  nextAcknowledged: readonly Player[] = [],
) {
  const result: Partial<Record<Player, number>> = {}
  if (!seconds || !next) return result
  const freshDeal = next.phase === 'discard' && (!previous || next.hand !== previous.hand)
  const newDeadline = now + seconds * 1000 + (freshDeal ? DEAL_DURATION_MS : 0)
  for (const seat of ['you', 'opp'] as const) {
    const key = turnDecisionKey(next, seat, nextAcknowledged)
    if (!key) continue
    const last = deadlines?.[seat]
    result[seat] = last !== undefined && key === turnDecisionKey(previous, seat, previousAcknowledged)
      ? last : newDeadline
  }
  return result
}
