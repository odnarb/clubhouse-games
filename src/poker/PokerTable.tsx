import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { POKER_BIG_BLIND, POKER_SMALL_BLIND, type PokerAction, type PokerSeatView, type PokerView } from '../../shared/poker'
import { PlayingCard } from '../fireside/cards'
import { IconChair, IconEye, IconLeave, IconX } from '../fireside/icons'
import { ClubDialog } from '../mvp/ui'
import { TABLE_STYLES, type TableFelt } from '../../shared/table-styles'
import type { Card } from '../game/cards'
import june from '../assets/fireside/june.webp'
import miles from '../assets/fireside/gus.webp'
import ruth from '../assets/fireside/ruth.webp'
import eli from '../assets/fireside/eli.webp'
import tess from '../assets/fireside/priya.webp'
import heroPhoto from '../assets/fireside/theo.webp'
import { PokerTableChrome } from './PokerTableChrome'
import { PokerChipMotion } from './PokerChipMotion'
import { pokerPotShares, tablePots } from '../../shared/poker-pots'
import { POKER_BOT_PROFILES } from '../../shared/poker-bots'
import { readSetting, writeSetting } from './poker-client'
import dealerPhoto from './assets/dealer.png'

const pictures = [heroPhoto, miles, june, ruth, eli, tess]
const denominations = [100, 25, 5, 1]
const stageNames: Record<PokerView['street'], string> = {
  preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River', finished: 'Hand complete',
}
const amount = (n: number) => n.toLocaleString('en-US')

// Clockwise from the player's left shoulder, leaving the far center for the house dealer.
function railPosition(index: number, count: number): CSSProperties {
  const leftCount = Math.ceil(count / 2)
  const left = index < leftCount
  const sideCount = left ? leftCount : count - leftCount
  const step = left ? leftCount - 1 - index : index - leftCount
  const degrees = sideCount === 1 ? (count === 1 ? 43 : 70) : 39 + step * 100 / (sideCount - 1)
  const angle = degrees * Math.PI / 180
  const radiusY = sideCount >= 4 ? 48 : 40
  const x = (50 + (left ? -1 : 1) * 39 * Math.sin(angle)) + '%'
  const edge = degrees > 115 ? `calc(${x} ${left ? '-' : '+'} var(--bw-seat-outset, 0%))` : x
  return { left: edge, top: (47 - radiusY * Math.cos(angle)) + '%' }
}

// Older live rooms expose the public action history but no per-seat action field.
// Only label an action when the history unambiguously identifies this seat this street.
function lastSeatAction(game: PokerView, seat: PokerSeatView) {
  if (game.seats.some(other => other.id !== seat.id && other.name === seat.name)) return 'In hand'
  const prefix = seat.name + ' '
  for (let i = game.log.length - 1; i >= 0; i--) {
    const line = game.log[i]
    if (line === 'Flop' || line === 'Turn' || line === 'River') break
    if (!line.startsWith(prefix)) continue
    const action = line.slice(prefix.length)
    if (action === 'checks.') return 'Checked'
    if (/^calls \d+\.$/.test(action)) return 'Called'
    if (/^raises to \d+\.$/.test(action)) return 'Raised'
    if (/^bets \d+\.$/.test(action)) return 'Bet'
  }
  return 'In hand'
}

function breakdown(total: number) {
  return denominations.map(value => {
    const count = Math.floor(total / value)
    total -= count * value
    return { value, count }
  })
}

function Chips({ total }: { total: number }) {
  return <span className="bw-chips" aria-hidden>{breakdown(total).filter(c => c.count > 0).slice(0, 3).map(({ value, count }) =>
    <i key={value} data-denom={value} style={{ '--chip-depth': Math.min(5, count) + 'px' } as CSSProperties} />)}</span>
}

function SeatStack({ total }: { total: number }) {
  const piles = breakdown(total).flatMap(({ value, count }) => {
    const heights = []
    for (let left = count; left > 0 && heights.length < 3; left -= 5) heights.push({ value, height: Math.min(5, left) })
    return heights
  }).slice(0, 3)
  return <span className="bw-stack-pile bw-chips" aria-hidden>{piles.map((p, i) =>
    <i key={i} data-denom={p.value} style={{ '--chip-depth': p.height + 'px' } as CSSProperties} />)}</span>
}

export type TablePanel = 'chips' | 'result' | 'raise' | 'settings' | null

type Props = {
  game: PokerView; id: string; felt: TableFelt; roomCode?: string; busy: boolean
  panel: TablePanel; setPanel: (p: TablePanel) => void; act: (action: PokerAction) => void
  next: () => void; canDeal: boolean; settings: () => void
  watching: boolean; seatRequested: boolean; canSit: boolean; sit: () => void; leave: () => void
}

export function PokerTable({ game, id: memberId, felt, roomCode, busy, panel, setPanel, act, next, canDeal, settings,
  watching, seatRequested, canSit, sit, leave }: Props) {
  const id = watching ? null : memberId
  const self = game.seats.findIndex(s => s.id === id)
  const near = watching ? Math.max(0, game.seats.findIndex(s => s.id === memberId)) : self
  const you = game.seats[self]
  function seatName(seat: PokerSeatView) {
    if (seat.id === id) return 'You'
    if (watching && !roomCode && seat.id === memberId) return 'Former seat'
    return seat.name
  }
  const nameById = (person: string) => {
    const seat = game.seats.find(s => s.id === person)
    return seat ? seatName(seat) : 'Player'
  }
  const finished = game.street === 'finished'
  const legal = busy || watching || game.actorId !== id ? null : game.legal
  const actor = game.seats.find(s => s.id === game.actorId)
  const [raiseTo, setRaiseTo] = useState('')
  const [raiseKey, setRaiseKey] = useState('')
  const [focus, setFocus] = useState(() => readSetting<boolean>('focus', false) === true)
  const [profile, setProfile] = useState<string | null>(null)
  const decision = [game.handNumber, game.street, game.actorId, game.pot, game.currentBet, game.legal?.minRaiseTo, game.legal?.maxRaiseTo].join(':')
  useEffect(() => {
    if (panel === 'raise' && decision !== raiseKey) setPanel(null)
  }, [decision, panel, raiseKey, setPanel])

  if (!watching && !you) return <p>Your seat is unavailable. Return to the lobby to reconnect.</p>
  const currentBet = game.seats.reduce((n, s) => n + s.bet, 0)
  const pot = game.pot
  const pots = tablePots(game)
  const uncalled = pot - pots.reduce((sum, p) => sum + p.amount, 0)
  const potName = (index: number) => index ? 'Side pot ' + index : pots.length > 1 ? 'Main pot' : 'Pot'
  const opponents = Array.from({ length: game.seats.length - 1 }, (_, i) => (near + i + 1) % game.seats.length)
  const canAct = !!legal && !finished
  const winner = game.results.map(r => nameById(r.id)).join(' & ')
  const isMyTurn = !watching && game.actorId === id
  const actionText = finished ? (winner || 'Hand complete') + (winner ? ' won' : '') : isMyTurn ? 'Your turn' : actor ? seatName(actor) + ' to act' : 'Waiting'
  const sizing = panel === 'raise' && !!legal?.canRaise && raiseKey === decision
  const min = game.legal ? Math.min(game.legal.minRaiseTo, game.legal.maxRaiseTo) : 0
  const max = game.legal?.maxRaiseTo ?? 0
  const draft = raiseKey === decision ? raiseTo : String(min)
  const wager = Number(draft)
  const validWager = draft !== '' && Number.isSafeInteger(wager) && wager >= min && wager <= max
  const verb = game.currentBet ? 'Raise to' : 'Bet'
  const inspector = game.seats.find(s => s.id === profile)
  const botProfile = inspector?.bot && inspector.botStyle ? POKER_BOT_PROFILES[inspector.botStyle] : null
  function potDetails() {
    return pots.map((p, i) => <div key={i} className="bw-pot-detail">
      <p>{potName(i)}{p.winnerIds.length > 1 && ' · Split'} <b>{amount(p.amount)}</b></p>
      {pokerPotShares(p).map(share => <p className="bw-share" key={share.id}>{nameById(share.id)} <b>+{amount(share.amount)}</b></p>)}
    </div>)
  }
  function adjust(value: string) {
    if (!legal?.canRaise) return
    setRaiseKey(decision)
    setRaiseTo(value)
    setPanel('raise')
  }
  function toggleFocus() {
    writeSetting('focus', !focus)
    setFocus(!focus)
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(focus ? '.bw-game [aria-label="Focus mode"]' : '.bw-restore')?.focus({ preventScroll: true }))
  }
  const mine = (index: number) => index === self
  function renderSeat(index: number, pos: string, position?: CSSProperties) {
    const seat = game.seats[index]
    const prize = game.results.find(r => r.id === seat.id)
    const status = !seat.inHand ? 'Sitting out' : seat.folded ? 'Folded' : finished ? (prize ? 'Won +' + amount(prize.amount) : 'Showdown') : !seat.stack ? 'All in' : game.actorId === seat.id ? (mine(index) ? 'Your turn' : 'To act') : lastSeatAction(game, seat)
    const blind = index === game.smallBlind ? 'SB' : index === game.bigBlind ? 'BB' : ''
    return <button type="button" key={seat.id} className={'bw-seat ' + pos} style={position} data-folded={seat.folded || !seat.inHand} data-acting={game.actorId === seat.id} data-chip-seat={seat.id} data-awarded={!!prize}
      data-near-rail={pos === 'bw-myseat' || parseFloat(String(position?.top)) > 55}
      aria-label={seatName(seat) + ', ' + amount(seat.stack) + ' chips, ' + status + '. View seat'} onClick={() => setProfile(seat.id)}>
      {roomCode && !seat.bot ? <span className="bw-initial" aria-hidden>{Array.from(seat.name.trim())[0]?.toUpperCase() || '♠'}</span> : <img src={pictures[index % pictures.length]} alt="" />}
      <div className="bw-seat-body"><div className="bw-seat-name"><b>{seatName(seat)}</b>
        {index === game.button && <i className="bw-button-marker" aria-label="Dealer button">D</i>}
        {blind && <i aria-label={blind === 'SB' ? 'Small blind' : 'Big blind'}>{blind}</i>}</div>
        <div className="bw-seat-count"><Chips total={seat.stack} /><strong>{amount(seat.stack)}</strong></div></div>
      <span className="bw-seat-status">{status}</span>
      <SeatStack total={seat.stack} />
      {!mine(index) && seat.inHand && !seat.folded && !finished && <i className="bw-hidden-pair" aria-hidden />}
      <span className="bw-commitment" data-empty={!seat.bet || finished} aria-hidden={!seat.bet || finished}><Chips total={seat.bet} /><span>{amount(seat.bet)}</span></span>
    </button>
  }
  return <div className="bw-game" data-presentation={focus ? 'focus' : 'full'} data-sizing={sizing} data-dense={game.seats.length > 7}>
    <div className="bw-room-photo" aria-hidden />
    {focus ? <button className="bw-restore" aria-label="Show full interface" title="Show full interface" onClick={toggleFocus}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11" /></svg>
    </button> : <PokerTableChrome playerName={you?.name ?? 'Spectator'} stack={you?.stack ?? null}
      roomName={TABLE_STYLES[felt].name} roomCode={roomCode} settings={settings} focus={toggleFocus} />}
    <section className="bw-arena" aria-label="Poker table">
      <div className="bw-furniture" aria-hidden><div className="bw-cloth" /></div>
      <div className="bw-dealer" aria-hidden><img src={dealerPhoto} alt="" /></div>
      {opponents.map((index, i) => renderSeat(index, 'bw-opponent', railPosition(i, opponents.length)))}
      <div className="bw-board-group" data-multiple-pots={pots.length > 1}>
        <button className="bw-pot" aria-label={'Chip count · total pot ' + pot + (finished ? ' awarded' : '')} onClick={() => setPanel('chips')}>
          {pots.map((p, i) => <span className="bw-pot-plaque" key={i} data-chip-pot={i}>
            {!finished && <Chips total={p.amount} />}
            <span>{pots.length > 1 ? (i ? 'Side ' + i : 'Main') + (p.winnerIds.length > 1 ? ' · Split' : '') : p.winnerIds.length > 1 ? 'Split' : finished ? 'Paid' : 'Pot'}</span>
            <b>{amount(pots.length === 1 ? pot : p.amount)}</b>
          </span>)}
        </button>
        <div className="bw-community" aria-label="Community cards">{Array.from({ length: 5 }, (_, i) => game.board[i]
          ? <PlayingCard key={i} card={game.board[i]} width="var(--bw-board-card)" />
          : <i key={i} className="bw-card-space">{i === 4 ? 'River' : i === 3 ? 'Turn' : i === 1 ? 'Flop' : ''}</i>)}</div>
        <div className="bw-street">{stageNames[game.street]} · {POKER_SMALL_BLIND} / {POKER_BIG_BLIND}</div>
      </div>
      <div className="bw-hero">
        {renderSeat(near, 'bw-myseat')}
        {watching ? <div className="bw-watching"><IconEye /><b>Watching</b>{seatRequested && <small role="status">Playing next hand</small>}</div>
          : <div className="bw-hole" aria-label="Your hole cards">{you.hole.map(c => <PlayingCard key={c.id} card={c} width="var(--bw-hole-card)" />)}</div>}
      </div>
      <PokerChipMotion game={game} table={roomCode ?? 'offline'} focus={focus} />
    </section>
    <footer className="bw-action-dock">
      {!watching && !finished && <div className="bw-wager" role="group" aria-label="Size your wager">
        <div className="bw-wager-label"><label>{verb} <input type="number" aria-label="Raise amount" min={min} max={max} step="1" inputMode="numeric"
          value={legal?.canRaise ? draft : ''} placeholder="—" disabled={!legal?.canRaise} onChange={e => adjust(e.target.value)} /></label>
          </div>
        <div className="bw-wager-range">
          <button aria-label="Decrease wager" disabled={!legal?.canRaise || wager <= min} onClick={() => adjust(String(Math.max(min, (validWager ? wager : min) - POKER_BIG_BLIND)))}>−</button>
          <input aria-label="Bet sizing" type="range" min={min} max={max} value={validWager ? wager : min} disabled={!legal?.canRaise} onChange={e => adjust(e.target.value)}
            aria-valuetext={amount(wager) + ' chips, minimum ' + min + ', maximum ' + max} />
          <button aria-label="Increase wager" disabled={!legal?.canRaise || wager >= max} onClick={() => adjust(String(Math.min(max, (validWager ? wager : min) + POKER_BIG_BLIND)))}>+</button>
          {sizing && <small className="bw-range-limits">Min {amount(min)} · Max {amount(max)}</small>}
        </div>
        {sizing && <button className="bw-wager-cancel" aria-label="Cancel sizing" onClick={() => setPanel(null)}><IconX /></button>}
      </div>}
      <div className="bw-actions" aria-label="Table actions">
        {watching ? <>
          {finished && <button onClick={() => setPanel('result')}>Hand result</button>}
          {!seatRequested && <button data-action="call" disabled={busy || !canSit} onClick={sit}><IconChair />{canSit ? 'Take a seat' : 'Table full'}</button>}
          {finished && canDeal && <button disabled={busy} onClick={next}>Next hand</button>}
          <button disabled={busy} onClick={leave}><IconLeave />Leave table</button>
        </> : finished ? <><button onClick={() => setPanel('result')}>Hand result</button>{canDeal ? <button data-action="call" disabled={busy} onClick={next}>Next hand</button> : <span>Waiting for host</span>}</> :
          <><button data-action="fold" data-poker-command disabled={!canAct} onClick={() => { setPanel(null); act({ type: 'fold' }) }}>Fold</button>
            <button data-action="call" data-poker-command disabled={!canAct} onClick={() => { if (legal) { setPanel(null); act({ type: legal.toCall ? 'call' : 'check' }) } }}>
              {game.legal?.toCall ? (game.legal.toCall === you?.stack ? 'All-in call' : 'Call') : 'Check'}{!!game.legal?.toCall && <b>{amount(game.legal.toCall)}</b>}</button>
            <button data-action="raise" data-poker-command={sizing || undefined} disabled={!legal?.canRaise || (sizing && !validWager)} onClick={() => {
              if (!sizing) { adjust(validWager ? draft : String(min)); return }
              if (validWager) { setPanel(null); act({ type: 'raise', to: wager }) }
            }}>{sizing ? (wager === max ? 'All in' : verb) : game.currentBet ? 'Raise…' : 'Bet…'}{sizing && <b>{validWager ? amount(wager) : '—'}</b>}</button></>}
      </div>
    </footer>
    <span role="status" className="sr-only">{actionText}</span>
    {inspector && <ClubDialog title={seatName(inspector)} className="bw-seat-dialog" onClose={() => setProfile(null)}>
      <dl><div><dt>Stack</dt><dd>{amount(inspector.stack)} chips</dd></div>
        <div><dt>Committed this hand</dt><dd>{amount(inspector.contributed)} chips</dd></div>
        <div><dt>Seat</dt><dd>{inspector.bot ? 'House player' : 'Player'}</dd></div>
        {botProfile && <div><dt>Playing style</dt><dd><b>{botProfile.label}</b><br />{botProfile.description}</dd></div>}</dl>
    </ClubDialog>}
    {panel === 'chips' && <ClubDialog title="Chip count" className="bw-hand-sheet" backLabel="Back to table" onClose={() => setPanel(null)}>
      <div className="bw-ledger"><section><h3>{finished ? 'Total awarded' : 'Total pot'} <b>{amount(pot)}</b></h3>
        {!finished && <p>Collected from earlier streets <b>{amount(pot - currentBet)}</b></p>}
        {(finished || pots.length > 1) && potDetails()}
        {!finished && uncalled > 0 && <p>Awaiting a call <b>{amount(uncalled)}</b></p>}
        {game.seats.filter(s => s.bet > 0).map(s => <p key={s.id}>{s.id === id ? 'Your bet' : seatName(s) + '’s bet'} <b>{amount(s.bet)}</b></p>)}</section>
        <table><caption>Chips at each seat</caption><thead><tr><th>Seat</th>{denominations.map(n => <th key={n}><Chips total={n} /> {n}</th>)}<th>Stack</th></tr></thead>
          <tbody>{game.seats.map(s => <tr key={s.id}><th>{seatName(s)}</th>{breakdown(s.stack).map(c => <td key={c.value}>{c.count}</td>)}<td>{amount(s.stack)}</td></tr>)}</tbody></table></div></ClubDialog>}
    {panel === 'result' && <ClubDialog title="Hand result" className="bw-hand-sheet" backLabel="Back to table" onClose={() => setPanel(null)}>
      <div className="bw-showdown"><section><h3>Community cards <small>Hand {game.handNumber}</small></h3><CardRow cards={game.board} />
        {game.seats.filter(s => s.hole.length).map(s => <div className="bw-shown" key={s.id}><b>{seatName(s)}</b><CardRow cards={s.hole} /></div>)}</section>
        <section><h3>Pot awards</h3>{game.results.map(r => <div key={r.id} className="bw-award"><strong>{nameById(r.id)} · {amount(r.amount)}</strong><p>{r.hand}</p>{r.best.length > 0 && <div className="bw-best-five" aria-label="Best five cards"><CardRow cards={r.best} /></div>}</div>)}
          {(pots.length > 1 || pots.some(p => p.winnerIds.length > 1)) && <div className="bw-side-pots">{potDetails()}</div>}
          <details><summary>Betting history</summary>{game.log.map((line, i) => <p key={i}>{line}</p>)}</details></section></div></ClubDialog>}
  </div>
}

function CardRow({ cards }: { cards: Card[] }) {
  return <div className="bw-cardrow">{cards.length ? cards.map(c => <PlayingCard key={c.id} card={c} width="var(--bw-review-card)" />) : <span>Won before the flop</span>}</div>
}
