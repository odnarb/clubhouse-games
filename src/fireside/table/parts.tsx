import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useMotionScale } from '../table-preferences'
import { dealCardStyle } from './HandDeal'
import { useLargeCards } from '../../display-settings'
import { useHandDrag } from './useHandDrag'
import { moveHandCard } from './hand-order'
import cabin from '../../assets/fireside/cabin.webp'
import { useStudyRoom } from '../study-rooms'
import { cardName, cardValue, type Card } from '../../game/cards'
import { scoreOf, type GameState, type PegPair, type PegState, type Phase, type Player } from '../../game/engine'
import { ME_ID, mySeat, type Table, type World } from '../../online/world'
import { Board, PegScore } from '../Board'
import { CardChip, PlayingCard } from '../cards'
import { CountCards } from './CountCards'
import { PeggingRecap, type Recap } from './PeggingRecap'
import { IconEye, IconEyeOff, IconSearch, StatusIcons } from '../icons'
import { awaitsTableAction, TurnName } from './TurnName'
import { Avatar, Sheet, type AvatarPerson } from '../ui'

export type Toast = { id: number; who: string | null; text: string; points: number }
export type Bubble = { id: number; seat: Player; text: string }
export type Sizes = { board: number; handCard: number; hand: number; pileCard: number; slotCard: number; peggingSlotCard?: number }

const START: Record<Player, PegPair> = { you: { a: 0, b: -1 }, opp: { a: 0, b: -1 } }

export function StatusBar() {
  return (
    <div className="flex h-[47px] shrink-0 items-center justify-between px-[30px] pt-1 font-sans text-[15px] font-semibold text-ivory">
      <span>9:41</span>
      <StatusIcons />
    </div>
  )
}

const scoreStyle = 'fs-gilt font-garamond text-[36px] font-bold leading-none'

function DealerChip() {
  return (
    <span className="fs-caps rounded-full border border-[rgb(241_211_139/0.5)] px-1.5 py-[2px] text-[7.5px] leading-none text-brass-hi">
      Dealer
    </span>
  )
}

type DealSeat = { dealer: Player; player: Player }

function MiniHand({ count, deal }: { count: number; deal?: DealSeat }) {
  const motion = useMotionScale()
  return (
    <span className="fs-mini-hand flex items-end" data-dealing={!!deal || undefined} aria-label={`${count} cards in hand`}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="fs-card fs-card-back -ml-[5px] first:ml-0"
          style={{ width: 11, height: 16, fontSize: 2.2, ...(deal && dealCardStyle(i, deal.player, deal.dealer, motion)), rotate: `${(i - (count - 1) / 2) * 7}deg` }}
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
  dealing,
  soundEnabled,
  bubble,
  onReviewClock,
  onProfile,
}: {
  world: World
  table: Table
  game: GameState | null
  dealing: boolean
  soundEnabled: boolean
  bubble: Bubble | null
  onProfile: (id: string) => void
  onReviewClock?: () => void
}) {
  const seat = mySeat(table)
  const players = (player: Player) => {
    const id = table.seats[player]
    const person = id ? world.people[id] : undefined
    return {
      name: id === ME_ID ? 'You' : person?.first ?? 'Open seat',
      person,
      bot: !!id && id !== ME_ID,
      score: game ? scoreOf(game, player) : 0,
      onProfile: person && id ? () => onProfile(id) : undefined,
      deal: dealing && game ? { player, dealer: game.dealer } : undefined,
      held: dealing ? 6 : game && game.phase !== 'show' && game.phase !== 'game-over' ? cardsHeld(game, player) : null,
      dealer: game?.dealer === player,
      active: Boolean(!dealing && game && table.status === 'playing' &&
        awaitsTableAction(game, player, game.peg.done || !game.peg.remaining[player].length ? null : game.peg.turn, seat === player)),
      deadline: table.turnDeadlines?.[player],
    }
  }
  return <SeatHeader table={table} far={players('opp')} near={players('you')} watching={!!game && !seat}
    duration={table.turnClock?.seconds} ring={soundEnabled && table.turnClock?.bell === true} bubble={bubble} onReviewClock={onReviewClock} />
}

export type TablePlayer = {
  name: string
  person?: AvatarPerson
  bot?: boolean
  score: number
  held: number | null
  onProfile?: () => void
  ping?: ReactNode
  deal?: DealSeat
  dealer: boolean
  active: boolean
  deadline?: number
}

function PlayerAvatar({ player, size }: { player: TablePlayer; size: number }) {
  const avatar = <Avatar person={player.person} size={size} presence={null} />
  return player.onProfile ? <button type="button" className="fs-seat-profile" aria-haspopup="dialog"
    aria-label={player.name === 'You' ? 'Your profile' : (player.person?.name ?? player.name) + '’s profile'} onClick={player.onProfile}>{avatar}</button> : avatar
}

export function SeatHeader({ table, far, near, watching, duration, ring, bubble, onReviewClock }: {
  table: Pick<Table, 'name' | 'target'>
  far: TablePlayer
  near: TablePlayer
  watching: boolean
  duration?: number
  ring: boolean
  bubble?: Bubble | null
  onReviewClock?: () => void
}) {
  const largeCards = useLargeCards()
  const clockInvitation = onReviewClock && <button type="button" className="fs-clock-invitation" aria-haspopup="dialog" onClick={onReviewClock}>Review clock change</button>
  const speech = bubble && (
    <div key={bubble.id} className={`fs-bubble top-[78px] ${bubble.seat === 'you' ? 'is-right right-[56px]' : 'left-[58px]'}`}>
      {bubble.text}
    </div>
  )
  return (
      <header className={`fs-game-header ${largeCards ? 'fs-large-header' : 'fs-normal-header'} ${watching ? 'fs-watch-header' : ''}`}
        data-showing-hands={far.held !== null || near.held !== null || undefined} aria-label="Players and scores">
        {([['opp', far], ['you', near]] as const).map(([lane, player]) => {
          const local = lane === 'you' && !watching
          return (
            <section key={lane} role="group" aria-label={player.name} data-lane={lane}
              data-ping={player.ping ? true : undefined} className={`${largeCards ? 'fs-large-seat' : 'fs-normal-seat'} ${watching ? 'fs-watch-seat' : ''}`}>
              <TurnName name={player.name} active={player.active} local={local}
                duration={duration} deadline={player.deadline} ring={local && ring} />
              <PlayerAvatar player={player} size={largeCards ? 44 : 36} />
              {player.ping && <div className="fs-seat-ping-slot">{player.ping}</div>}
              <PegScore lane={lane} value={player.score} className={scoreStyle} />
              <div className="fs-seat-details">
                {player.dealer && <DealerChip />}
                {player.bot && <span>Bot</span>}
                {!local && player.held !== null && (
                  watching && !player.deal ? <span>{player.held} {player.held === 1 ? 'card' : 'cards'}</span> : <MiniHand count={player.held} deal={player.deal} />
                )}
              </div>
            </section>
          )
        })}
        {(largeCards || clockInvitation) && <div className="fs-table-caption">
          {clockInvitation ?? <span className="truncate font-semibold" title={table.name}>{table.name}</span>}
          <span className="fs-label fs-target-label">{watching && <span className="fs-watching-label"><IconEye aria-hidden="true" />Watching</span>}To {table.target}</span>
        </div>}
        {speech}
      </header>
    )
}

export function BoardScene({
  table,
  pegs,
  height,
  quiet = false,
  watching = false,
}: {
  table: Pick<Table, 'name' | 'target' | 'spectators'> & { watchers?: number }
  pegs?: Record<Player, PegPair>
  height: number
  /** Hides the table chip while a speech bubble is showing over it. */
  quiet?: boolean
  watching?: boolean
}) {
  const room = useStudyRoom()
  if (useLargeCards()) return null
  return (
    <section className="fs-board-scene" style={height ? { height, '--board-height': `${height}px` } as CSSProperties : undefined} aria-label="Cribbage board">
      {!room && <>
        <img src={cabin} alt="" className="fs-board-backdrop" draggable={false} />
        <div className="fs-board-shade" />
      </>}
      <Board pegs={pegs ?? START} target={table.target} />
      <div className="fs-firelight" />
      <div
        className={`fs-table-name absolute left-1/2 top-3.5 z-10 flex max-w-[60%] -translate-x-1/2 items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 ring-1 ring-[rgb(241_211_139/0.3)] backdrop-blur-sm transition-opacity duration-300 ${quiet && !watching ? 'opacity-0' : ''}`}
      >
        <span className="truncate text-[14px] font-semibold leading-none">{table.name}</span>
        <span className="h-3 w-px shrink-0 bg-ivory/25" />
        <span
          className="fs-caps flex shrink-0 items-center gap-1 text-[9px] text-ivory/75"
          aria-label={watching ? 'Watching game' : table.spectators ? table.watchers === undefined ? 'Spectators welcome' : `${table.watchers} watching` : 'Spectators off'}
        >
          {table.spectators ? <IconEye className="size-3.5" /> : <IconEyeOff className="size-3.5" />}
          {watching ? 'Watching' : table.spectators ? table.watchers : 'Off'}
        </span>
      </div>
      {room && <BoardInspection pegs={pegs ?? START} target={table.target} watching={watching} />}
    </section>
  )
}

function BoardInspection({ pegs, target, watching }: {
  pegs: Record<Player, PegPair>; target: number; watching: boolean
}) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" aria-label="Inspect board" aria-haspopup="dialog" onClick={() => setOpen(true)}
      className="fs-inspect-trigger absolute z-10 flex min-h-12 items-center justify-center px-1">
      <span className="fs-inspect-label inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-semibold leading-none">
        <IconSearch className="size-3.5" /> <span className="fs-inspect-text">Inspect board</span>
      </span>
    </button>
    {open && <Sheet title="Inspect board" icon={IconSearch} onClose={() => setOpen(false)}>
      <div className="fs-inspection">
        <div className="fs-inspection-stage">
          <Board pegs={pegs} target={target} />
        </div>
        <div className="fs-inspection-summary">
          <p>First to {target}</p>
          <dl>
            {(['you', 'opp'] as const).map(lane => {
              const { a, b } = pegs[lane]
              const player = lane === 'you' ? 'You' : 'Opponent'
              const color = lane === 'you' ? 'Brass pegs' : 'Red pegs'
              return <div key={lane}>
                <dt>{watching ? color : player}</dt>
                <dd>
                  <PegScore lane={lane} value={Math.max(0, a, b)} />
                  <small>Back peg {Math.max(0, Math.min(a, b))}</small>
                </dd>
              </div>
            })}
          </dl>
        </div>
      </div>
    </Sheet>}
  </>
}

const tilt = (card: Card) => ((card.rank * 7 + 'SHDC'.indexOf(card.suit) * 5) % 9) - 4

type PublicPlay = Pick<PegState, 'count' | 'sequence' | 'previous'>

export function PlayZone({ phase, peg, starter, cribCount, cribOwner, names, near = 'you', sizes }: {
  phase: Phase
  peg: PublicPlay
  starter: Card | null
  cribCount: number
  cribOwner: string
  names: Record<Player, string>
  near?: Player
  sizes: Sizes
}) {
  const live = peg.sequence.length > 0
  const shown = live ? peg.sequence : peg.previous
  const stale = !live && shown.length > 0
  const counting = phase === 'pegging' || phase === 'show' || phase === 'game-over'
  const largeCards = useLargeCards()
  const largeRun = largeCards && phase === 'pegging'
  const slot = largeRun ? sizes.peggingSlotCard ?? sizes.slotCard : sizes.slotCard
  // Reserve label width independently from the smaller landscape cards.
  const slotWidth = largeRun ? undefined : `var(--slot-column-width, ${Math.max(slot, 52)}px)`

  return (
    <div className={`fs-play-zone flex shrink-0 items-start gap-3 px-4 pt-4${largeRun ? ' has-pegging-run' : ''}`}
      data-normal-run={(!largeCards && phase === 'pegging' && shown.length > 0) || undefined}
      style={!largeRun ? { '--pile-width': `${sizes.pileCard}px` } as CSSProperties : undefined}>
      <div className="fs-count-and-pile relative flex-1" style={largeRun ? undefined : { height: 'calc(var(--pile-width) * 1.4 + var(--pile-extra, 20px))' }}>
        <div className="fs-running-count absolute left-0 top-2 flex flex-col items-center gap-1.5">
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
        {!largeRun && <div className="fs-play-pile absolute inset-y-0 left-[58px] right-0" role="group" aria-label={stale ? 'Previous count' : 'Current count'}>
          {shown.map((played, i) => {
            const r = tilt(played.card)
            // Fan within the pile's actual width, leaving the current card fully visible.
            const fraction = shown.length > 1 ? i / (shown.length - 1) : 0
            return (
              <PlayingCard
                key={played.card.id}
                card={played.card}
                description={`Played by ${names[played.by]}.`}
                width={sizes.pileCard}
                className={`absolute ${stale ? 'is-previous-play' : played.by === near ? 'fs-drop-you' : 'fs-drop-opp'}`}
                style={
                  {
                    left: `clamp(0px, calc(${fraction * 100}% - ${fraction * sizes.pileCard}px), ${i * sizes.pileCard * .72}px)`,
                    top: played.by !== near ? 0 : 12,
                    transform: `translateY(0px) rotate(${r}deg)`,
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
        </div>}
      </div>

      <div className="fs-public-slots flex gap-2.5">
        <div data-hint-context={starter ? true : undefined} className="flex flex-col items-center gap-1.5" style={{ width: slotWidth }}>
          <div className="relative" style={{ width: slot, height: Math.round(slot * 1.4) }}>
            <PlayingCard faceDown width={slot} className="absolute left-[3px] top-[3px]" />
            <PlayingCard faceDown width={slot} className="absolute left-[1.5px] top-[1.5px]" />
            {starter ? (
              <PlayingCard key={starter.id} card={starter} width={slot} className="fs-flip-in absolute left-0 top-0" />
            ) : (
              <PlayingCard faceDown width={slot} className="absolute left-0 top-0" />
            )}
          </div>
          <span className="fs-label">Starter</span>
        </div>
        <div className="flex flex-col items-center gap-1" style={{ width: slotWidth }}>
          <div className="relative" style={{ width: slot, height: Math.round(slot * 1.4) }}>
            {cribCount === 0 ? (
              <div className="fs-slot absolute inset-0" />
            ) : (
              Array.from({ length: cribCount }, (_, i) => (
                <PlayingCard
                  key={i}
                  faceDown
                  width={slot}
                  className="fs-pop absolute"
                  style={{ left: i * 2 - 3, top: 2 - i * 1.5, rotate: `${(i - 1.5) * 5}deg` }}
                />
              ))
            )}
          </div>
          <span className="fs-label">Crib</span>
          <span className="fs-crib-owner -mt-0.5 max-w-full truncate text-[12.5px] italic leading-none text-ivory/60" title={cribOwner}>
            {cribOwner === 'You' ? 'yours' : cribOwner}
          </span>
        </div>
      </div>
      {largeRun && <div className="fs-pegging-run" data-hint-context>
        <p className="fs-label">{stale ? 'Last run' : 'Played'}</p>
        <CountCards cards={shown.map(play => play.card)} label={stale ? 'Previous count' : 'Current count'} className="fs-pegging-run-cards"
          playAt={index => ({ near: shown[index].by === near, name: names[shown[index].by] })} />
      </div>}
    </div>
  )
}

/** Public pegging sequence only. Unplayed cards and the crib stay private. */
export function SpectatorPlays({ phase, peg, names }: { phase: Phase; peg: PublicPlay; names: Record<Player, string> }) {
  if (phase !== 'pegging') return null
  const current = peg.sequence.length > 0
  const plays = current ? peg.sequence : peg.previous
  if (!plays.length) return null
  let count = 0
  return <section className="fs-watch-plays" aria-label="Play by play">
    <h2 className="fs-label">{current ? 'This count' : 'Previous count'}</h2>
    <ol>
      {plays.map(({ by, card }) => {
        count += cardValue(card)
        return <li key={card.id}>
          <span className="sr-only">{names[by]} played {cardName(card)}, count {count}.</span>
          <span aria-hidden="true" className="fs-watch-card"><CardChip card={card} /><span>{names[by]}</span><small>· {count}</small></span>
        </li>
      })}
    </ol>
  </section>
}

export function StatusLine({ toast, status, receipt, recap }: { toast: Toast | null; status: string; receipt?: ReactNode; recap?: Recap }) {
  return (
    <div data-hint-context className="fs-table-status flex shrink-0 flex-col items-center justify-center px-3 text-center">
      <p role="status" className="text-[17px] font-semibold leading-tight text-ivory">{status}</p>
      {recap && <PeggingRecap {...recap} />}
      <div aria-live={recap ? 'off' : 'polite'} aria-atomic="true">
        {receipt ?? (!recap?.sequence.length && toast && (toast.text || toast.points > 0) && (
          <div key={toast.id} className="fs-rise flex max-w-full items-center gap-1.5 text-[14px] italic leading-tight text-ivory/75">
            <span>{toast.who && `${toast.who} · `}{toast.text}</span>
            {toast.points > 0 && <span className="fs-points shrink-0">+{toast.points}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}

export function HandFan({
  cards,
  onMove,
  selected,
  selecting,
  isPlayable,
  interactive,
  onCard,
  cardWidth: maxWidth,
  height: maxHeight,
  width,
  compact = false,
  deal,
}: {
  cards: Card[]
  onMove: (id: string, to: number) => void
  selected: string[]
  selecting: boolean
  isPlayable: (card: Card) => boolean
  interactive: boolean
  onCard: (card: Card) => void
  cardWidth: number
  height: number
  width: number
  compact?: boolean
  deal?: DealSeat
}) {
  const motion = useMotionScale()
  const largeCards = useLargeCards()
  const n = cards.length
  const fan = useRef<HTMLDivElement>(null)
  const focusedCard = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (!focusedCard.current || cards.some(card => card.id === focusedCard.current)) return
    focusedCard.current = null
    if (document.activeElement !== document.body || !fan.current) return
    const next = fan.current.querySelector<HTMLButtonElement>('button[aria-disabled="false"]')
    const target = next ?? fan.current
    target.focus({ preventScroll: true })
  }, [cards])
  // Scale up after the discard while leaving an exposed strip on every overlapping face.
  const strip = Math.min(39, width / 9.5)
  const widthLimit = Math.floor((width - 20 - (Math.max(n, 4) - 1) * strip) / 1.11)
  const cardWidth = largeCards ? Math.min(maxWidth, Math.max(48, widthLimit)) : maxWidth
  const height = maxHeight - Math.round((maxWidth - cardWidth) * 1.4)
  const drag = useHandDrag(cards, onMove, width, height)
  const preview = drag.preview
  const slots = preview ? moveHandCard(cards, preview.id, preview.to) : cards
  const middle = (n - 1) / 2
  const spread = largeCards ? 1.8 : compact ? 1.9 : 3
  const maxSpacing = largeCards ? cardWidth + 5 : cardWidth * .88
  const edgeSpace = 20 + Math.ceil(cardWidth * (largeCards ? .11 : .38))
  const spacing = Math.min(maxSpacing, (width - cardWidth - edgeSpace) / Math.max(1, n - 1))
  return (
    <div ref={fan} tabIndex={-1} role="group" aria-label="Your hand" data-hint-target="cards" data-dealing={!!deal || undefined} className="fs-hand-fan relative w-full shrink-0"
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) focusedCard.current = null
      }}
      style={{ height, ...(largeCards && { '--fan-bottom': `${8 + Math.ceil(cardWidth * .04)}px` }) } as CSSProperties}>
      {cards.map((card, originalIndex) => {
        const lifted = preview?.id === card.id
        const i = lifted ? originalIndex : slots.indexOf(card)
        const offset = i - middle
        const isSelected = selected.includes(card.id)
        const usable = interactive && isPlayable(card)
        const rise = isSelected ? (largeCards ? -10 : compact ? -15 : -26) : 0
        // Raise the middle of the fan so its outer cards clear the controls.
        const tiltOffset = (offset * offset - middle * middle) * (largeCards ? 1.1 : compact ? .6 : 1.25)
        return (
          <button
            key={card.id}
            type="button"
            onFocus={() => { focusedCard.current = card.id }}
            data-hint-target={usable ? 'play' : undefined}
            data-dragging={lifted ? 'true' : undefined}
            aria-disabled={!usable}
            disabled={!!deal}
            onPointerDown={event => { if (!deal) drag.start(event, card.id) }}
            onPointerMove={drag.move}
            onPointerUp={event => drag.finish(event, false)}
            onPointerCancel={event => drag.finish(event, true)}
            onLostPointerCapture={event => drag.finish(event, true)}
            onClick={event => {
              if (usable && (!drag.blockClick.current || event.detail === 0)) onCard(card)
            }}
            aria-pressed={selecting || isSelected ? isSelected : undefined}
            aria-label={cardName(card)}
            className={`fs-hand-card ${interactive && !selecting && !usable ? 'is-muted' : ''}`}
            style={{
              transform: `translateX(calc(-50% + ${offset * spacing + (lifted ? preview.dx : 0)}px)) translateY(${tiltOffset + rise + (lifted ? preview.dy - 5 : 0)}px) rotate(${offset * spread}deg)`,
              ...(deal && { ...dealCardStyle(i, deal.player, deal.dealer, motion), '--deal-from-x': `${-offset * spacing}px` }),
              zIndex: lifted ? n + 1 : i,
            }}
          >
            <PlayingCard card={card} width={cardWidth} selected={isSelected} />
          </button>
        )
      })}
    </div>
  )
}
