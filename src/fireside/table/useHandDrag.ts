import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import type { Card } from '../../game/cards'

type Point = { x: number; y: number }
type Gesture = {
  pointerId: number
  id: string
  from: number
  start: Point
  slots: Point[]
  dragging: boolean
}
type CardPointer = PointerEvent<HTMLButtonElement>
const dragThreshold = 8

function position(gesture: Gesture, event: CardPointer) {
  const dx = event.clientX - gesture.start.x, dy = event.clientY - gesture.start.y
  const original = gesture.slots[gesture.from]
  const x = original.x + dx, y = original.y + dy
  let nearest = Infinity, to = gesture.from
  gesture.slots.forEach((slot, i) => {
    const distance = Math.hypot(slot.x - x, slot.y - y)
    if (distance < nearest) { nearest = distance; to = i }
  })
  return { id: gesture.id, dx, dy, to }
}

export function useHandDrag(cards: Card[], onMove: (id: string, to: number) => void, width: number, height: number) {
  const gesture = useRef<Gesture | null>(null)
  const blockClick = useRef(false)
  const [preview, setPreview] = useState<ReturnType<typeof position> | null>(null)
  const ids = cards.map(card => card.id).join(',')
  useLayoutEffect(() => {
    if (gesture.current) blockClick.current = true
    gesture.current = null
    setPreview(null)
  }, [ids, width, height])

  function start(event: CardPointer, id: string) {
    if (event.button !== 0 || !event.isPrimary) return
    blockClick.current = false
    const group = event.currentTarget.parentElement
    if (cards.length < 2 || !group) return
    const slots = Array.from(group.querySelectorAll('.fs-hand-card'), element => {
      const rect = element.getBoundingClientRect()
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    })
    gesture.current = { pointerId: event.pointerId, id, from: cards.findIndex(card => card.id === id),
      start: { x: event.clientX, y: event.clientY }, slots, dragging: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: CardPointer) {
    const active = gesture.current
    if (!active || active.pointerId !== event.pointerId) return
    const next = position(active, event)
    if (!active.dragging && Math.hypot(next.dx, next.dy) < dragThreshold) return
    active.dragging = true
    blockClick.current = true
    setPreview(next)
  }

  function finish(event: CardPointer, cancel: boolean) {
    const active = gesture.current
    if (!active || active.pointerId !== event.pointerId) return
    gesture.current = null
    setPreview(null)
    const next = position(active, event)
    const dragged = active.dragging || Math.hypot(next.dx, next.dy) >= dragThreshold
    if (cancel || dragged) blockClick.current = true
    if (cancel || !dragged) return
    const fan = event.currentTarget.parentElement!.getBoundingClientRect()
    if (event.clientX >= fan.left - 16 && event.clientX <= fan.right + 16 &&
        event.clientY >= fan.top - 24 && event.clientY <= fan.bottom + 16) onMove(active.id, next.to)
  }

  return { start, move, finish, preview, blockClick }
}
