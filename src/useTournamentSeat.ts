import { useEffect, useMemo } from 'react'
import type { TournamentSeat } from '../shared/protocol'

/** Remember actual visits so Back works even if the same seat is returned again after a reload. */
export function tournamentSeatVisits(scope: string) {
  const key = `table121.tournamentSeats:${scope}`
  let visited = new Set<string>()
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    if (Array.isArray(saved)) visited = new Set(saved.filter((id): id is string => typeof id === 'string'))
  } catch { /* Session storage is optional. */ }

  return (seats: readonly TournamentSeat[] | null, currentTable: string | null) => {
    const activeIds = seats && new Set(seats.map(seat => seat.tableId))
    let changed = false
    if (activeIds) {
      for (const id of visited) {
        if (id !== currentTable && !activeIds.has(id)) {
          visited.delete(id)
          changed = true
        }
      }
    }
    const next = currentTable ? undefined : seats?.find(seat => !visited.has(seat.tableId))
    const entered = currentTable ?? next?.tableId
    if (entered && !visited.has(entered)) {
      visited.add(entered)
      changed = true
    }
    if (changed) {
      try { sessionStorage.setItem(key, JSON.stringify([...visited])) } catch { /* Use memory. */ }
    }
    return next
  }
}

export function useTournamentSeat(scope: string | null, seats: readonly TournamentSeat[] | null,
  currentTable: string | null, onEnter: (seat: TournamentSeat) => void) {
  const visit = useMemo(() => scope ? tournamentSeatVisits(scope) : null, [scope])
  useEffect(() => {
    const seat = visit?.(seats, currentTable)
    if (seat) onEnter(seat)
  }, [visit, seats, currentTable, onEnter])
}
