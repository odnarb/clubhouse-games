import { useDeviceMemberId } from '../../display-settings'
import { lastItem } from '../../last-item'
import { countsManually } from '../../../shared/table-rules'
import { useGameNavigation, useKeepTableAwake, useTableBack } from '../../use-game-navigation'
import { ConfirmPlay, usePeggingChoice } from './ConfirmPlay'
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Card } from '../../game/cards'
import { cardValueFits, nextHandAction, other, scoreOf, type GameEvent, type GameState, type Player } from '../../game/engine'
import { reviewedShowSteps } from '../../game/score-review'
import { act, closeWaitingTable, forfeitGame, goBack, ME_ID, mySeat, openScreen, openTab, rematch, useWorld, type Table } from '../../online/world'
import { buzz, speak } from '../audio'
import { turnActionKey } from '../gameSoundEvents'
import { useTableChatPreferences } from './chat-preferences'
import { useGameSounds, useIncomingMessageSounds } from '../useGameSounds'
import { HintSpotlight } from '../hints/HintSpotlight'
import { IconCrib } from '../icons'
import { ScreenPresetContext, type ScreenPreset } from '../preview'
import { ChatSheet, GameOverPanel, HandScoreReview, InviteToWatchSheet, ScoringGuide, TableActions, TableMenu, WaitingRoom } from './panels'
import { BoardScene, GameHeader, HandFan, PlayZone, SpectatorPlays, StatusBar, StatusLine, type Bubble, type Toast } from './parts'
import { countActor, CountReceipt, ManualCountPanel } from './ManualCountPanel'
import { tableStatus } from './table-status'
import { useTableLayout } from './useTableLayout'
import { useHandOrder } from './useHandOrder'
import { toggleCribCard } from './crib-selection'
import { ArrangeHand } from './ArrangeHand'
import { WinningPoints } from './WinningPoints'
import { matchCareerReceipt } from '../../../shared/career'
import { ProfileCard, ProfileStats } from '../screens/ProfileCard'
import { Sheet } from '../ui'
import { secondaryHandle } from '../../member-labels'
import { useHandDeal } from './HandDeal'
import { CloseWaitingAction, TableExitConfirmation } from './TableExitConfirmation'

function reactionTo(event: GameEvent, game: GameState): { seat: Player; text: string } | null {
  if (game.rules) return null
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
  const timers = useRef(new Set<number>())
  const seen = useRef({ key: '', id: -1 })
  const chatSeen = useRef(-1)
  const chatPrefs = useTableChatPreferences(useDeviceMemberId(), table?.quickMatch)
  const game = table?.game ?? null
  const key = table ? `${table.id}:${table.gameNo}:${game?.hand}` : ''

  useLayoutEffect(() => {
    queue.current = []
    showing.current = false
    seen.current = { key: '', id: -1 }
    setToast(preset?.toast ?? null)
    setBubble(preset?.bubble ?? null)
    return () => {
      for (const id of timers.current) window.clearTimeout(id)
      timers.current.clear()
    }
  }, [key, preset])

  const later = useCallback((callback: () => void, delay: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id)
      callback()
    }, delay)
    timers.current.add(id)
  }, [])

  const pump = useCallback(() => {
    if (showing.current) return
    const next = queue.current.shift()
    if (!next) {
      setToast(null)
      return
    }
    showing.current = true
    setToast(next)
    later(
      () => {
        showing.current = false
        pump()
      },
      next.who ? 1800 : 3200,
    )
  }, [later])

  const say = useCallback((seat: Player, text: string) => {
    const id = Date.now() + Math.random()
    setBubble({ id, seat, text })
    later(() => setBubble((current) => (current?.id === id ? null : current)), 2600)
  }, [later])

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
        later(() => {
          buzz(14)
        }, 150)
      }
      const reaction = reactionTo(event, game)
      const speaker = reaction && table?.seats[reaction.seat]
      if (reaction && speaker && chatPrefs.visible(speaker, reaction.text)) later(() => say(reaction.seat, reaction.text), 500)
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
    }
    pump()
  }, [game, key, voice, pump, say, later])

  const chat = table?.chat
  const seatOf = useCallback((from: string): Player => (table?.seats.you === from ? 'you' : 'opp'), [table?.seats.you])
  useEffect(() => {
    const last = chat?.[chat.length - 1]
    if (!last || last.id <= chatSeen.current) return
    const firstLook = chatSeen.current === -1
    chatSeen.current = last.id
    if (!chatPrefs.visible(last.from, last.text) || (firstLook && Date.now() - last.at > 4000)) return
    say(seatOf(last.from), last.text)
  }, [chat, say, seatOf, chatPrefs])

  return { toast, bubble }
}

export function TableScreen({ tableId, framed }: { tableId: string; framed: boolean }) {
  const world = useWorld()
  const preset = useContext(ScreenPresetContext)
  const table = world.tables[tableId]
  const [sheet, setSheet] = useState<'menu' | 'chat' | 'invite' | 'guide' | null>(preset?.sheet ?? null)
  const [pendingExit, setPendingExit] = useState<{ kind: 'close' | 'forfeit'; gameNo: number } | null>(null)
  const [selected, setSelected] = useState<string[]>(preset?.selected ?? [])
  const { toast, bubble } = useTableFeedback(table, world.settings.voice, preset)
  const [profileId, setProfileId] = useState<string | null>(null)
  const person = profileId ? world.people[profileId] : null
  const game = table?.game ?? null
  const { rootRef, landscape, shortLandscape, bodyStyle, handWidth, sizes } = useTableLayout()
  const dealing = useHandDeal(`practice:${tableId}`, table?.gameNo ?? 0, game, !preset)
  const audioSeat = table ? mySeat(table) : null
  useKeepTableAwake(!preset && !!audioSeat && table?.status === 'playing')
  const pegChoice = usePeggingChoice(`${tableId}:${table?.gameNo}:${game?.hand}:${game?.phase}:${game?.nextEventId}`)
  const exitKind = !table || !audioSeat ? null : table.status === 'playing' ? 'forfeit'
    : table.status === 'waiting' && table.host === ME_ID ? 'close' : null
  const confirmOnBack = !!exitKind && (exitKind === 'close' || !!table?.quickMatch)
  const confirming = pendingExit?.kind === exitKind && pendingExit?.gameNo === table?.gameNo ? pendingExit : null
  const requestExit = () => {
    if (table && exitKind) setPendingExit({ kind: exitKind, gameNo: table.gameNo })
  }
  const requestBack = () => {
    if (confirmOnBack) requestExit()
    else goBack()
  }
  useTableBack(!preset && confirmOnBack && !sheet && !person && !confirming ? requestBack : null)
  useGameNavigation(!preset && table?.status === 'playing' && !sheet && !person && !confirming)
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
      game.pendingCount,
    ) : null,
  } : null, { enabled: world.settings.sound && !preset, source: table })
  const chatPrefs = useTableChatPreferences(useDeviceMemberId(), table?.quickMatch)
  useIncomingMessageSounds(`practice:${tableId}:${ME_ID}:${chatPrefs.filterKey}`, table?.chat.filter(line => line.from !== ME_ID && chatPrefs.visible(line.from, line.text)).map(line => String(line.id)) ?? null,
    { enabled: world.settings.sound && !preset, source: table?.chat })
  const handKey = `${tableId}:${table?.gameNo}:${game?.hand}`
  const bottomCards = !game || !audioSeat ? []
    : game.phase === 'pegging' ? game.peg.remaining[audioSeat] : game.hands[audioSeat]
  const hand = useHandOrder(audioSeat && !preset ? `offline:${tableId}` : null, handKey, bottomCards)
  const lastHand = useRef(handKey)

  // A new deal clears the cards you had picked for the crib.
  useLayoutEffect(() => {
    if (lastHand.current === handKey) return
    lastHand.current = handKey
    setSelected([])
  }, [handKey])

  if (!table) {
    return (
      <div ref={rootRef} className="fs-lodge flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
        <p className="font-garamond text-[26px] font-semibold">This table has closed</p>
        <button type="button" className="fs-btn" onClick={() => openTab('tables')}>
          Back to tables
        </button>
      </div>
    )
  }

  const seat = mySeat(table)
  const seated = seat !== null
  const playingCards = seated && !!game && !game.pendingCount && ['discard', 'cut', 'pegging'].includes(game.phase)
  const counter = game?.pendingCount ? countActor(game.pendingCount) : null

  const discarding = seated && !dealing && game?.phase === 'discard' && !game.discarded.you
  const myTurn = seated && game?.phase === 'pegging' && !game.peg.done && game.peg.turn === 'you'
  const hintTarget = !seated || !game || table.status === 'waiting' ? null
    : counter ? counter === seat ? 'manual-count' : null
    : discarding ? selected.length === 2 ? 'action' : 'cards'
    : myTurn ? pegChoice.chosen ? 'action' : 'play'
    : game.phase === 'show' ? 'continue'
    : game.phase === 'game-over' ? 'rematch'
    : null

  const onCard = (card: Card) => {
    if (!game) return
    if (discarding) {
      setSelected(toggleCribCard(selected, card.id))
    } else if (myTurn) {
      pegChoice.choose(card, value => act(table.id, { type: 'play', player: 'you', cardId: value.id }))
    }
  }

  const readyForNextHand = () => {
    if (!game || game.show?.index !== 2 || game.pendingCount) return
    act(table.id, nextHandAction(game, !!(table.rules || table.tournamentId)))
  }

  const tableActions = (
    <TableActions onBack={requestBack} onChat={() => setSheet('chat')} onGuide={() => setSheet('guide')} onSettings={() => setSheet('menu')}>
      {exitKind === 'close' && <CloseWaitingAction quick={table.quickMatch} onClick={requestExit} />}
      {playingCards && discarding && selected.length === 2 &&
        <button type="button" data-hint-target="action" className="fs-btn fs-table-primary"
          onClick={() => act(table.id, { type: 'discard', player: 'you', cardIds: selected })}>
          <IconCrib className="size-4" /> Discard
        </button>}
      {playingCards && myTurn && pegChoice.chosen && <ConfirmPlay card={pegChoice.chosen}
        onConfirm={() => pegChoice.commitChosen(value => act(table.id, { type: 'play', player: 'you', cardId: value.id }))} />}
    </TableActions>
  )

  const result = game?.phase === 'game-over' && (
    <GameOverPanel
      table={table}
      game={{ names: game.names, scores: { you: scoreOf(game, 'you'), opp: scoreOf(game, 'opp') },
        winner: game.winner, target: game.target, lastCount: game.lastCount }}
      seat={seat}
      practice career={seat ? matchCareerReceipt(game, seat, table.endReason) : null}
      forfeit={table.endReason === 'forfeit'}
      onRematch={() => rematch(table.id)}
      onBracket={id => openScreen({ kind: 'tourney', id })}
      onReturn={() => openTab('tables')}
    >{tableActions}</GameOverPanel>
  )
  const reviewId = `table121.winning-points.practice:${tableId}:${table.gameNo}`
  const surface = result && game ? (seat && (seat === game.winner || game.show) && table.endReason !== 'forfeit' ?
    <WinningPoints key={reviewId} storageKey={reviewId} viewer={seat} actions={tableActions} game={{ ...game, sequence: game.peg.sequence, previous: game.peg.previous,
      step: game.show?.steps[game.show.index], review: reviewedShowSteps(game) }} names={game.names}>{result}</WinningPoints> : result) : (
    <>
      <div className="fs-walnut relative z-20 shrink-0 shadow-[0_8px_20px_rgb(0_0_0/0.45)]" style={{ paddingTop: framed ? 0 : 'var(--safe-top)' }}>
        {framed && <StatusBar />}
        <GameHeader world={world} table={table} game={game} dealing={dealing} soundEnabled={world.settings.sound && !preset} bubble={bubble} onProfile={setProfileId}
          onReviewClock={seat && table.clockProposal && table.clockProposal.by !== seat ? () => setSheet('menu') : undefined} />
      </div>

      <div className="fs-table-body" style={bodyStyle} data-count-view={game?.pendingCount ? 'manual' : game?.phase === 'show' ? 'show' : undefined}>
      <BoardScene
        table={table}
        pegs={game?.pegs}
        height={sizes.board}
        quiet={Boolean(bubble)}
        watching={!seat && Boolean(game)}
      />

      <section key={handKey} className="fs-play-surface fs-felt relative flex min-h-0 flex-1 flex-col"
        data-seated-play={playingCards}
        data-card-play={Boolean(game && !game.pendingCount && (game.phase === 'discard' || game.phase === 'pegging' || game.phase === 'cut'))}>
        <div className="fs-rail" />
        {table.status === 'waiting' || !game ? (
          seated ? <WaitingRoom world={world} table={table} /> :
            <p className="m-auto px-5 text-center text-lg">Waiting for both players to sit down.</p>
        ) : game.pendingCount ? (
          <ManualCountPanel
            key={`${game.hand}:${game.pendingCount.stage}:${game.pendingCount.source}:${game.nextEventId}:${game.show?.index}`}
            count={game.pendingCount}
            receipt={game.lastCount}
            seat={seat}
            name={player => game.names[player]}
            hand={game.hand}
            starter={game.starter}
            show={game.show ? { index: game.show.index, cards: game.show.steps[game.show.index].cards } : null}
            sequence={game.peg.sequence}
            runningTotal={game.peg.count}
            lastCard={!game.peg.remaining.you.length && !game.peg.remaining.opp.length}
            disabled={!seat}
            onAction={(type, points) => Boolean(seat && act(table.id, { type, player: seat, points }))}
          />
        ) : (
          <>
            <PlayZone phase={game.phase} peg={game.peg} starter={game.starter} cribCount={game.crib.length}
              cribOwner={game.names[game.dealer]} names={game.names} sizes={sizes} />
            <StatusLine toast={dealing ? null : toast} status={dealing ? 'Dealing…' : tableStatus({
              phase: game.phase, seat, names: game.names, dealer: game.dealer, discarded: game.discarded,
              chosen: bottomCards.filter(card => selected.includes(card.id)), turn: game.peg.done ? null : game.peg.turn,
              count: game.peg.count, winner: game.winner,
            })}
              recap={game.phase === 'pegging' ? { events: game.events, names: game.names,
                sequence: game.peg.sequence.length ? game.peg.sequence : game.peg.previous } : undefined}
              receipt={game.phase === 'pegging' && game.lastCount
                ? <CountReceipt receipt={game.lastCount} name={player => game.names[player]} atTable={{ seat, dealer: game.dealer }} /> : null} />
            {playingCards ? <>
              <div className="fs-hand-spacer min-h-0 flex-1" />
              <HandFan
                cards={hand.ordered} deal={dealing ? { player: seat!, dealer: game.dealer } : undefined}
                onMove={hand.move}
                selected={discarding ? selected : pegChoice.chosen ? [pegChoice.chosen.id] : []}
                selecting={Boolean(discarding)}
                interactive={Boolean(discarding || myTurn)}
                isPlayable={(card) => discarding
                  ? selected.length < 2 || selected.includes(card.id)
                  : !myTurn || cardValueFits(card, game.peg.count)}
                onCard={onCard}
                cardWidth={sizes.handCard}
                height={sizes.hand}
                width={handWidth}
                compact={landscape}
              />
            </> : !seated && <SpectatorPlays phase={game.phase} peg={game.peg} names={game.names} />}
            {game.phase === 'show' && game.show && <HandScoreReview key={handKey} practice={!table.rules && !table.tournamentId}
              steps={reviewedShowSteps(game)} names={game.names} starter={game.starter} viewer={seat} manual={countsManually(game.rules)}
              onReady={seated ? readyForNextHand : undefined} />}
          </>
        )}
      </section>
      </div>
      {tableActions}
    </>
  )

  return (
    <div ref={rootRef} className={`fs-table relative flex min-h-0 flex-1 flex-col ${landscape ? 'is-landscape' : ''} ${shortLandscape ? 'is-short' : ''}`}>
      {surface}
      <HintSpotlight
        scopeRef={rootRef}
        enabled={world.settings.hints !== false && !sheet && !person && !confirming && seated && !dealing}
        target={hintTarget}
        refreshKey={`${table.id}:${table.gameNo}:${game?.phase}:${game?.hand}:${lastItem(game?.events)?.id}:${selected.join(',')}`}
      />
      {person && <Sheet title={profileId === ME_ID ? 'Your profile' : 'Player profile'} onClose={() => setProfileId(null)}>
        <ProfileCard person={person} detail={secondaryHandle({ displayName: person.name, handle: person.handle })}
          badge={profileId === ME_ID ? 'Offline practice' : 'Practice opponent'} />
        {profileId === ME_ID ? <ProfileStats stats={world.stats} /> : <p className="fs-table-profile-place">{person.place}</p>}
      </Sheet>}
      {confirming && <TableExitConfirmation kind={confirming.kind} quickMatch={table.quickMatch} tableName={table.name}
        opponentName={seat ? game?.names[other(seat)] : undefined}
        elimination={Boolean(table.tournamentId)}
        onCancel={() => { setPendingExit(null); setSheet(null) }}
        onDismiss={() => setPendingExit(null)}
        onConfirm={() => {
          const left = confirming.kind === 'close'
            ? closeWaitingTable(table.id) : forfeitGame(table.id, confirming.gameNo)
          setPendingExit(null)
          if (left) goBack()
        }} />}
      {sheet === 'menu' && !confirming && (
        <TableMenu
          arrange={seat && table.status === 'playing' && <ArrangeHand cards={hand.ordered} onMove={hand.move} />}
          world={world}
          table={table}
          seat={seat}
          onClose={() => setSheet(null)}
          onInvite={() => setSheet('invite')}
          onExit={exitKind ? requestExit : undefined}
          onBack={confirmOnBack ? undefined : () => table.tournamentId ? openScreen({ kind: 'tourney', id: table.tournamentId }) : openTab('tables')}
        />
      )}
      {sheet === 'chat' && <ChatSheet world={world} table={table} onClose={() => setSheet(null)} />}
      {sheet === 'invite' && <InviteToWatchSheet world={world} table={table} onClose={() => setSheet(null)} />}
      {sheet === 'guide' && <ScoringGuide onClose={() => setSheet(null)} />}
    </div>
  )
}
