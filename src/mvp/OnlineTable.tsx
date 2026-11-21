import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage, Me, Member, TableAction, TableSnapshot } from "../../shared/protocol";
import type { Player } from "../game/engine";
import { cardName } from "../game/cards";
import { Board } from "../fireside/Board";
import { PlayingCard } from "../fireside/cards";
import { buzz, speak } from "../fireside/audio";
import { turnActionKey } from "../fireside/gameSoundEvents";
import { useGameSounds, useIncomingMessageSounds } from "../fireside/useGameSounds";
import { HintSpotlight } from "../fireside/hints/HintSpotlight";
import { CoachPanel } from "./CoachPanel";
import {
  IconChevronLeft as IconBack,
  IconChat,
  IconSend,
  IconSliders as IconSettings,
} from "../fireside/icons";
import { ApiFailure, ClubApi, failureMessage, requestId } from "./api";
import { ClubDialog, Empty, ErrorNotice, Initials, timeLabel, useRemote } from "./ui";

const opposite = (seat: Player): Player => (seat === "you" ? "opp" : "you");
export const newerTable = (previous: TableSnapshot | null, next: TableSnapshot) =>
  previous && previous.id === next.id && previous.revision > next.revision ? previous : next;

export function OnlineTable({
  id,
  api,
  me,
  onBack,
  onProfileChange,
}: {
  id: string;
  api: ClubApi;
  me: Me;
  onBack: () => void;
  onProfileChange: () => void;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const load = useCallback(
    (signal: AbortSignal) =>
      api.request<TableSnapshot>(`/api/tables/${encodeURIComponent(id)}`, { signal }),
    [api, id],
  );
  const remote = useRemote(load, 1500, newerTable);
  const table = remote.data;
  const loadChat = useCallback(
    (signal: AbortSignal) =>
      api.request<{ messages: ChatMessage[] }>(`/api/tables/${encodeURIComponent(id)}/chat`, {
        signal,
      }),
    [api, id],
  );
  const chat = useRemote(loadChat, 2500);
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const retry = useRef<(() => Promise<void>) | null>(null);
  const [sheet, setSheet] = useState<"chat" | "menu" | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);
  const [inviteId, setInviteId] = useState("");
  const [friends, setFriends] = useState<Member[]>([]);
  const game = table?.game;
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
                table.availableActions.includes("play") || table.availableActions.includes("go"),
                game.events.at(-1)?.id ?? -1,
              )
            : null,
        }
      : null,
    { enabled: me.settings.sound && !remote.error, source: table, remote: true },
  );
  useIncomingMessageSounds(
    `online:${id}:${me.member.id}`,
    chat.data?.messages
      .filter((message) => message.from.id !== me.member.id)
      .map((message) => message.id) ?? null,
    { enabled: me.settings.sound && !chat.error && !remote.error, source: chat.data, remote: true },
  );
  const lastEvent = useRef<{ table: string; game: number; id: number } | null>(null);
  useEffect(() => {
    if (!game || !table) return;
    const newest = game.events.at(-1)?.id ?? -1;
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
    const spoken = events.filter((event) => event.kind !== "info").at(-1);
    if (me.settings.voice && spoken) speak(spoken.label);
  }, [game, table?.gameNo, me.settings.voice]);
  useEffect(() => {
    setSelected([]);
  }, [game?.hand, game?.phase, id]);
  useEffect(() => {
    if (sheet !== "menu") return;
    void api
      .request<{ friends: Member[] }>("/api/social")
      .then((result) => setFriends(result.friends))
      .catch(() => {});
  }, [sheet, api]);
  const perform = (path: string, body: unknown, leave = false) => {
    const execute = async () => {
      setPending(true);
      setFailure(null);
      try {
        const result = await api.request<TableSnapshot>(path, { method: "POST", body });
        remote.setData((previous) => newerTable(previous, result));
        setSelected([]);
        retry.current = null;
        onProfileChange();
        if (leave) onBack();
      } catch (error) {
        if (error instanceof ApiFailure && error.status === 409) {
          retry.current = null;
          remote.refresh();
          setFailure(
            "The table changed while you were choosing. Check the latest cards and try again.",
          );
        } else {
          retry.current = execute;
          setFailure(failureMessage(error));
        }
      } finally {
        setPending(false);
      }
    };
    retry.current = execute;
    void execute();
  };
  const action = (value: TableAction) => {
    if (!table || pending) return;
    perform(`/api/tables/${encodeURIComponent(id)}/actions`, {
      requestId: requestId(),
      revision: table.revision,
      action: value,
    });
  };
  const mutation = (kind: "join" | "leave" | "rematch") => {
    if (!table || pending) return;
    perform(
      `/api/tables/${encodeURIComponent(id)}/${kind}`,
      { requestId: requestId(), revision: table.revision },
      kind === "leave",
    );
  };
  if (!table)
    return (
      <section className="club-page">
        <button className="club-text-button" onClick={onBack}>
          Back to tables
        </button>
        <h1>Opening the table…</h1>
        <ErrorNotice message={remote.error} onRetry={remote.refresh} />
      </section>
    );
  const seat = table.seat;
  const own = seat ?? "you";
  const rival = opposite(own);
  const can = (name: string) =>
    !pending &&
    !remote.error &&
    table.availableActions.includes(name as TableSnapshot["availableActions"][number]);
  const name = (player: Player) => table.players[player]?.displayName ?? "Open seat";
  const pegs = game
    ? { you: game.pegs[own], opp: game.pegs[rival] }
    : { you: { a: 0, b: -1 }, opp: { a: 0, b: -1 } };
  const status = !game
    ? "Invite a friend to take the other seat."
    : game.phase === "discard"
      ? can("discard")
        ? selected.length === 2
          ? "Two cards selected. Tap Lay away."
          : `Choose ${selected.length === 1 ? "one more card" : "two cards"} for ${game.dealer === seat ? "your" : `${name(game.dealer)}’s`} crib.`
        : "Waiting for the other player to lay away."
      : game.phase === "cut"
        ? "Cutting the starter…"
        : game.phase === "pegging"
          ? game.turn === seat
            ? can("go")
              ? "No card fits. Say Go."
              : "Your turn. Tap a card to play."
            : `${name(game.turn ?? rival)} to play.`
          : game.phase === "show"
            ? "Count the hand together."
            : `${name(game.winner ?? own)} wins.`;
  const hintTarget =
    !seat || !game || table.status === "closed"
      ? null
      : game.phase === "discard" && can("discard")
        ? selected.length === 2
          ? "action"
          : "cards"
        : game.phase === "pegging" && can("go")
          ? "action"
          : game.phase === "pegging" && can("play") && table.legalCardIds.length > 0
            ? "play"
            : game.phase === "show" && can("continue")
              ? "continue"
              : game.phase === "game-over" && !table.tournamentId && can("rematch")
                ? "rematch"
                : null;
  return (
    <section ref={rootRef} className="club-game" data-felt={me.settings.felt}>
      <header className="club-game-header fs-walnut">
        <button className="club-icon-button" aria-label="Back to tables" onClick={onBack}>
          <IconBack />
        </button>
        <div className="club-score">
          <Initials name={name(rival)} />
          <div>
            <span>
              {name(rival)}
              {game?.dealer === rival && <small>Dealer</small>}
              {game?.phase === "pegging" && (
                <small>
                  {game.handCounts[rival]} card{game.handCounts[rival] === 1 ? "" : "s"} left
                </small>
              )}
            </span>
            <strong>{game?.scores[rival] ?? 0}</strong>
          </div>
        </div>
        <span className="club-versus">to {table.target}</span>
        <div className="club-score is-you">
          <div>
            <span>
              {seat ? "You" : name(own)}
              {game?.dealer === own && <small>Dealer</small>}
            </span>
            <strong>{game?.scores[own] ?? 0}</strong>
          </div>
        </div>
        <button
          className="club-icon-button"
          aria-label="Table options"
          onClick={() => setSheet("menu")}
        >
          <IconSettings />
        </button>
      </header>
      <div className="club-game-body">
        <aside className="club-board-scene">
          <h1>{table.name}</h1>
          <div className="club-board-wrap">
            <Board pegs={pegs} target={table.target} />
          </div>
          <span>{seat ? "Live two-player table" : "Watching from the rail"}</span>
        </aside>
        <div className="club-playing fs-felt">
          <ErrorNotice
            message={failure ?? remote.error}
            onRetry={
              failure
                ? retry.current
                  ? () => {
                      void retry.current?.();
                    }
                  : remote.refresh
                : remote.refresh
            }
          />
          {game ? (
            <>
              <div className="club-play-zone">
                <div className="club-count">
                  <strong>{game.count}</strong>
                  <span>Count</span>
                </div>
                <div className="club-played" aria-label="Cards played">
                  {(game.sequence.length ? game.sequence : game.previous)
                    .slice(-4)
                    .map((item, index) => (
                      <PlayingCard key={`${index}-${item.card.id}`} card={item.card} width={50} />
                    ))}
                </div>
                <div className="club-starter">
                  <PlayingCard card={game.starter} faceDown={!game.starter} width={50} />
                  <span>Starter</span>
                </div>
              </div>
              <p className="club-game-status" aria-live="polite" data-hint-context>
                {pending ? "Sending your move…" : status}
                {game.phase === "pegging" &&
                  game.events.filter((event) => event.kind !== "info").at(-1) && (
                    <small>
                      {game.events.filter((event) => event.kind !== "info").at(-1)?.label}
                    </small>
                  )}
              </p>
              <div
                className="club-hand"
                aria-label={seat ? "Your hand" : "Hidden hand"}
                data-hint-target="cards"
              >
                {seat
                  ? game.ownHand.map((card) => (
                      <button
                        key={card.id}
                        className={`club-card-button ${selected.includes(card.id) ? "is-selected" : ""}`}
                        aria-label={cardName(card)}
                        aria-pressed={selected.includes(card.id)}
                        data-hint-target={
                          can("play") && table.legalCardIds.includes(card.id) ? "play" : undefined
                        }
                        disabled={
                          !(can("discard") || (can("play") && table.legalCardIds.includes(card.id)))
                        }
                        onClick={() =>
                          can("discard")
                            ? setSelected((current) =>
                                current.includes(card.id)
                                  ? current.filter((value) => value !== card.id)
                                  : [...current, card.id].slice(-2),
                              )
                            : action({ type: "play", cardId: card.id })
                        }
                      >
                        <PlayingCard card={card} width={68} selected={selected.includes(card.id)} />
                      </button>
                    ))
                  : Array.from({ length: game.handCounts[own] }, (_, index) => (
                      <PlayingCard key={index} width={54} faceDown />
                    ))}
              </div>
              <div className="club-game-actions">
                <button
                  className="club-icon-button"
                  aria-label="Table chat"
                  onClick={() => setSheet("chat")}
                >
                  <IconChat />
                </button>
                <div>
                  {table.availableActions.includes("discard") && (
                    <button
                      className="fs-btn"
                      data-hint-target="action"
                      disabled={!can("discard") || selected.length !== 2}
                      onClick={() => action({ type: "discard", cardIds: selected })}
                    >
                      {selected.length === 2
                        ? "Lay away"
                        : `Choose ${2 - selected.length} card${selected.length ? "" : "s"}`}
                    </button>
                  )}
                  {table.availableActions.includes("go") && (
                    <button
                      className="fs-btn"
                      data-hint-target="action"
                      disabled={!can("go")}
                      onClick={() => action({ type: "go" })}
                    >
                      Go
                    </button>
                  )}
                  {!seat && <span className="club-muted">Hands stay private</span>}
                </div>
                {table.seat ? (
                  <CoachPanel table={table} me={me} api={api} onOpenChange={setCoachOpen} />
                ) : (
                  <span className="club-hand-number">Hand {game.hand}</span>
                )}
              </div>
              {game.phase === "show" && game.show && (
                <div className="club-counting" role="region" aria-label="Hand counting">
                  <div>
                    <h2>
                      {game.show.step.isCrib
                        ? `${name(game.show.step.owner)}’s crib`
                        : `${name(game.show.step.owner)}’s hand`}
                    </h2>
                    <p>
                      <strong>{game.show.step.score.total}</strong> points · count{" "}
                      {game.show.index + 1} of 3
                    </p>
                    <div className="club-show-cards">
                      {game.show.step.cards.map((card) => (
                        <PlayingCard key={card.id} card={card} width={46} />
                      ))}
                      <PlayingCard card={game.starter} width={46} />
                    </div>
                    {seat ? (
                      <button
                        className="fs-btn"
                        data-hint-target="continue"
                        disabled={!can("continue")}
                        onClick={() => action({ type: "continue" })}
                      >
                        {table.acknowledged.includes(seat)
                          ? "Waiting for your partner"
                          : game.show.index === 2
                            ? "Next hand"
                            : "Continue"}
                      </button>
                    ) : (
                      <p className="club-muted">The players are counting.</p>
                    )}
                  </div>
                  <ol>
                    {game.show.step.score.items.map((item, index) => (
                      <li key={index}>
                        <span>{item.kind.charAt(0).toUpperCase() + item.kind.slice(1)}</span>
                        <strong>+{item.points}</strong>
                      </li>
                    ))}
                    {!game.show.step.score.items.length && <li>No points this hand.</li>}
                  </ol>
                </div>
              )}
              {game.phase === "game-over" && (
                <div className="club-game-over">
                  <h2>{game.winner === seat ? "You win" : `${name(game.winner ?? own)} wins`}</h2>
                  <p>
                    {game.scores.you} — {game.scores.opp}
                    {table.endReason === "forfeit" ? " · Forfeit" : ""}
                  </p>
                  {seat && !table.tournamentId && (
                    <button
                      className="fs-btn"
                      data-hint-target="rematch"
                      disabled={!can("rematch")}
                      onClick={() => mutation("rematch")}
                    >
                      {table.rematchRequested.includes(seat)
                        ? "Rematch requested"
                        : "Request rematch"}
                    </button>
                  )}
                  <button className="club-text-button" onClick={onBack}>
                    Back to tables
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="club-waiting">
              <h2>{table.status === "closed" ? "This table is closed" : "A seat by the fire"}</h2>
              <p>{status}</p>
              {can("join") && (
                <button className="fs-btn" onClick={() => mutation("join")}>
                  Take the seat
                </button>
              )}
              {seat && (
                <button className="fs-btn" onClick={() => setSheet("menu")}>
                  Invite a friend
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <HintSpotlight
        scopeRef={rootRef}
        enabled={
          me.settings.hints !== false &&
          !sheet &&
          !coachOpen &&
          !pending &&
          !failure &&
          !remote.error &&
          Boolean(seat)
        }
        target={hintTarget}
        refreshKey={`${table.id}:${table.revision}:${selected.join(",")}`}
      />
      {sheet === "chat" && (
        <TableChat api={api} table={table} me={me} remote={chat} onClose={() => setSheet(null)} />
      )}
      {sheet === "menu" && (
        <ClubDialog title="At this table" onClose={() => setSheet(null)}>
          <p>
            {table.name} · {table.visibility} · to {table.target}
          </p>
          <button className="fs-btn" onClick={() => setSheet("chat")}>
            <IconChat /> Open table chat
          </button>
          {seat && table.status === "waiting" && (
            <form
              className="club-form"
              onSubmit={async (event) => {
                event.preventDefault();
                setPending(true);
                setFailure(null);
                try {
                  await api.request(`/api/tables/${id}/invites`, {
                    method: "POST",
                    body: { memberId: inviteId },
                  });
                  setInviteId("");
                  setSheet(null);
                } catch (error) {
                  setFailure(failureMessage(error));
                } finally {
                  setPending(false);
                }
              }}
            >
              <label>
                Invite a friend
                <select
                  value={inviteId}
                  onChange={(event) => setInviteId(event.target.value)}
                  required
                >
                  <option value="">Choose a friend</option>
                  {friends
                    .filter(
                      (friend) =>
                        friend.id !== table.players.you?.id && friend.id !== table.players.opp?.id,
                    )
                    .map((friend) => (
                      <option key={friend.id} value={friend.id}>
                        {friend.displayName}
                      </option>
                    ))}
                </select>
              </label>
              <button className="fs-btn" disabled={pending || !inviteId}>
                Send invitation
              </button>
            </form>
          )}
          <p className="club-muted">
            {table.spectators
              ? "Spectators can watch public play. Hidden hands stay private."
              : "Spectators are not allowed."}
          </p>
          <label className="club-code">
            Table code
            <input value={table.id} readOnly onFocus={(event) => event.target.select()} />
          </label>
          {navigator.clipboard && (
            <button
              className="club-text-button"
              onClick={() => {
                void navigator.clipboard
                  .writeText(table.id)
                  .catch(() => setFailure("Select and copy the table code above."));
              }}
            >
              Copy table code
            </button>
          )}
          {seat && table.availableActions.includes("leave") && (
            <button
              className="club-danger"
              disabled={pending}
              onClick={() => {
                if (
                  window.confirm(
                    game?.phase !== "game-over" && game
                      ? "Leave this game? Leaving awards a forfeit to your opponent."
                      : "Leave this table?",
                  )
                )
                  mutation("leave");
              }}
            >
              Leave table{game?.phase !== "game-over" && game ? " and forfeit" : ""}
            </button>
          )}
          <ErrorNotice message={failure} />
        </ClubDialog>
      )}
    </section>
  );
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
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<{ requestId: string; text: string } | null>(
    null,
  );
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [remote.data?.messages.at(-1)?.id]);
  const send = async (payload: { requestId: string; text: string }) => {
    setPending(true);
    setError(null);
    try {
      await api.request(`/api/tables/${table.id}/chat`, { method: "POST", body: payload });
      setDraft("");
      setFailedMessage(null);
      remote.refresh();
    } catch (failure) {
      setFailedMessage(payload);
      setError(failureMessage(failure));
    } finally {
      setPending(false);
    }
  };
  return (
    <ClubDialog
      title="Table talk"
      onClose={onClose}
      footer={
        <form
          className="club-composer"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim() && !pending && !failedMessage)
              void send({ requestId: requestId(), text: draft.trim() });
          }}
        >
          <input
            aria-label="Message"
            placeholder="Message the table…"
            value={draft}
            maxLength={240}
            onChange={(event) => setDraft(event.target.value)}
            disabled={pending || Boolean(failedMessage)}
            enterKeyHint="send"
          />
          <button
            className="fs-btn"
            aria-label="Send message"
            disabled={pending || !draft.trim() || Boolean(failedMessage)}
          >
            <IconSend />
          </button>
        </form>
      }
    >
      <ErrorNotice
        message={error ?? remote.error}
        onRetry={
          failedMessage
            ? () => {
                void send(failedMessage);
              }
            : remote.refresh
        }
      />
      {failedMessage && (
        <button
          className="club-text-button"
          onClick={() => {
            setFailedMessage(null);
            setError(null);
          }}
        >
          Discard unsent message
        </button>
      )}
      <div className="club-messages" role="log" aria-live="polite" aria-label="Table messages">
        {remote.data?.messages.map((message) => (
          <article key={message.id} className={message.from.id === me.member.id ? "is-mine" : ""}>
            <header>
              <strong>{message.from.id === me.member.id ? "You" : message.from.displayName}</strong>
              <time>{timeLabel(message.createdAt)}</time>
            </header>
            <p>{message.text}</p>
          </article>
        ))}
        {remote.data && !remote.data.messages.length && (
          <Empty title="Say hello">Wish your partner good luck.</Empty>
        )}
        <div ref={end} />
      </div>
    </ClubDialog>
  );
}
