import { lastItem } from '../last-item'
import { DEAL_DURATION_MS } from '../../shared/deal-timing'
import type { PublicGame } from '../../shared/protocol'
import { other, type GameEvent, type Phase, type Player } from '../game/engine'

export type GameCue = 'shuffle' | 'deal' | 'flip' | 'peg' | 'turn' | 'win'
export type PlannedCue = { cue: GameCue; delay: number }
export type GameSoundSnapshot = {
  scope: string
  gameNo: number
  seat: Player | null
  phase: Phase | null
  hand: number
  starterId: string | null
  winner: Player | null
  actionKey: string | null
  events: readonly Pick<GameEvent, 'id' | 'kind' | 'points'>[]
}

export function turnActionKey(
  hand: number,
  phase: Phase | undefined,
  seat: Player | null,
  needsDiscard: boolean,
  needsPlay: boolean,
  lastEventId: number,
  count?: PublicGame['pendingCount'],
): string | null {
  if (!seat) return null
  if (count) {
    const actor = count.stage === 'declare' ? count.owner : other(count.owner)
    return seat === actor ? `${hand}:${count.stage}:${count.source}:${seat}:${lastEventId}` : null
  }
  if (phase === 'discard' && needsDiscard) return `${hand}:discard:${seat}`
  if (phase === 'pegging' && needsPlay) return `${hand}:play:${seat}:${lastEventId}`
  return null
}

/** A mounted historical snapshot is silent. Only observed live transitions sound. */
export function planGameSounds(previous: GameSoundSnapshot | null, next: GameSoundSnapshot): PlannedCue[] {
  if (!previous || previous.scope !== next.scope || previous.seat !== next.seat || !next.phase) return []
  const sameGame = previous.gameNo === next.gameNo
  if (isOlderSoundSnapshot(previous, next)) return []
  const freshDeal = next.phase === 'discard' && (
    !previous.phase || (!sameGame && next.gameNo > previous.gameNo) || next.hand > previous.hand
  )
  if (!sameGame && !freshDeal) return []
  if (freshDeal) return [
    { cue: 'shuffle', delay: 0 },
    ...(next.actionKey ? [{ cue: 'turn' as const, delay: DEAL_DURATION_MS }] : []),
  ]
  const events = next.events.filter(event => event.id > latestEventId(previous))
  const cues: PlannedCue[] = []
  if (!previous.starterId && next.starterId) cues.push({ cue: 'flip', delay: 0 })
  else if (events.some(event => event.kind === 'card')) cues.push({ cue: 'deal', delay: 0 })
  if (events.some(event => event.points > 0)) cues.push({ cue: 'peg', delay: cues.length ? 130 : 0 })
  if (next.phase === 'game-over' && previous.phase !== 'game-over' && next.seat && next.winner === next.seat) {
    cues.push({ cue: 'win', delay: cues.length ? 200 : 0 })
  } else if (next.actionKey && previous.actionKey !== next.actionKey) {
    cues.push({ cue: 'turn', delay: cues.length ? 300 : 0 })
  }
  return cues
}

export const latestEventId = (snapshot: GameSoundSnapshot) => lastItem(snapshot.events)?.id ?? -1

export function isOlderSoundSnapshot(previous: GameSoundSnapshot | null, next: GameSoundSnapshot): boolean {
  if (!previous || previous.scope !== next.scope || previous.seat !== next.seat) return false
  if (next.gameNo < previous.gameNo) return true
  return next.gameNo === previous.gameNo && (next.hand < previous.hand || latestEventId(next) < latestEventId(previous))
}

export function hasNewIncoming(previous: ReadonlySet<string> | null, next: readonly string[]): boolean {
  return previous !== null && next.some(id => !previous.has(id))
}
