import { useLayoutEffect, useState } from 'react'
import type { Card } from '../../game/cards'
import { sounds } from '../audio'
import { moveHandCard, orderedHand, restorePositions, savedPositions } from './hand-order'

export function useHandOrder(scope: string | null, deal: string, cards: Card[]) {
  const key = scope && 'table121.hand-order:' + scope
  const restore = () => {
    let raw: string | null = null
    try { if (key) raw = sessionStorage.getItem(key) } catch { /* Storage is optional. */ }
    return { key, deal, ids: restorePositions(raw, deal, cards) }
  }
  const [record, setRecord] = useState(restore)
  if (record.key !== key || record.deal !== deal) setRecord(restore())
  const ordered = orderedHand(cards, record.ids)
  const saved = record.ids.length && ordered.length ? savedPositions(ordered, deal) : null
  useLayoutEffect(() => {
    if (!key || !saved) return
    try { sessionStorage.setItem(key, saved) } catch { /* Keep the order in memory. */ }
  }, [key, saved])
  return {
    ordered,
    move: (id: string, to: number) => {
      const moved = moveHandCard(ordered, id, to)
      if (moved === ordered) return
      sounds.handleCard()
      setRecord({ key, deal, ids: moved.map(card => card.id) })
    },
  }
}
