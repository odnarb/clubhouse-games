import { lastItem } from "../last-item";
import { countsManually } from "../../shared/table-rules";
import { TournamentRuleFields } from "../fireside/TournamentRuleFields";
import { useGameNavigation, useKeepTableAwake, useTableBack } from "../use-game-navigation";
import { ConfirmPlay, usePeggingChoice } from "../fireside/table/ConfirmPlay";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ChatMessage, Me, Member, TableAction, TableSnapshot } from "../../shared/protocol";
import { other, type Player } from "../game/engine";
import { BoardScene, HandFan, PlayZone, SeatHeader, SpectatorPlays, StatusLine, type TablePlayer } from "../fireside/table/parts";
import { ChatPhrases, GameOverPanel, HandScoreReview, InvitePlayerRow, ScoringGuide, ShowPanel, TableActions, TableFacts, WaitingSeats, type TableReturnAction } from "../fireside/table/panels";
import { memberPortrait, RowList, Sheet } from "../fireside/ui";
import { tableStatus } from "../fireside/table/table-status";
import { useTableLayout } from "../fireside/table/useTableLayout";
import { useHandOrder } from "../fireside/table/useHandOrder";
import { toggleCribCard } from "../fireside/table/crib-selection";
import { ArrangeHand } from "../fireside/table/ArrangeHand";
import { DEFAULT_TURN_CLOCK } from "../../shared/turn-clock";
import { ClockAgreement } from "../fireside/table/TurnClockControls";
import { WinningPoints } from "../fireside/table/WinningPoints";
import { MemberAtTable } from "./MemberAtTable";
import { OpponentPing } from "./OpponentPing";
import { TablePingNotice } from "./TablePingNotice";
import { useHandDeal } from "../fireside/table/HandDeal";
import { countActor, CountReceipt, ManualCountPanel } from "../fireside/table/ManualCountPanel";
import { awaitsTableAction } from "../fireside/table/TurnName";
import { buzz, speak } from "../fireside/audio";
import { turnActionKey } from "../fireside/gameSoundEvents";
import { useGameSounds, useIncomingMessageSounds } from "../fireside/useGameSounds";
import { HintSpotlight } from "../fireside/hints/HintSpotlight";
import { CoachPanel, TABLE_COACH_LAUNCHER_ENABLED } from "./CoachPanel";
import { TablePreferences } from "./TablePreferences";
import { TableShare } from "./TableShare";
import { CloseWaitingAction, TableExitConfirmation } from "../fireside/table/TableExitConfirmation";
import {
  IconChevronLeft as IconBack,
  IconChat,
  IconFriends,
  IconSend,
  IconCrib,
  IconSliders,
} from "../fireside/icons";
import { ApiFailure, ClubApi, requestId } from "./api";
import { ErrorNotice, timeLabel, useRemote } from "./ui";
import { useRetryableAction } from "./useRetryableAction";
import { sendTableAction } from "./table-action";
import { SeatRecoveryNotice } from "./SeatRecoveryNotice";
import { ChatControls, useTableChatPreferences } from "../fireside/table/chat-preferences";


export const newerTable = (previous: TableSnapshot | null, next: TableSnapshot) =>
  previous && previous.id === next.id && previous.revision > next.revision ? previous : next;

type ExitKind = "close" | "forfeit";
type ExitPrompt = { kind: ExitKind; gameNo: number; fromBack?: boolean };
type TableSheet = "chat" | "menu" | "invite" | "invite-watch" | "guide" | ExitPrompt;

export function OnlineTable({
  id,
  watchOnly = false,
  api,
  me,
  onBack,
  returnAction,
  onOpenBracket,
  onWatching,
  onProfileChange,
  onSettingsChange,
}: {
  id: string;
  watchOnly?: boolean;
  api: ClubApi;
  me: Me;
  onBack: () => void;
  returnAction: TableReturnAction;
  onOpenBracket: (id: string) => void;
  onWatching: (tableId: string | null) => void;
  onProfileChange: () => void;
  onSettingsChange: (me: Me) => void;
}) {
  const backLabel = returnAction.label;
  const load = useCallback(
    (signal: AbortSignal) =>
      api.request<TableSnapshot>(`/api/tables/${encodeURIComponent(id)}${watchOnly ? "?view=watch" : ""}`, { signal }),
    [api, id, watchOnly],
  );
  const remote = useRemote(load, 1500, newerTable);
  const table = remote.data;
  useEffect(() => {
    onWatching(table?.seat === null ? id : null);
  }, [id, table?.seat, onWatching]);
  const [sheet, setSheet] = useState<TableSheet | null>(null);
  const loadChat = useCallback(
    (signal: AbortSignal) =>
      api.request<{ messages: ChatMessage[] }>(`/api/tables/${encodeURIComponent(id)}/chat`, {
        signal,
      }),
    [api, id],
  );
  const chatOpen = sheet === "chat";
  const chatPrefs = useTableChatPreferences(me.member.id, table?.quickMatch);
  const chat = useRemote(
    table && chatPrefs.mode !== "off" && (chatOpen || me.settings.sound) ? loadChat : null,
    chatOpen ? 2500 : 12000,
  );
  const [selected, setSelected] = useState<string[]>([]);
  const operation = useRetryableAction();
  const settingsChange = useRetryableAction();
  const { busy: pending, error: failure } = operation;
  const [coachOpen, setCoachOpen] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const game = table?.game;
  useKeepTableAwake(!!table?.seat && table.status === "playing");
  const pegChoice = usePeggingChoice(`${id}:${table?.gameNo}:${game?.hand}:${game?.phase}:${lastItem(game?.events)?.id}`);
  const { rootRef, landscape, shortLandscape, bodyStyle, handWidth, sizes } = useTableLayout();
  const hostWaiting = !!table?.seat && table.hostId === me.member.id && table.status === "waiting";
  const inviteSheet = !table?.seat || table.tournamentId || table.hostId !== me.member.id ? null
    : hostWaiting ? "invite" : table.status === "playing" && table.spectators ? "invite-watch" : null;
  const exitKind: ExitKind | null = !table?.seat || !table.availableActions.includes("leave") ? null
    : hostWaiting ? "close" : table.status === "playing" ? "forfeit" : null;
  const backExitKind = exitKind === "close" || table?.quickMatch ? exitKind : null;
  // An invitation or a confirmation for the waiting room cannot carry into the game.
  const activeSheet = sheet && typeof sheet === "object" && (sheet.kind !== exitKind || sheet.gameNo !== table?.gameNo)
    ? null : (sheet === "invite" || sheet === "invite-watch") && sheet !== inviteSheet ? null : sheet;
  const submittedExit = useRef<(ExitPrompt & { tableId: string }) | null>(null);
  const requestBack = () => {
    if (table && backExitKind) setSheet({ kind: backExitKind, gameNo: table.gameNo, fromBack: true });
    else onBack();
  };
  // A poll may see our exit before its response arrives, including after a dropped connection.
  useEffect(() => {
    if (!table || !sheet || activeSheet) return;
    const submitted = submittedExit.current;
    submittedExit.current = null;
    setSheet(null);
    if (submitted?.tableId !== table.id || submitted.gameNo !== table.gameNo) return;
    const settled = submitted.kind === "close" ? table.status === "closed"
      : table.status === "finished" && table.endReason === "forfeit" && !!table.seat && game?.winner === other(table.seat);
    if (settled) {
      onProfileChange();
      onBack();
    }
  }, [table, sheet, activeSheet, game, onBack, onProfileChange]);
  useTableBack(backExitKind && !activeSheet && !coachOpen && !profileId ? requestBack : null);
  const hand = useHandOrder(table?.seat ? `live:${me.member.id}:${id}` : null,
    `${table?.gameNo}:${game?.hand}`, table?.seat && game ? game.ownHand : []);
  useGameNavigation(table?.status === "playing" && !activeSheet && !coachOpen && !profileId);
  const dealing = useHandDeal(`online:${id}:${me.member.id}`, table?.gameNo ?? 0, game);
  useGameSounds(
    table
      ? {
          scope: `online:${table.id}:${me.member.id}`,
          gameNo: table.gameNo,
          seat: table.seat,
          phase: game?.phase ?? null,
          hand: game?.hand ?? 0,
          starterId: game?.starter?.id ?? null,
          winner: game?.winner ?? null,
          events: game?.events ?? [],
          actionKey: game
            ? turnActionKey(
                game.hand,
                game.phase,
                table.seat,
                table.availableActions.includes("discard"),
                table.availableActions.includes("play"),
                lastItem(game.events)?.id ?? -1,
                game.pendingCount,
              )
            : null,
        }
      : null,
    { enabled: me.settings.sound && !remote.error, source: table, remote: true },
  );
  useIncomingMessageSounds(
    `online:${id}:${me.member.id}:${chatPrefs.filterKey}`,
    chat.data?.messages
      .filter((message) => message.from.id !== me.member.id && chatPrefs.visible(message.from.id, message.text))
      .map((message) => message.id) ?? null,
    { enabled: me.settings.sound && !chat.error && !remote.error, source: chat.data, remote: true },
  );
  const lastEvent = useRef<{ table: string; game: number; id: number } | null>(null);
  useEffect(() => {
    if (!game || !table) return;
    const newest = lastItem(game.events)?.id ?? -1;
    const previous = lastEvent.current;
    lastEvent.current = { table: table.id, game: table.gameNo, id: newest };
    if (!previous || previous.table !== table.id || previous.game !== table.gameNo) return;
    const events = game.events.filter((event) => event.id > previous.id);
    if (!events.length) return;
    if (events.some((event) => event.points > 0)) {
      buzz(28);
    } else if (events.some((event) => event.kind === "card")) {
      buzz(12);
    }
    const spoken = lastItem(events.filter((event) => event.kind === "show"));
    if (me.settings.voice && spoken) speak(spoken.label);
  }, [game, table?.gameNo, me.settings.voice]);
  useLayoutEffect(() => {
    setSelected([]);
  }, [game?.hand, game?.phase, table?.gameNo, id]);
  const perform = (send: () => Promise<TableSnapshot>) => {
    void operation.run(
      async () => {
        try {
          return await send();
        } catch (error) {
          if (error instanceof ApiFailure && error.status === 409) remote.refresh();
          throw error;
        }
      },
      (result) => {
        remote.setData((previous) => newerTable(previous, result));
        setSelected([]);
        onProfileChange();
      },
    );
  };
  const action = (value: TableAction) => {
    if (!table || pending) return;
    const input = { requestId: requestId(), revision: table.revision, action: value };
    perform(() => sendTableAction(api, table, input));
  };
  const mutation = (kind: "join" | "rematch") => {
    if (!table || pending) return;
    const body = { requestId: requestId(), revision: table.revision };
    perform(() => api.request<TableSnapshot>(`/api/tables/${encodeURIComponent(id)}/${kind}`, { method: "POST", body }));
  };
  const changeSettings = (route: "rules" | "clock" | "clock/respond", fields: Record<string, unknown>) => {
    if (!table || settingsChange.busy) return;
    const body = { requestId: requestId(), revision: table.revision, ...fields };
    void settingsChange.run(async () => {
      try {
        return await api.request<TableSnapshot>(`/api/tables/${encodeURIComponent(table.id)}/${route}`, { method: "POST", body });
      } catch (error) {
        if (error instanceof ApiFailure && error.status === 409) remote.refresh();
        throw error;
      }
    }, result => remote.setData(previous => newerTable(previous, result)));
  };
  if (!table)
    return (
      <div ref={rootRef} className="fs-lodge club-page">
        <button className="club-text-button" onClick={onBack}>
          {backLabel}
        </button>
        <h1>Opening the table…</h1>
        <ErrorNotice message={remote.error} onRetry={remote.refresh} />
      </div>
    );
  const seat = table.seat;
  const editRules = !!seat && table.status === "waiting" && !table.quickMatch && !table.tournamentId && table.hostId === me.member.id;
  const playingCards = !!seat && !!game && !game.pendingCount && ["discard", "cut", "pegging"].includes(game.phase);
  const own = seat ?? "you";
  const rival = other(own);
  const inviteLabel = inviteSheet === "invite-watch" ? "Invite to watch" : "Invite a friend";
  const can = (name: string) =>
    !pending &&
    !remote.error &&
    table.availableActions.includes(name as TableSnapshot["availableActions"][number]);
  const name = (player: Player) => table.players[player]?.displayName ?? "Open seat";
  const awaits = (player: Player) => Boolean(!dealing && !pending && !remote.error && table.status === "playing" && game &&
    awaitsTableAction(game, player, game.handCounts[player] ? game.turn : null, !table.acknowledged.includes(player)));
  const pegs = game
    ? { you: game.pegs[own], opp: game.pegs[rival] }
    : { you: { a: 0, b: -1 }, opp: { a: 0, b: -1 } };
  const names = { you: seat === "you" ? "You" : name("you"), opp: seat === "opp" ? "You" : name("opp") };
  const playerView = (player: Player): TablePlayer => {
    const member = table.players[player];
    return {
      name: names[player],
      onProfile: member ? () => setProfileId(member.id) : undefined,
      deal: dealing && game ? { player, dealer: game.dealer } : undefined,
      ping: seat && player === rival && member && game && table.status === "playing" ?
        <OpponentPing key={id + ":" + table.gameNo} api={api} table={table} enabled={!dealing && !remote.error}
          name={member.displayName} onRefresh={remote.refresh} /> : undefined,
      person: member ? memberPortrait(member) : undefined,
      active: awaits(player),
      dealer: game?.dealer === player,
      deadline: table.turnDeadlines?.[player],
      score: table.scores[player],
      held: dealing ? 6 : game && game.phase !== "show" && game.phase !== "game-over" ? game.handCounts[player] : null,
    };
  };
  const peggingEvent = game?.phase === "pegging" && !game.lastCount &&
    (game.sequence.length || game.previous.length || game.starter?.rank === 11)
    ? lastItem(game.events.filter((event) => event.kind !== "info"))
    : undefined;
  const discarding = !!game && !dealing && can("discard");
  const toggleDiscard = (id: string) => setSelected(toggleCribCard(selected, id));
  const status = game ? tableStatus({
    phase: game.phase, seat, names, dealer: game.dealer, discarded: game.discarded,
    chosen: game.ownHand.filter(card => selected.includes(card.id)), turn: game.turn,
    count: game.count, winner: game.winner,
  }) : "";
  const hintTarget =
    !seat || !game || table.status === "closed"
      ? null
      : game.pendingCount
        ? countActor(game.pendingCount) === seat ? "manual-count" : null
      : game.phase === "discard" && can("discard")
        ? selected.length === 2
          ? "action"
          : "cards"
        : game.phase === "pegging" && can("play") && table.legalCardIds.length > 0
            ? pegChoice.chosen ? "action" : "play"
          : game.phase === "show" && can("continue")
            ? "continue"
            : game.phase === "game-over" && !table.tournamentId && can("rematch")
              ? "rematch"
              : null;
  const tableActions = (
    <TableActions onBack={requestBack} onChat={() => setSheet("chat")} onGuide={() => setSheet("guide")} onSettings={() => setSheet("menu")}
      coach={TABLE_COACH_LAUNCHER_ENABLED && playingCards && table.status === "playing" && !table.rules && !table.tournamentId &&
        <CoachPanel compact table={table} api={api} onOpenChange={setCoachOpen} />}>
      {backExitKind === "close" && <CloseWaitingAction quick={table.quickMatch} disabled={!can("leave")} onClick={requestBack} />}
      {playingCards && !dealing && table.availableActions.includes("discard") && selected.length === 2 &&
        <button className="fs-btn fs-table-primary" data-hint-target="action" disabled={!can("discard")}
          onClick={() => action({ type: "discard", cardIds: selected })}><IconCrib className="size-4" /> Discard</button>}
      {playingCards && can("play") && pegChoice.chosen && table.legalCardIds.includes(pegChoice.chosen.id) &&
        <ConfirmPlay card={pegChoice.chosen} onConfirm={() => pegChoice.commitChosen(card => action({ type: "play", cardId: card.id }))} />}
    </TableActions>
  );
  const errorNotice = (
    <ErrorNotice
      message={failure ?? remote.error}
      onRetry={failure
        ? operation.canRetry ? () => void operation.retry() : undefined
        : remote.refresh}
    />
  );
  const result = game?.phase === "game-over" && (
    <>
      {errorNotice}
      <GameOverPanel table={table} career={table.matchCareer}
        game={{ names, scores: game.scores, winner: game.winner, target: table.target, lastCount: game.lastCount }}
        seat={seat} forfeit={table.endReason === "forfeit" || table.endReason === "disconnect"}
        disconnect={table.endReason === "disconnect"}
        onRematch={seat && !table.tournamentId && (table.rematchRequested.includes(seat) || table.availableActions.includes("rematch"))
          ? () => mutation("rematch") : undefined}
        onBracket={onOpenBracket}
        rematchLabel="Request rematch" rematchRequested={!!seat && table.rematchRequested.includes(seat)}
        rematchDisabled={!can("rematch")} returnAction={returnAction} onReturn={onBack}>
        {tableActions}
      </GameOverPanel>
    </>
  );
  const reviewId = `table121.winning-points.live:${me.member.id}:${id}:${table.gameNo}`;
  const surface = result && game ? (seat && (seat === game.winner || !!game.show?.step.score) && table.endReason === "completed" ?
    <WinningPoints key={reviewId} storageKey={reviewId} viewer={seat} actions={tableActions} game={{ ...game, step: game.show?.step, review: game.show?.review }} names={names}>
      {result}
    </WinningPoints> : result) : (
    <>
      <div className="fs-walnut relative z-20 shrink-0 shadow-[0_8px_20px_rgb(0_0_0/0.45)]" style={{ paddingTop: "var(--safe-top)" }}>
        <SeatHeader table={table} far={playerView(rival)} near={playerView(own)} watching={!seat && !!game}
          onReviewClock={seat && table.clockProposal && table.clockProposal.by !== seat ? () => setSheet("menu") : undefined}
          duration={table.turnClock?.seconds} ring={me.settings.sound && table.turnClock?.bell === true} />
      </div>
      {errorNotice}
      {table.recovery && !remote.error && <SeatRecoveryNotice key={table.recovery.absent + ":" + table.recovery.deadline}
        api={api} tableId={table.id} recovery={table.recovery} missing={names[table.recovery.absent]}
        present={names[other(table.recovery.absent)]} onRefresh={remote.refresh} />}
      <div className="fs-table-body" style={bodyStyle} data-count-view={game?.pendingCount ? 'manual' : game?.phase === 'show' ? 'show' : undefined}>
        <BoardScene table={table} pegs={pegs} height={sizes.board} watching={!seat && !!game} />
        <section key={`${id}:${table.gameNo}:${game?.hand ?? 0}`} className="fs-play-surface fs-felt relative flex min-h-0 flex-1 flex-col"
          data-seated-play={playingCards}
          data-card-play={!!game && !game.pendingCount && ["discard", "pegging", "cut"].includes(game.phase)}>
          <div className="fs-rail" />
          {game?.pendingCount ? (
            <ManualCountPanel
              key={`${game.hand}:${game.pendingCount.stage}:${game.pendingCount.source}:${lastItem(game.events)?.id}:${game.show?.index}`}
              count={game.pendingCount}
              receipt={game.lastCount}
              seat={seat}
              name={name}
              hand={game.hand}
              starter={game.starter}
              show={game.show ? { index: game.show.index, cards: game.show.step.cards } : null}
              sequence={game.sequence}
              runningTotal={game.count}
              lastCard={!game.handCounts.you && !game.handCounts.opp}
              disabled={operation.canRetry || !can(game.pendingCount.stage === "declare" ? "declare-count" : "claim-muggins")}
              onAction={(type, points) => action({ type, points })}
            />
          ) : game ? (
            <>
              <PlayZone phase={game.phase} peg={game} starter={game.starter} near={own}
                cribCount={2 * (Number(game.discarded.you) + Number(game.discarded.opp))}
                cribOwner={names[game.dealer]} names={names} sizes={sizes} />
              <StatusLine status={dealing ? "Dealing…" : pending ? "Sending your move…" : status}
                recap={game.phase === "pegging" ? { events: game.events, names,
                  sequence: game.sequence.length ? game.sequence : game.previous } : undefined}
                toast={peggingEvent ? { id: peggingEvent.id, who: names[peggingEvent.player], text: peggingEvent.label, points: peggingEvent.points } : null}
                receipt={game.phase === "pegging" && game.lastCount ? <CountReceipt receipt={game.lastCount} name={name} atTable={{ seat, dealer: game.dealer }} /> : null} />
              {playingCards ? <>
                <div className="fs-hand-spacer min-h-0 flex-1" />
                <HandFan cards={hand.ordered} deal={dealing ? { player: own, dealer: game.dealer } : undefined} onMove={hand.move} selected={discarding ? selected : pegChoice.chosen ? [pegChoice.chosen.id] : []} selecting={discarding}
                  interactive={discarding || can("play")}
                  isPlayable={card => discarding ? selected.length < 2 || selected.includes(card.id) : table.legalCardIds.includes(card.id)}
                  onCard={card => discarding ? toggleDiscard(card.id) : pegChoice.choose(card, value => action({ type: "play", cardId: value.id }))}
                  cardWidth={sizes.handCard} height={sizes.hand} width={handWidth} compact={landscape} />
              </> : !seat && <SpectatorPlays phase={game.phase} peg={game} names={names} />}
              {game.phase === "show" && game.show?.step.score && (game.show.review?.length ?
                <HandScoreReview key={game.hand} steps={game.show.review} names={names} viewer={seat}
                  manual={countsManually(table.rules)} starter={game.starter}
                  onReady={seat ? () => action({ type: "continue" }) : undefined}
                  disabled={!can("continue")} waitingForOpponent={Boolean(seat && table.acknowledged.includes(seat))} /> :
                <ShowPanel index={game.show.index} step={{ ...game.show.step, score: game.show.step.score }}
                  names={names} viewer={seat} manual={countsManually(table.rules)} receipt={game.lastCount} starter={game.starter}
                  onContinue={seat ? () => action({ type: "continue" }) : undefined}
                  disabled={!can("continue")} waitingForOpponent={Boolean(seat && table.acknowledged.includes(seat))}
                  watchLabel="The players are counting." />)}
            </>
          ) : (
            <div className="fs-waiting-room fs-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-5">
              {table.status === "closed" ? <h2 className="text-center font-garamond text-[28px] font-semibold">This table is closed</h2> :
                <WaitingSeats table={table} host={table.players.you ? memberPortrait(table.players.you) : undefined}
                  hostName={names.you}
                  invited={Boolean(table.pendingInviteeIds?.length)}
                  seatTitle={table.pendingInviteeIds?.length ? "Invitation sent" : "Open seat"} />}
              <div className="mt-4 flex justify-center gap-3">
              {can("join") && (
                <button className="fs-btn" onClick={() => mutation("join")}>
                  Take a seat
                </button>
              )}
              {inviteSheet && (
                <button className="fs-btn" onClick={() => setSheet(inviteSheet)}>
                  {inviteLabel}
                </button>
              )}
              </div>
            </div>
          )}
        </section>
      </div>
      {tableActions}
    </>
  );
  return (
    <div ref={rootRef} className={`fs-table relative flex min-h-0 flex-1 flex-col ${landscape ? "is-landscape" : ""} ${shortLandscape ? "is-short" : ""}`}>
      {surface}
      <HintSpotlight
        scopeRef={rootRef}
        enabled={
          me.settings.hints !== false &&
          !activeSheet &&
          !dealing &&
          !coachOpen && !profileId &&
          !pending &&
          !failure &&
          !remote.error &&
          Boolean(seat)
        }
        target={hintTarget}
        refreshKey={`${table.id}:${table.revision}:${selected.join(",")}`}
      />
      <TablePingNotice table={table} me={me} />
      {profileId && <MemberAtTable key={profileId} api={api} memberId={profileId} self={profileId === me.member.id} onClose={() => setProfileId(null)} />}
      {activeSheet === "guide" && <ScoringGuide onClose={() => setSheet(null)} />}
      {activeSheet === "chat" && (
        <TableChat api={api} table={table} me={me} remote={chat} onClose={() => setSheet(null)} />
      )}
      {activeSheet === "menu" && (
        <Sheet title="Table settings" icon={IconSliders} onClose={() => setSheet(null)}>
          {seat && table.status === "playing" && <ArrangeHand cards={hand.ordered} onMove={hand.move} />}
          <TableFacts table={table} showRules={!editRules} />
          {editRules && <TournamentRuleFields rules={table.rules} disabled={settingsChange.busy || !!remote.error}
            onChange={rules => changeSettings("rules", { rules: rules ?? null })} />}
          <ClockAgreement value={table.turnClock ?? DEFAULT_TURN_CLOCK} quick={!!table.quickMatch && table.status === "playing"}
            seat={seat} name={name} proposal={table.clockProposal} busy={settingsChange.busy || !!remote.error}
            editable={!table.tournamentId && (table.status === "waiting" || table.status === "playing") &&
              (table.quickMatch ? table.status === "playing" : table.hostId === me.member.id)}
            onChange={settings => changeSettings("clock", {settings})}
            onRespond={(proposalId,accept) => changeSettings("clock/respond", {proposalId,accept})} />
          <ErrorNotice message={settingsChange.error} onRetry={settingsChange.canRetry ? () => void settingsChange.retry() : undefined} />
          <TablePreferences api={api} me={me} onChange={onSettingsChange}
            showHints={!!seat && (table.status === "waiting" || table.status === "playing")} />
          <div className="club-table-links">
            {inviteSheet && <button onClick={() => setSheet(inviteSheet)}><IconFriends />{inviteLabel}</button>}
            {!backExitKind && <button className="fs-table-return-link" onClick={onBack} aria-label={backLabel} aria-describedby={seat && table.status === "playing" ? "table-return-note" : undefined}>
              <IconBack /><span>{backLabel}</span>{seat && table.status === "playing" && <span className="sr-only" id="table-return-note">You keep your seat.</span>}
            </button>}
          </div>
          {table.status !== "closed" && <TableShare table={table} compact />}
          {exitKind && <div className="club-table-exit-row">
            <button className="club-table-exit" disabled={!can("leave")}
              onClick={() => setSheet({ kind: exitKind, gameNo: table.gameNo })}>
              {table.quickMatch ? (exitKind === "forfeit" ? "Forfeit and leave…" : "Cancel search…")
                : (exitKind === "forfeit" ? "Forfeit game…" : "Close table…")}
            </button>
          </div>}
        </Sheet>
      )}
      {(activeSheet === "invite" || activeSheet === "invite-watch") && (
        <Sheet title={inviteLabel} icon={IconFriends} onClose={() => setSheet(null)}>
          <TableInvitation api={api} table={table} />
          <TableShare table={table} />
        </Sheet>
      )}
      {activeSheet && typeof activeSheet === "object" && (
        <ConfirmExit api={api} table={table} kind={activeSheet.kind} opponentName={name(rival)}
          unavailable={!!remote.error} refresh={remote.refresh}
          onSubmit={() => { submittedExit.current = { ...activeSheet, tableId: table.id }; }}
          onCancel={() => { submittedExit.current = null; setSheet(null); }}
          onDismiss={() => { submittedExit.current = null; setSheet(activeSheet.fromBack ? null : "menu"); }}
          onComplete={(result) => {
            submittedExit.current = null;
            remote.setData((previous) => newerTable(previous, result));
            onProfileChange();
            setSheet(null);
            onBack();
          }} />
      )}
    </div>
  );
}

function ConfirmExit({ api, table, kind, opponentName, unavailable, refresh, onSubmit, onCancel, onDismiss, onComplete }: {
  api: ClubApi; table: TableSnapshot; kind: ExitKind; opponentName: string; unavailable: boolean;
  refresh: () => void; onSubmit: () => void; onCancel: () => void; onDismiss: () => void; onComplete: (result: TableSnapshot) => void;
}) {
  const operation = useRetryableAction();
  const confirm = () => {
    onSubmit();
    const body = { requestId: requestId(), revision: table.revision };
    void operation.run(async () => {
      try {
        return await api.request<TableSnapshot>(`/api/tables/${encodeURIComponent(table.id)}/leave`, { method: "POST", body });
      } catch (error) {
        if (error instanceof ApiFailure && error.status === 409) refresh();
        throw error;
      }
    }, onComplete);
  };
  return <TableExitConfirmation kind={kind} quickMatch={table.quickMatch} tableName={table.name} opponentName={opponentName}
    elimination={!!table.tournamentId}
    onCancel={onCancel} onDismiss={onDismiss} onConfirm={confirm} busy={operation.busy}
    disabled={unavailable || operation.canRetry || operation.busy}>
    <ErrorNotice message={operation.error ?? (unavailable ? "Reconnecting to the table…" : null)}
      onRetry={operation.canRetry ? () => void operation.retry() : undefined} />
  </TableExitConfirmation>;
}

function TableInvitation({ api, table }: { api: ClubApi; table: TableSnapshot }) {
  const [sent, setSent] = useState<{ revision: number; ids: string[] }>({ revision: table.revision, ids: [] });
  const load = useCallback(
    (signal: AbortSignal) => api.request<{ friends: Member[] }>("/api/social", { signal }),
    [api],
  );
  const friends = useRemote(load, 30000);
  const operation = useRetryableAction();
  const eligibleFriends = friends.data?.friends.filter(
    (friend) => friend.id !== table.players.you?.id && friend.id !== table.players.opp?.id,
  );
  return <>
    {!eligibleFriends && !friends.error && <p role="status">Loading friends…</p>}
    {eligibleFriends?.length === 0 && <p>Add a friend in Friends to invite them to this table.</p>}
    {!!eligibleFriends?.length && <RowList>
      {eligibleFriends.map(friend => <InvitePlayerRow key={friend.id}
          person={memberPortrait(friend)} presence={friend.online ? "online" : "offline"}
        invited={Boolean(table.pendingInviteeIds?.includes(friend.id)) ||
          ((table.status !== "waiting" || sent.revision === table.revision) && sent.ids.includes(friend.id))} disabled={operation.busy}
        onInvite={() => {
          const body = { memberId: friend.id, requestId: requestId() };
          void operation.run(() => api.request(`/api/tables/${table.id}/invites`, { method: "POST", body }),
            () => setSent(previous => ({
              revision: table.revision,
              ids: [...(table.status !== "waiting" || previous.revision === table.revision ? previous.ids : []), friend.id],
            })));
        }} />)}
    </RowList>}
    <ErrorNotice message={operation.error} onRetry={operation.canRetry ? () => void operation.retry() : undefined} />
    <ErrorNotice message={friends.error} onRetry={friends.refresh} />
  </>;
}

function TableChat({
  api,
  table,
  me,
  remote,
  onClose,
}: {
  api: ClubApi;
  table: TableSnapshot;
  me: Me;
  remote: { data: { messages: ChatMessage[] } | null; error: string | null; refresh: () => void };
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const prefs = useTableChatPreferences(me.member.id, table.quickMatch);
  const watchingTournament = !table.seat && table.status === "playing" && !!(table.tournamentId || table.rules);
  const canSend = table.status !== "closed" && !watchingTournament && prefs.mode !== "off";
  const messages = remote.data?.messages.filter(m => prefs.visible(m.from.id, m.text));
  const operation = useRetryableAction();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [lastItem(messages)?.id]);
  useEffect(() => { operation.clear(); }, [prefs.mode, watchingTournament, operation.clear]);
  const send = (text: string) => {
    if (!text.trim() || operation.busy || operation.canRetry || !canSend || !prefs.visible(me.member.id, text.trim())) return;
    const body = { requestId: requestId(), text: text.trim() };
    void operation.run(
      () => api.request(`/api/tables/${table.id}/chat`, { method: "POST", body }),
      () => { if (draft === text) setDraft(""); remote.refresh(); },
    );
  };
  return (
    <Sheet title="Table chat" icon={IconChat} onClose={onClose}
      footer={canSend && prefs.mode === "everyone" && (
        <form className="fs-chat-composer" onSubmit={(event) => { event.preventDefault(); send(draft); }}
        >
          <input
            className="fs-input" aria-label="Message"
            placeholder="Message the table…"
            value={draft}
            maxLength={240}
            onChange={(event) => {
              setDraft(event.target.value);
              operation.clear();
            }}
            disabled={operation.busy || operation.canRetry}
            enterKeyHint="send"
          />
          <button
            className="fs-btn fs-chat-send"
            aria-label="Send message"
            disabled={operation.busy || !draft.trim() || operation.canRetry}
          >
            <IconSend className="size-5" />
          </button>
        </form>
      )}
    >
      <ChatControls prefs={prefs} />
      {watchingTournament && <p className="club-muted">Spectators can read chat during tournament play.</p>}
      <ErrorNotice
        message={table.status === "closed" ? remote.error : operation.error ?? remote.error}
        onRetry={
          table.status !== "closed" && operation.error
            ? operation.canRetry
              ? () => void operation.retry()
              : undefined
            : remote.refresh
        }
      />
      {canSend && operation.canRetry && (
        <button
          className="club-text-button"
          onClick={() => {
            setDraft("");
            operation.clear();
          }}
        >
          Discard unsent message
        </button>
      )}
      <div className="fs-chat-history" role="log" aria-live="polite" aria-label="Table messages">
        {messages?.map((message) => (
          <article key={message.id} className={`fs-chat-message ${message.from.id === me.member.id ? "is-mine" : ""}`}>
            <header className="flex items-center gap-2"><span className="fs-label">{message.from.id === me.member.id ? "You" : message.from.displayName}</span>
              <time className="ml-auto text-xs text-ivory/65" dateTime={message.createdAt}>{timeLabel(message.createdAt)}</time>
              {message.from.id !== me.member.id && <button type="button" className="club-text-button" aria-label={"Mute " + message.from.displayName}
                onClick={() => prefs.mute(message.from.id, message.from.displayName)}>Mute</button>}
            </header>
            <p>{message.text}</p>
          </article>
        ))}
        {messages && !messages.length && prefs.mode !== "off" && (
          <p className="club-muted">{table.status === "closed" ? "No messages at this table." : "No messages yet."}</p>
        )}
        <div ref={end} />
      </div>
      {canSend && <ChatPhrases onSend={send} disabled={operation.busy || operation.canRetry} />}
    </Sheet>
  );
}
