import { lastItem } from '../../last-item'
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { newDeck, shuffle, type Card } from '../../game/cards'
import { canPlay, cardValueFits, type GameEvent, type GameState, type Player } from '../../game/engine'
import { act, goBack, leaveTable, ME_ID, mySeat, openScreen, rematch, useWorld, type Table } from '../../online/world'
import { buzz, sounds, speak } from '../audio'
import { turnActionKey } from '../gameSoundEvents'
import { useGameSounds, useIncomingMessageSounds } from '../useGameSounds'
import { HintSpotlight } from '../hints/HintSpotlight'
import { IconBook, IconChat, IconCrib, IconEye, IconHand, IconLeave } from '../icons'
import { ScreenPresetContext, type ScreenPreset } from '../preview'
import { ChatSheet, GameOverPanel, InviteToWatchSheet, ScoringGuide, ShowPanel, TableMenu, WaitingRoom } from './panels'
import { BoardScene, GameHeader, HandFan, PlayZone, StatusBar, StatusLine, type Bubble, type Sizes, type Toast } from './parts'

function useElementSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 390, height: 844 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setSize({ width: el.clientWidth, height: el.clientHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

function reactionTo(event: GameEvent, game: GameState): { seat: Player; text: string } | null {
  const isBot = game.names[event.player] !== 'You'
  if (isBot) {
    if (event.kind === 'heels') return { seat: event.player, text: 'His heels. Two for the dealer.' }
    if (event.kind === 'peg' && event.points >= 6) return { seat: event.player, text: 'Oh, I’ll take that.' }
    if (event.kind === 'peg' && event.label.startsWith('Thirty-one') && Math.random() < 0.5)
      return { seat: event.player, text: 'Thirty-one!' }
    return null
  }
  const opponent: Player = event.player === 'you' ? 'opp' : 'you'
  if ((event.kind === 'peg' && event.points >= 6) || (event.kind === 'show' && event.points >= 14)) {
    return { seat: opponent, text: Math.random() < 0.5 ? 'Well played.' : 'Now that’s a hand.' }
  }
  if (event.kind === 'show' && event.points === 0) return { seat: opponent, text: 'Nineteen? Bad luck.' }
  return null
}

/** Visual reactions, optional speech and haptics; game audio is handled separately. */
function useTableFeedback(table: Table | undefined, voice: boolean, preset: ScreenPreset | null) {
  const [toast, setToast] = useState<Toast | null>(preset?.toast ?? null)
  const [bubble, setBubble] = useState<Bubble | null>(preset?.bubble ?? null)
  const queue = useRef<Toast[]>([])
  const showing = useRef(false)
  const seen = useRef({ key: '', id: -1 })
  const chatSeen = useRef(-1)
  const game = table?.game ?? null
  const key = table ? `${table.id}:${table.gameNo}` : ''

  const pump = useCallback(() => {
    if (showing.current) return
    const next = queue.current.shift()
    if (!next) {
      setToast(null)
      return
    }
    showing.current = true
    setToast(next)
    window.setTimeout(
      () => {
        showing.current = false
        pump()
      },
      next.who ? 1800 : 3200,
    )
  }, [])

  const say = useCallback((seat: Player, text: string) => {
    const id = Date.now() + Math.random()
    setBubble({ id, seat, text })
    window.setTimeout(() => setBubble((current) => (current?.id === id ? null : current)), 2600)
  }, [])

  useEffect(() => {
    if (!game) return
    const events = game.events
    const lastId = events.length ? events[events.length - 1].id : -1
    if (seen.current.key !== key) {
      // First look at this game: skip its history, except the opening cut of a brand-new game.
      const brandNew = game.hand === 1 && game.phase === 'discard' && !game.discarded.you && !game.discarded.opp
      seen.current = { key, id: brandNew ? -1 : lastId }
    }
    const fresh = events.filter((event) => event.id > seen.current.id)
    if (!fresh.length) return
    seen.current.id = lastId

    for (const event of fresh) {
      if (event.kind === 'card') {
        buzz(6)
        continue
      }
      if (event.points > 0) {
        window.setTimeout(() => {
          buzz(14)
        }, 150)
      }
      const reaction = reactionTo(event, game)
      if (reaction) window.setTimeout(() => say(reaction.seat, reaction.text), 500)
      if (event.kind === 'show') {
        if (voice) speak(event.label)
        continue
      }
      if (event.kind === 'say-go' && game.names[event.player] !== 'You') {
        say(event.player, 'Go.')
        continue
      }
      queue.current.push({
        id: event.id + Math.random(),
        who: event.kind === 'info' ? null : game.names[event.player],
        text: event.label,
        points: event.points,
      })
      if (voice && event.kind !== 'info') speak(event.label)
    }
    pump()
  }, [game, key, voice, pump, say])

  const chat = table?.chat
  const seatOf = useCallback((from: string): Player => (table?.seats.you === from ? 'you' : 'opp'), [table?.seats.you])
  useEffect(() => {
    const last = chat?.[chat.length - 1]
    if (!last || last.id <= chatSeen.current) return
    const firstLook = chatSeen.current === -1
    chatSeen.current = last.id
    if (firstLook && Date.now() - last.at > 4000) return
    say(seatOf(last.from), last.text)
  }, [chat, say, seatOf])

  return { toast, bubble }
}

function statusFor(game: GameState, seat: Player | null, selected: number) {
  const { names, peg } = game
  switch (game.phase) {
    case 'discard':
      if (seat && !game.discarded[seat]) {
        if (selected === 2) return 'Two cards selected. Tap Lay away.'
        return `Choose two cards for ${game.dealer === seat ? 'your' : `${names[game.dealer]}’s`} crib`
      }
      if (!game.discarded.opp) return `${names.opp} is choosing cards…`
      return `${names.you} is choosing cards…`
    case 'cut':
      return 'Cutting for the starter…'
    case 'pegging':
      if (peg.done) return 'The play is over. Counting hands…'
      if (seat && peg.turn === seat) {
        if (!canPlay(peg.remaining[seat], peg.count)) return 'Nothing fits under 31. Say go.'
        return peg.count === 0 ? 'Your lead' : `Your play · the count is ${peg.count}`
      }
      return `${names[peg.turn]} is thinking…`
    case 'show':
      return 'The show'
    case 'game-over':
      return game.winner ? `${names[game.winner]} wins` : 'Game over'
  }
}

export function TableScreen({ tableId, framed }: { tableId: string; framed: boolean }) {
  const world = useWorld()
  const preset = useContext(ScreenPresetContext)
  const table = world.tables[tableId]
  const [rootRef, size] = useElementSize()
  const [sheet, setSheet] = useState<'menu' | 'chat' | 'invite' | 'guide' | null>(preset?.sheet ?? null)
  const [selected, setSelected] = useState<string[]>(preset?.selected ?? [])
  const { toast, bubble } = useTableFeedback(table, world.settings.voice, preset)
  const game = table?.game ?? null
  const audioSeat = table ? mySeat(table) : null
  useGameSounds(table ? {
    scope: `practice:${table.id}:${ME_ID}`,
    gameNo: table.gameNo,
    seat: audioSeat,
    phase: game?.phase ?? null,
    hand: game?.hand ?? 0,
    starterId: game?.starter?.id ?? null,
    winner: game?.winner ?? null,
    events: game?.events ?? [],
    actionKey: game ? turnActionKey(
      game.hand, game.phase, audioSeat,
      Boolean(audioSeat && !game.discarded[audioSeat]),
      Boolean(audioSeat && !game.peg.done && game.peg.turn === audioSeat),
      lastItem(game.events)?.id ?? -1,
    ) : null,
  } : null, { enabled: world.settings.sound && !preset, source: table })
  useIncomingMessageSounds(`practice:${tableId}:${ME_ID}`, table?.chat.filter(line => line.from !== ME_ID).map(line => String(line.id)) ?? null,
    { enabled: world.settings.sound && !preset, source: table?.chat })
  const handKey = `${table?.gameNo}:${game?.hand}`
  const lastHand = useRef(handKey)

  // A new deal clears the cards you had picked for the crib.
  useEffect(() => {
    if (lastHand.current === handKey) return
    lastHand.current = handKey
    setSelected([])
  }, [handKey])

  // Use the available window, including Android multi-window, rather than the device model.
  const landscape = size.width >= 600 && size.width > size.height
  const shortLandscape = landscape && size.height < 350
  const compact = size.height < 760
  const boardWidth = landscape ? Math.min(280, Math.max(210, size.width * 0.32)) : size.width
  const playWidth = landscape ? size.width - boardWidth : size.width
  const sizes: Sizes = {
    board: landscape ? 0 : compact ? 164 : 198,
    handCard: landscape ? shortLandscape ? 52 : 62 : compact ? 70 : 82,
    hand: landscape ? shortLandscape ? 94 : 114 : compact ? 136 : 168,
    pileCard: landscape ? shortLandscape ? 34 : 42 : compact ? 52 : 60,
    slotCard: landscape ? shortLandscape ? 30 : 36 : compact ? 46 : 52,
  }

  if (!table) {
    return (
      <div ref={rootRef} className="fs-lodge flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
        <p className="font-garamond text-[26px] font-semibold">This table has closed</p>
        <button type="button" className="fs-btn" onClick={goBack}>
          Back to the lodge
        </button>
      </div>
    )
  }

  const seat = mySeat(table)
  const seated = seat !== null
  const thinking: Player | null =
    game &&
    ((game.phase === 'discard' && !game.discarded.opp) ||
      (game.phase === 'pegging' && !game.peg.done && game.peg.turn === 'opp'))
      ? 'opp'
      : null
  const turn: Player | null = !game
    ? null
    : game.phase === 'pegging' && !game.peg.done
      ? game.peg.turn
      : game.phase === 'discard'
        ? !game.discarded.you
          ? 'you'
          : !game.discarded.opp
            ? 'opp'
            : null
        : null

  const bottomCards: Card[] = !game
    ? []
    : game.phase === 'discard' || game.phase === 'cut'
      ? game.hands.you
      : game.phase === 'pegging'
        ? game.peg.remaining.you
        : game.hands.you
  const discarding = seated && game?.phase === 'discard' && !game.discarded.you
  const myTurn = seated && game?.phase === 'pegging' && !game.peg.done && game.peg.turn === 'you'
  const mustGo = Boolean(myTurn && game && game.peg.remaining.you.length && !canPlay(game.peg.remaining.you, game.peg.count))
  const hintTarget = !seated || !game || table.status === 'waiting' ? null
    : discarding ? selected.length === 2 ? 'action' : 'cards'
    : myTurn ? mustGo ? 'action' : 'play'
    : game.phase === 'show' ? 'continue'
    : game.phase === 'game-over' ? 'rematch'
    : null

  const onCard = (card: Card) => {
    if (!game) return
    if (discarding) {
      sounds.tick()
      setSelected((current) =>
        current.includes(card.id) ? current.filter((id) => id !== card.id) : [...current, card.id].slice(-2),
      )
    } else if (myTurn) {
      act(table.id, { type: 'play', player: 'you', cardId: card.id })
    }
  }

  const continueShow = () => {
    if (!game?.show) return
    act(table.id, game.show.index < 2 ? { type: 'show-next' } : { type: 'next-hand', deck: shuffle(newDeck()) })
  }

  let action: { label: string; icon?: typeof IconCrib; enabled: boolean; urgent?: boolean; run: () => void } | null = null
  if (seated && game) {
    if (game.phase === 'discard') {
      action = game.discarded.you
        ? { label: 'Waiting…', enabled: false, run: () => {} }
        : {
            label: selected.length === 2 ? 'Lay away' : selected.length === 1 ? 'Choose 1 more' : 'Choose 2 cards',
            icon: selected.length === 2 ? IconCrib : undefined,
            enabled: selected.length === 2,
            run: () => act(table.id, { type: 'discard', player: 'you', cardIds: selected }),
          }
    } else if (game.phase === 'cut') {
      action = { label: 'Cutting…', enabled: false, run: () => {} }
    } else if (game.phase === 'pegging') {
      action = {
        label: 'Go',
        icon: IconHand,
        enabled: mustGo,
        urgent: mustGo,
        run: () => act(table.id, { type: 'go', player: 'you' }),
      }
    }
  }

  return (
    <div ref={rootRef} className={`fs-table relative flex min-h-0 flex-1 flex-col ${landscape ? 'is-landscape' : ''} ${shortLandscape ? 'is-short' : ''}`}>
      <div className="fs-walnut relative z-20 shrink-0 shadow-[0_8px_20px_rgb(0_0_0/0.45)]" style={{ paddingTop: framed ? 0 : 'var(--safe-top)' }}>
        {framed && <StatusBar />}
        <GameHeader world={world} table={table} game={game} thinking={thinking} turn={turn} bubble={bubble} />
      </div>

      <div className="fs-table-body" style={landscape ? { gridTemplateColumns: `${boardWidth}px minmax(0, 1fr)` } : undefined}>
      <BoardScene
        table={table}
        game={game}
        height={sizes.board}
        quiet={Boolean(bubble)}
        onBack={goBack}
        onMenu={() => setSheet('menu')}
      />

      <section className="fs-play-surface fs-felt relative flex min-h-0 flex-1 flex-col">
        <div className="fs-rail" />
        {table.status === 'waiting' || !game ? (
          <WaitingRoom world={world} table={table} />
        ) : (
          <>
            <PlayZone game={game} sizes={sizes} width={playWidth} />
            <StatusLine toast={toast} status={statusFor(game, seat, selected.length)} />
            <div className="min-h-0 flex-1" />
            <HandFan
              cards={bottomCards}
              faceDown={!seated}
              selected={selected}
              interactive={Boolean(discarding || myTurn)}
              isPlayable={(card) => !myTurn || cardValueFits(card, game.peg.count)}
              onCard={onCard}
              cardWidth={sizes.handCard}
              height={sizes.hand}
              width={playWidth}
              compact={landscape}
            />
            <div className="fs-table-actions">
              {seated ? (
                <>
                  <button type="button" className="fs-icon-btn" aria-label="Table talk" onClick={() => setSheet('chat')}>
                    <IconChat className="size-5" />
                  </button>
                  <div className="flex flex-1 justify-center">
                    {action && (
                      <button
                        type="button"
                        data-hint-target="action"
                        className={`fs-btn fs-table-primary ${action.urgent ? 'is-urgent' : ''}`}
                        disabled={!action.enabled}
                        onClick={action.run}
                      >
                        {action.icon && <action.icon className="size-4" />}
                        {action.label}
                      </button>
                    )}
                  </div>
                  <button type="button" className="fs-icon-btn" aria-label="Scoring guide" onClick={() => setSheet('guide')}>
                    <IconBook className="size-5" />
                  </button>
                </>
              ) : (
                <>
                  <span className="flex flex-1 items-center gap-2 text-[16px] italic text-ivory/75">
                    <IconEye className="size-4 text-brass-hi" />
                    Watching from the rail{table.watchers > 1 ? ` · ${table.watchers - 1} others` : ''}
                  </span>
                  <button type="button" className="fs-btn fs-btn-ghost fs-btn-sm gap-1.5" onClick={goBack}>
                    <IconLeave className="size-3.5" />
                    Leave
                  </button>
                </>
              )}
            </div>
            {game.phase === 'show' && <ShowPanel game={game} seated={seated} onContinue={continueShow} />}
            {game.phase === 'game-over' && (
              <GameOverPanel
                table={table}
                game={game}
                seat={seat}
                onRematch={() => rematch(table.id)}
                onBracket={() => table.tournamentId && openScreen({ kind: 'tourney', id: table.tournamentId })}
                onLeave={() => (seated ? leaveTable(table.id) : goBack())}
              />
            )}
          </>
        )}
      </section>
      </div>

      <HintSpotlight
        scopeRef={rootRef}
        enabled={world.settings.hints !== false && !sheet && seated}
        target={hintTarget}
        refreshKey={`${table.id}:${table.gameNo}:${game?.phase}:${game?.hand}:${lastItem(game?.events)?.id}:${selected.join(',')}`}
      />
      {sheet === 'menu' && (
        <TableMenu
          world={world}
          table={table}
          seat={seat}
          onClose={() => setSheet(null)}
          onInvite={() => setSheet('invite')}
          onGuide={() => setSheet('guide')}
        />
      )}
      {sheet === 'chat' && <ChatSheet world={world} table={table} onClose={() => setSheet(null)} />}
      {sheet === 'invite' && <InviteToWatchSheet world={world} table={table} onClose={() => setSheet(null)} />}
      {sheet === 'guide' && <ScoringGuide onClose={() => setSheet(null)} />}
    </div>
  )
}
