import { type CSSProperties, useLayoutEffect, useRef } from 'react'
import type { Card } from '../../game/cards'
import { PlayingCard } from '../cards'

export function CountCards({ cards, starter, label, className, playAt, fitReviewHeight = false }: {
  cards: Card[]
  /** Hand and crib displays include a separate starter. Pegging displays only the plays. */
  starter?: Card | null
  label: string
  className: string
  playAt?: (index: number) => { near: boolean; name: string }
  /** A landscape review has a fixed card row between the totals and the Ready control. */
  fitReviewHeight?: boolean
}) {
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = row.current
    if (!element) return
    // Card faces, pips and corner indices scale from the same length, including on older WebViews.
    let frame = 0
    const measure = () => {
      element.style.setProperty('--count-row-width', `${element.clientWidth}px`)
      if (fitReviewHeight) element.style.setProperty('--count-row-height', `${element.clientHeight}px`)
    }
    measure()
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    })
    observer.observe(element)
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [fitReviewHeight])

  const sequence = starter === undefined
  const spread = sequence ? { '--played-cards': cards.length, '--played-gaps': Math.max(cards.length - 1, 1) } as CSSProperties : undefined
  return <div ref={row} className={`${sequence ? 'fs-counted-plays' : 'fs-counted-hand'} ${className}`}
    style={spread} role="group" aria-label={label} data-hint-context data-fit-review={fitReviewHeight || undefined}>
    {cards.map((card, index) => {
      const play = playAt?.(index)
      return <PlayingCard key={card.id} card={card} width="var(--count-card-width)"
        className={play && (play.near ? 'is-near-play fs-drop-you' : 'fs-drop-opp')}
        description={play && `Played by ${play.name}.`} />
    })}
    {starter && <figure className="t121-count-starter">
      <PlayingCard card={starter} width="var(--count-card-width)" />
      <figcaption>Starter</figcaption>
    </figure>}
  </div>
}
