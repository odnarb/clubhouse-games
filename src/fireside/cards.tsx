import type { CSSProperties } from 'react'
import { cardName, isRed, rankLabel, type Card, type Suit } from '../game/cards'
import courtAtlas from '../assets/fireside/court-atlas-v1.png'

export function SuitIcon({ suit, className, style }: { suit: Suit; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" fill="currentColor" className={className} style={style} aria-hidden>
      {suit === 'H' && (
        <path d="M50 90C24 70 6 53 6 32 6 17 17 6 31 6c8.5 0 15 4.5 19 11.5C54 10.5 60.5 6 69 6c14 0 25 11 25 26 0 21-18 38-44 58Z" />
      )}
      {suit === 'D' && <path d="M50 4C60 22 74 37 90 50 74 63 60 78 50 96 40 78 26 63 10 50 26 37 40 22 50 4Z" />}
      {suit === 'S' && (
        <path d="M50 5C39 24 8 37 8 59c0 13 10 22 22 22 7.5 0 13.5-3.5 17-9-1 9.5-5 16.5-13 23h32c-8-6.5-12-13.5-13-23 3.5 5.5 9.5 9 17 9 12 0 22-9 22-22C92 37 61 24 50 5Z" />
      )}
      {suit === 'C' && (
        <>
          <circle cx="50" cy="28" r="19" />
          <circle cx="28" cy="57" r="19" />
          <circle cx="72" cy="57" r="19" />
          <circle cx="50" cy="50" r="10" />
          <path d="M44 52h12c0 20 4 33 12 43H32c8-10 12-23 12-43Z" />
        </>
      )}
    </svg>
  )
}

/** Pip positions as [x%, y%]; pips below the middle are drawn upside down, as on real cards. */
const PIPS: Record<number, [number, number][]> = {
  2: [[50, 22], [50, 78]],
  3: [[50, 22], [50, 50], [50, 78]],
  4: [[33, 22], [67, 22], [33, 78], [67, 78]],
  5: [[33, 22], [67, 22], [50, 50], [33, 78], [67, 78]],
  6: [[33, 22], [67, 22], [33, 50], [67, 50], [33, 78], [67, 78]],
  7: [[33, 22], [67, 22], [50, 36], [33, 50], [67, 50], [33, 78], [67, 78]],
  8: [[33, 22], [67, 22], [50, 36], [33, 50], [67, 50], [50, 64], [33, 78], [67, 78]],
  9: [[33, 22], [67, 22], [33, 41], [67, 41], [50, 50], [33, 59], [67, 59], [33, 78], [67, 78]],
  10: [[33, 22], [67, 22], [50, 31], [33, 41], [67, 41], [33, 59], [67, 59], [50, 69], [33, 78], [67, 78]],
}

type PlayingCardProps = {
  card?: Card | null
  width: number | string
  faceDown?: boolean
  selected?: boolean
  className?: string
  description?: string
  style?: CSSProperties
}

export function PlayingCard({ card, width, faceDown = false, selected = false, className = '', description, style }: PlayingCardProps) {
  const size: CSSProperties = {
    width,
    height: typeof width === 'number' ? Math.round(width * 1.4) : `calc(${width} * 1.4)`,
    fontSize: typeof width === 'number' ? width / 6.2 : `calc(${width} / 6.2)`,
    ...style,
  }
  if (!card || faceDown) return <div aria-hidden className={`fs-card fs-card-back ${className}`} style={size} />

  return (
    <div
      role="img"
      aria-label={cardName(card)}
      aria-description={description}
      className={`fs-card fs-card-face ${isRed(card.suit) ? 'is-red' : ''} ${selected ? 'is-selected' : ''} ${className}`}
      style={size}
    >
      <CardIndex card={card} />
      <CardIndex card={card} flipped />
      {card.rank === 1 ? (
        <SuitIcon suit={card.suit} className="fs-card-ace" />
      ) : card.rank > 10 ? (
        <div aria-hidden className="fs-card-court-art" style={{
          backgroundImage: `url(${courtAtlas})`,
          backgroundPosition: `${(card.rank - 11) * 50}% ${(['S', 'H', 'C', 'D'].indexOf(card.suit) * 100) / 3}%`,
        }} />
      ) : (
        PIPS[card.rank].map(([x, y], i) => (
          <SuitIcon
            key={i}
            suit={card.suit}
            className="fs-card-pip"
            style={{ left: `${x}%`, top: `${y}%`, transform: `translate(-50%, -50%)${y > 50 ? ' rotate(180deg)' : ''}` }}
          />
        ))
      )}
    </div>
  )
}

function CardIndex({ card, flipped = false }: { card: Card; flipped?: boolean }) {
  return (
    <div className={`fs-card-index ${flipped ? 'is-flipped' : ''}`}>
      <span className={`fs-card-rank ${card.rank === 10 ? 'is-ten' : ''}`}>{rankLabel(card.rank)}</span>
      <SuitIcon suit={card.suit} />
    </div>
  )
}

/** Compact inline card, e.g. "7♥", for score breakdowns. */
export function CardChip({ card }: { card: Card }) {
  return (
    <span
      role="img" aria-label={cardName(card)}
      className={`fs-card-chip inline-flex items-center font-garamond text-[15px] font-bold leading-none ${isRed(card.suit) ? 'is-red text-[#ec8a74]' : 'text-ivory'}`}
    >
      {rankLabel(card.rank)}
      <SuitIcon suit={card.suit} className="ml-[1px] h-[0.72em] w-[0.72em]" />
    </span>
  )
}
