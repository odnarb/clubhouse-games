import { useEffect, useRef, useState } from 'react'
import type { Me, TableSnapshot } from '../../shared/protocol'
import { sounds } from '../fireside/audio'

/** The server sends this event only to the seat that still has the same decision. */
export function TablePingNotice({ table, me }: { table: TableSnapshot; me: Me }) {
  const ping = table.lastPing
  const [visible, setVisible] = useState('')
  const heard = useRef('')
  useEffect(() => {
    setVisible('')
    if (!ping || !table.seat || ping.to !== table.seat || document.hidden) return
    const key = table.id + '/' + ping.id
    const storageKey = 'table121.lastPing.' + me.member.id
    try {
      if (sessionStorage.getItem(storageKey) === key) heard.current = key
    } catch { /* This session still deduplicates without browser storage. */ }
    if (heard.current !== key) {
      heard.current = key
      try { sessionStorage.setItem(storageKey, key) } catch { /* The ref retains it on this visit. */ }
      if (me.settings.sound) sounds.turn()
    }
    setVisible(key)
    const timer = window.setTimeout(() => setVisible(''), 6000)
    return () => window.clearTimeout(timer)
  }, [table.id, table.seat, ping?.id, me.member.id, me.settings.sound])
  if (!ping || visible !== table.id + '/' + ping.id) return null
  return <div className="fs-ping-notice" role="status">{table.players[ping.from]?.displayName ?? 'Your opponent'} sent a turn reminder.</div>
}
