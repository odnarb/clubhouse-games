import type { PokerPublicAction, PokerView } from '../../shared/poker'
import { lastItem } from '../last-item'

export type PokerTableCue = 'fold' | 'knock' | 'chips' | 'turn' | 'deal'
type SoundFrame = Pick<PokerView, 'actions' | 'actorId' | 'handNumber' | 'street'>

export function isOlderPokerSoundFrame(previous: SoundFrame | null, current: SoundFrame) {
  return !!previous && (current.handNumber < previous.handNumber || (current.handNumber === previous.handNumber &&
    (current.actions?.length ?? 0) < (previous.actions?.length ?? 0)))
}

function actionCue(action: PokerPublicAction): PokerTableCue {
  if (action.type === 'fold') return 'fold'
  if (action.type === 'check') return 'knock'
  return 'chips'
}

export function pokerSoundEvents(previous: SoundFrame | null, current: SoundFrame, playerId: string | null): PokerTableCue[] {
  const myTurn = Boolean(playerId && current.actorId === playerId && current.street !== 'finished')
  // Joining an existing hand must never replay its betting history.
  if (!previous) return myTurn ? ['turn'] : []
  if (isOlderPokerSoundFrame(previous, current)) return []
  if (current.handNumber !== previous.handNumber) return myTurn ? ['deal', 'turn'] : ['deal']
  const actions = current.actions ?? []
  const offset = previous.actions?.length ?? 0
  const fresh = actions.slice(offset)
  const own = fresh.find(action => action.playerId === playerId)
  const last = lastItem(fresh)
  const cues: PokerTableCue[] = []
  // Wi-Fi can deliver several decisions in one poll. Keep the player's action
  // and the final table action audible without playing a backlog of old turns.
  if (own) cues.push(actionCue(own))
  if (last && actionCue(last) !== cues[0]) cues.push(actionCue(last))
  if (current.street === 'finished' && previous.street !== 'finished' && lastItem(cues) !== 'chips') cues.push('chips')
  if (myTurn && (current.actorId !== previous.actorId || own)) cues.push('turn')
  return cues
}
