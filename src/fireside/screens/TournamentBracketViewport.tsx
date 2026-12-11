import { useRef, type ReactNode } from 'react'

export function TournamentBracketViewport({ children }: { children: ReactNode }) {
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null)
  return (
    <div data-swipe-ignore className="fs-tourney-bracket fs-bracket-viewport" role="region" aria-label="Tournament bracket by round" tabIndex={0}
      onPointerDown={event => {
        if (event.pointerType !== 'mouse' || event.button !== 0 || (event.target as Element).closest('button, a')) return
        const viewport = event.currentTarget
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop }
        viewport.setPointerCapture(event.pointerId)
      }}
      onPointerMove={event => {
        const start = drag.current
        if (!start || start.id !== event.pointerId) return
        event.currentTarget.scrollTo(start.left + start.x - event.clientX, start.top + start.y - event.clientY)
      }}
      onLostPointerCapture={() => { drag.current = null }}
    >
      <div className="fs-bracket-canvas">{children}</div>
    </div>
  )
}
