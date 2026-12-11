import type { PublicGame } from '../../../shared/protocol'
import { useEffect, useState } from 'react'
import type { Player } from '../../game/engine'
import { sounds } from '../audio'
import { countActor } from './ManualCountPanel'
import { observeTurnDeadline } from './turn-countdown'

export function awaitsTableAction(
  game: Pick<PublicGame, 'phase' | 'discarded' | 'pendingCount'>,
  player: Player,
  pegTurn: Player | null,
  needsShowConfirmation: boolean,
) {
  if (game.pendingCount) return countActor(game.pendingCount) === player
  if (game.phase === 'discard') return !game.discarded[player]
  if (game.phase === 'pegging') return pegTurn === player
  return game.phase === 'show' && needsShowConfirmation
}

function TurnCountdown({ deadline, duration, ring }: { deadline: number; duration: number; ring: boolean }) {
  const [remaining, setSeconds] = useState(() => Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))
  const seconds = Math.min(remaining, duration)
  useEffect(() => {
    const clock = observeTurnDeadline(deadline)
    let timer: number | undefined
    let foreground = true
    const update = (baseline: boolean) => {
      window.clearTimeout(timer)
      if (document.hidden || !foreground) return
      const tick = clock(Date.now(), baseline)
      setSeconds(tick.seconds)
      if (tick.expiredNow && ring) sounds.reminder()
      if (tick.nextTick !== null) timer = window.setTimeout(() => update(false), tick.nextTick)
    }
    const resync = () => update(true)
    const onNative = (event: Event) => { foreground = (event as CustomEvent<boolean>).detail; resync() }
    document.addEventListener('visibilitychange', resync)
    window.addEventListener('table121:app-active', onNative)
    resync()
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resync)
      window.removeEventListener('table121:app-active', onNative)
    }
  }, [deadline, ring])
  return <time className="fs-turn-clock" role="timer" dateTime={`PT${seconds}S`}
    aria-label={seconds ? `${seconds} seconds left` : 'Turn time elapsed'}>
    {seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : 'Time'}
  </time>
}

export function TurnName({ name, local, active, deadline, duration = 0, ring = false }: {
  name: string; local: boolean; active: boolean; deadline?: number; duration?: number; ring?: boolean
}) {
  const timed = active && duration > 0 && deadline !== undefined && Number.isFinite(deadline)
  return <b className="fs-turn-name"
    data-local={local || undefined}
    data-turn={active ? local ? 'local' : 'other' : undefined}
    data-hint-context={active && local ? '' : undefined}
    title={active && !local ? `${name}’s turn` : name}>
    <i className="fs-turn-player">{active && local && !timed ? 'Your turn' : name}</i>
    {active && (!local || timed) && <span className="sr-only">{local ? ', your turn' : '’s turn'}</span>}
    {timed && <TurnCountdown key={deadline} deadline={deadline} duration={duration} ring={ring && local} />}
  </b>
}
