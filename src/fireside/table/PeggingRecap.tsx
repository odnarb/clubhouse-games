import { useEffect, useRef, useState } from 'react'
import type { GameEvent, Player, Played } from '../../game/engine'
import { CardChip } from '../cards'
import { announcePlayEvents, latestPlay } from './play-recap'

export type Recap = { events: readonly GameEvent[]; sequence: readonly Played[]; names: Record<Player, string> }

export function PeggingRecap({ events, sequence, names }: Recap) {
  const play = latestPlay(events, sequence, names)
  const cursor = useRef(events[events.length - 1]?.id ?? -1)
  const recovering = useRef(false)
  const [announcement, setAnnouncement] = useState('')
  const you = names.you, opponent = names.opp
  useEffect(() => {
    const reset = () => { recovering.current = true; setAnnouncement('') }
    document.addEventListener('visibilitychange', reset)
    window.addEventListener('online', reset)
    window.addEventListener('table121:app-active', reset)
    return () => {
      document.removeEventListener('visibilitychange', reset)
      window.removeEventListener('online', reset)
      window.removeEventListener('table121:app-active', reset)
    }
  }, [])
  useEffect(() => {
    const last = events[events.length - 1]?.id ?? -1
    if (document.hidden || recovering.current) {
      cursor.current = Math.max(cursor.current, last)
      recovering.current = document.hidden
      return
    }
    if (last <= cursor.current) return
    const fresh = events.filter(e => e.id > cursor.current)
    cursor.current = last
    setAnnouncement(announcePlayEvents(fresh, { you, opp: opponent }))
  }, [events, you, opponent])
  return <>
    {play && <div className="fs-last-play"><span title={play.actor}>{play.actor}</span><CardChip card={play.card} />
      <span>Count {play.count}</span>{play.points > 0 && <strong>+{play.points}</strong>}</div>}
    <span className="sr-only" role="status" aria-atomic="true">{announcement}</span>
  </>
}
