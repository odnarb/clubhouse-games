import { useEffect, useRef, useState, type CSSProperties } from 'react'
import cabin from '../../assets/fireside/cabin.webp'
import { cardName, type Card } from '../../game/cards'
import { scoreOf, type GameState, type PegPair, type Player } from '../../game/engine'
import { ME_ID, type Table, type World } from '../../online/world'
import { Board } from '../Board'
import { PlayingCard } from '../cards'
import { Flourish, IconChevronLeft, IconEye, IconEyeOff, IconSliders, PegGlyph, StatusIcons } from '../icons'
import { Avatar } from '../ui'

export type Toast = { id: number; who: string | null; text: string; points: number }
export type Bubble = { id: number; seat: Player; text: string }
export type Sizes = { board: number; handCard: number; hand: number; pileCard: number; slotCard: number }

const START: Record<Player, PegPair> = { you: { a: 0, b: -1 }, opp: { a: 0, b: -1 } }

export function StatusBar() {
  return (
    <div className="flex h-[47px] shrink-0 items-center justify-between px-[30px] pt-1 font-sans text-[15px] font-semibold text-ivory">
      <span>9:41</span>
      <StatusIcons />
    </div>
  )
}

/** Score that counts up to its new value. */
export function Score({ value, className = '' }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value)
  const current = useRef(value)
  useEffect(() => {
    const begin = current.current
    const delta = value - begin
    if (!delta) return
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / 600)
      const next = Math.round(begin + delta * (1 - (1 - t) ** 3))
      current.current = next
      setShown(next)
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value])
  return (
    <span className={`fs-gilt font-garamond text-[36px] font-bold leading-none ${className}`} aria-label={`${value} points`}>
      {shown}
    </span>
  )
}

function DealerChip() {
  return (
    <span className="fs-caps rounded-full border border-[rgb(241_211_139/0.5)] px-1.5 py-[2px] text-[7.5px] leading-none text-brass-hi">
      Dealer
    </span>
  )
}

function MiniHand({ count }: { count: number }) {
  return (
    <span className="flex items-end" aria-label={`${count} cards in hand`}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="fs-card fs-card-back -ml-[5px] first:ml-0"
          style={{ width: 11, height: 16, fontSize: 2.2, rotate: `${(i - (count - 1) / 2) * 7}deg` }}
        />
      ))}
    </span>
  )
}

export function cardsHeld(game: GameState, seat: Player) {
  if (game.phase === 'discard') return game.hands[seat].length
  if (game.phase === 'cut') return 4
  if (game.phase === 'pegging') return game.peg.remaining[seat].length
  return 0
}

export function GameHeader({
  world,
  table,
  game,
  thinking,
  turn,
  bubble,
}: {
  world: World
  table: Table
  game: GameState | null
  thinking: Player | null
  /** Whose move the table is waiting on; marked with a brass peg. */
  turn: Player | null
  bubble: Bubble | null
}) {
  const top = table.seats.opp ? world.people[table.seats.opp] : undefined
  const bottomId = table.seats.you
  const bottomName = bottomId === ME_ID ? 'You' : bottomId ? world.people[bottomId]?.first : 'Open seat'
  const dealer = game?.dealer
  return (
    <div className="fs-game-header relative flex h-[78px] items-center px-4">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Avatar person={top} size={44} presence={top ? 'online' : null} thinking={thinking === 'opp'} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {turn === 'opp' && <PegGlyph className="fs-fade h-[15px] w-auto shrink-0 text-brass-hi" />}
            <span title={top?.name ?? 'Open seat'} className={`truncate text-[19px] font-semibold leading-none ${turn === 'opp' ? 'text-brass-hi' : ''}`}>
              {top?.first ?? 'Open seat'}
            </span>
            {dealer === 'opp' && <DealerChip />}
          </div>
          <div className="mt-1 flex items-center gap-2.5">
            <Score value={game ? scoreOf(game, 'opp') : 0} />
            {game && <MiniHand count={cardsHeld(game, 'opp')} />}
            {top && <span className="text-[11px] italic text-ivory/75">Bot</span>}
          </div>
        </div>
      </div>
      <Flourish className="fs-header-flourish mx-1 h-3 w-9 shrink-0 text-brass/70" />
      <span className="mx-1 h-11 w-px shrink-0 bg-gradient-to-b from-transparent via-[rgb(241_211_139/0.45)] to-transparent" />
      <div className="flex w-[104px] shrink-0 flex-col items-center">
        <div className="flex items-center gap-1.5">
          {turn === 'you' && <PegGlyph className="fs-fade h-[15px] w-auto shrink-0 text-brass-hi" />}
          <span className={`truncate text-[19px] font-semibold leading-none ${turn === 'you' ? 'text-brass-hi' : ''}`}>
            {bottomName}
          </span>
          {dealer === 'you' && <DealerChip />}
        </div>
        <Score value={game ? scoreOf(game, 'you') : 0} className="mt-1" />
      </div>
      {bubble && (
        <div key={bubble.id} className={`fs-bubble top-[78px] ${bubble.seat === 'you' ? 'is-right right-[56px]' : 'left-[58px]'}`}>
          {bubble.text}
        </div>
      )}
    </div>
  )
}

export function BoardScene({
  table,
  game,
  height,
  quiet = false,
  onBack,
  onMenu,
}: {
  table: Table
  game: GameState | null
  height: number
  /** Hides the table chip while a speech bubble is showing over it. */
  quiet?: boolean
  onBack: () => void
  onMenu: () => void
}) {
  return (
    <section className="fs-board-scene" style={height ? { height } : undefined} aria-label="Cribbage board">
      <img src={cabin} alt="" className="fs-board-backdrop" draggable={false} />
      <div className="fs-board-shade" />
      <Board pegs={game?.pegs ?? START} target={table.target} />
      <div className="fs-firelight" />
      <button type="button" className="fs-orb absolute left-3 top-3 z-10" onClick={onBack} aria-label="Back">
        <IconChevronLeft className="size-5" />
      </button>
      <div
        className={`fs-table-name absolute left-1/2 top-3.5 z-10 flex max-w-[60%] -translate-x-1/2 items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 ring-1 ring-[rgb(241_211_139/0.3)] backdrop-blur-sm transition-opacity duration-300 ${quiet ? 'opacity-0' : ''}`}
      >
        <span className="truncate text-[14px] font-semibold leading-none">{table.name}</span>
        <span className="h-3 w-px shrink-0 bg-ivory/25" />
        <span
          className="fs-caps flex shrink-0 items-center gap-1 text-[9px] text-ivory/75"
          aria-label={table.spectators ? `${table.watchers} watching` : 'Spectators off'}
        >
          {table.spectators ? <IconEye className="size-3.5" /> : <IconEyeOff className="size-3.5" />}
          {table.spectators ? table.watchers : 'Off'}
        </span>
      </div>
      <button type="button" className="fs-orb absolute right-3 top-3 z-10" onClick={onMenu} aria-label="Table menu">
        <IconSliders className="size-5" />
      </button>
    </section>
  )
}

const tilt = (card: Card) => ((card.rank * 7 + 'SHDC'.indexOf(card.suit) * 5) % 9) - 4

export function PlayZone({ game, sizes, width }: { game: GameState; sizes: Sizes; width: number }) {
  const peg = game.peg
  const live = peg.sequence.length > 0
  const shown = live ? peg.sequence : peg.previous
  const stale = !live && shown.length > 0
  const counting = game.phase === 'pegging' || game.phase === 'show' || game.phase === 'game-over'
  const slot = sizes.slotCard
  // Reserve label width independently from the smaller landscape cards.
  const slotWidth = Math.max(slot, 52)
  const pileWidth = width - 32 - 58 - (slotWidth * 2 + 10) - 12
  const offset = shown.length > 1 ? Math.min(26, (pileWidth - sizes.pileCard) / (shown.length - 1)) : 0
  const cribOwner = game.names[game.dealer]

  return (
    <div className="fs-play-zone flex shrink-0 items-start gap-3 px-4 pt-4">
      <div className="relative flex-1" style={{ height: Math.round(sizes.pileCard * 1.4) + 20 }}>
        <div className="absolute left-0 top-2 flex flex-col items-center gap-1.5">
          <div className="relative">
            <svg viewBox="0 0 56 56" className="fs-count-ring" aria-hidden>
              <circle className="track" cx="28" cy="28" r="26" />
              <circle className="fill" cx="28" cy="28" r="26" strokeDasharray={`${(Math.min(peg.count, 31) / 31) * 163.4} 163.4`} />
            </svg>
            <div
              key={`${peg.count}-${shown.length}`}
              className={`fs-medallion ${live ? 'fs-bump' : ''}`}
              aria-label={counting ? `Count ${peg.count} of 31` : 'No count yet'}
            >
              {counting ? peg.count : '·'}
            </div>
          </div>
          <span className="fs-label">Count</span>
        </div>
        <div className="absolute inset-y-0 left-[58px] right-0">
          {shown.map((played, i) => {
            const r = tilt(played.card)
            return (
              <PlayingCard
                key={played.card.id}
                card={played.card}
                width={sizes.pileCard}
                className={`absolute ${stale ? '' : played.by === 'you' ? 'fs-drop-you' : 'fs-drop-opp'}`}
                style={
                  {
                    left: i * offset,
                    top: played.by === 'opp' ? 0 : 12,
                    transform: `translateY(0px) rotate(${r}deg)`,
                    opacity: stale ? 0.38 : 1,
                    transition: 'opacity 300ms ease',
                    '--r': `${r}deg`,
                  } as CSSProperties
                }
              />
            )
          })}
          {!shown.length && (
            <div
              className="fs-slot absolute left-0 top-[6px] grid place-items-center"
              style={{ width: sizes.pileCard, height: Math.round(sizes.pileCard * 1.4) }}
            >
              <span className="fs-label text-center leading-relaxed">
                The
                <br />
                play
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-2.5">
        <div className="flex flex-col items-center gap-1.5" style={{ width: slotWidth }}>
          <div className="relative" style={{ width: slot, height: Math.round(slot * 1.4) }}>
            <PlayingCard faceDown width={slot} className="absolute left-[3px] top-[3px]" />
            <PlayingCard faceDown width={slot} className="absolute left-[1.5px] top-[1.5px]" />
            {game.starter ? (
              <PlayingCard key={game.starter.id} card={game.starter} width={slot} className="fs-flip-in absolute left-0 top-0" />
            ) : (
              <PlayingCard faceDown width={slot} className="absolute left-0 top-0" />
            )}
          </div>
          <span className="fs-label">Starter</span>
        </div>
        <div className="flex flex-col items-center gap-1" style={{ width: slotWidth }}>
          <div className="relative" style={{ width: slot, height: Math.round(slot * 1.4) }}>
            {game.crib.length === 0 ? (
              <div className="fs-slot absolute inset-0" />
            ) : (
              game.crib.map((card, i) => (
                <PlayingCard
                  key={card.id}
                  faceDown
                  width={slot}
                  className="fs-pop absolute"
                  style={{ left: i * 2 - 3, top: 2 - i * 1.5, rotate: `${(i - 1.5) * 5}deg` }}
                />
              ))
            )}
          </div>
          <span className="fs-label">Crib</span>
          <span className="-mt-0.5 text-[12.5px] italic leading-none text-ivory/60">
            {cribOwner === 'You' ? 'yours' : cribOwner}
          </span>
        </div>
      </div>
    </div>
  )
}

export function StatusLine({ toast, status }: { toast: Toast | null; status: string }) {
  return (
    <div data-hint-context className="fs-table-status flex h-[46px] shrink-0 items-center justify-center px-5" aria-live="polite">
      {toast ? (
        <div key={toast.id} className="fs-rise flex min-w-0 items-center gap-2.5">
          <Flourish className="h-2.5 w-7 shrink-0 text-brass/80" />
          <span className="line-clamp-2 text-center text-[16.5px] font-semibold italic leading-tight text-ivory">
            {toast.who && <span className="fs-caps mr-1.5 text-[9.5px] not-italic text-brass-hi/90">{toast.who}</span>}
            {toast.text}
          </span>
          {toast.points > 0 && <span className="fs-points shrink-0">+{toast.points}</span>}
          <Flourish className="h-2.5 w-7 shrink-0 -scale-x-100 text-brass/80" />
        </div>
      ) : (
        <p key={status} className="fs-fade truncate text-[16.5px] italic text-ivory/70">
          {status}
        </p>
      )}
    </div>
  )
}

export function HandFan({
  cards,
  faceDown,
  selected,
  isPlayable,
  interactive,
  onCard,
  cardWidth,
  height,
  width,
  compact = false,
}: {
  cards: Card[]
  faceDown: boolean
  selected: string[]
  isPlayable: (card: Card) => boolean
  interactive: boolean
  onCard: (card: Card) => void
  cardWidth: number
  height: number
  width: number
  compact?: boolean
}) {
  const n = cards.length
  const spread = compact ? 2.5 : n > 4 ? 6 : 7.5
  const spacing = Math.min(compact ? 62 : n > 4 ? 48 : 64, (width - cardWidth - (compact ? 40 : 64)) / Math.max(1, n - 1))
  return (
    <div data-hint-target="cards" className="fs-hand-fan relative w-full shrink-0" style={{ height }}>
      {cards.map((card, i) => {
        const offset = i - (n - 1) / 2
        const isSelected = selected.includes(card.id)
        const usable = interactive && isPlayable(card)
        return (
          <button
            key={card.id}
            type="button"
            data-hint-target="play"
            disabled={!usable}
            onClick={() => onCard(card)}
            aria-pressed={interactive ? isSelected : undefined}
            aria-label={faceDown ? 'Hidden card' : cardName(card)}
            className={`fs-hand-card fs-deal-in ${interactive && !isPlayable(card) ? 'is-muted' : ''}`}
            style={{
              transform: `translateX(calc(-50% + ${offset * spacing}px)) translateY(${offset * offset * (compact ? 0.5 : 2.6) + (isSelected ? compact ? -15 : -26 : 0)}px) rotate(${offset * spread}deg)`,
              zIndex: i,
              animationDelay: `${i * 70}ms`,
            }}
          >
            <PlayingCard card={card} faceDown={faceDown} width={cardWidth} selected={isSelected} />
          </button>
        )
      })}
    </div>
  )
}
