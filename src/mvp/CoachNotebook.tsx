import { lastItem } from "../last-item";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CoachGameReview,
  CoachNotebook as NotebookData,
  CoachNotebookEntry,
  Me,
} from "../../shared/protocol";
import { cardName } from "../game/cards";
import { PlayingCard } from "../fireside/cards";
import { IconChevronLeft, IconChevronRight } from "../fireside/icons";
import { ClubApi, failureMessage } from "./api";
import { Empty, ErrorNotice, useRemote } from "./ui";

const dateLabel = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export function CoachNotebook({
  api,
  me,
  onMembership,
}: {
  api: ClubApi;
  me: Me;
  onMembership?: () => void;
}) {
  if (me.membership.tier !== "pro")
    return (
      <section className="notebook" aria-labelledby="notebook-title">
        <h1 id="notebook-title">Coaching notebook</h1>
        <p className="notebook-intro">
          A place to return to the decisions that taught you something.
        </p>
        <div className="notebook-locked re-felt-panel">
          <h3>Included with Club Pro</h3>
          <p>
            Revisit your saved advice, bookmark useful positions, and keep private notes. Review
            recorded decisions after a casual game.
          </p>
          <p>Paid plans are still in preview. Local Pro test members can use the notebook now.</p>
          {onMembership && (
            <button className="re-button-secondary" onClick={onMembership}>
              Explore membership
            </button>
          )}
        </div>
      </section>
    );
  return <Notebook api={api} />;
}

function Notebook({ api }: { api: ClubApi }) {
  const [bookmarked, setBookmarked] = useState(false);
  const [pages, setPages] = useState<string[]>([]);
  const cursor = lastItem(pages) ?? "";
  const [selected, setSelected] = useState<CoachNotebookEntry | null>(null);
  const [review, setReview] = useState<CoachNotebookEntry | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const load = useCallback(
    (signal: AbortSignal) =>
      api.request<NotebookData>(
        `/api/coach/notebook?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}${bookmarked ? "&bookmarked=true" : ""}`,
        { signal },
      ),
    [api, cursor, bookmarked],
  );
  const remote = useRemote(load, 60000);
  const goBack = useCallback(() => {
    if (selected) setSelected(null);
    else setReview(null);
  }, [selected]);
  useEffect(() => {
    if (!selected && !review) return;
    const back = (event: Event) => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      goBack();
    };
    document.addEventListener("table121:back", back, true);
    return () => document.removeEventListener("table121:back", back, true);
  }, [selected, review, goBack]);
  const open = (entry: CoachNotebookEntry) => {
    setSelected(entry);
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ block: "start" }));
  };
  return (
    <section className="notebook" aria-labelledby="notebook-title" ref={listRef}>
      <h1 id="notebook-title">Coaching notebook</h1>
      <p className="notebook-intro">
        Your decisions. Your notes. A little more understanding each time.
      </p>
      {selected ? (
        <Decision
          key={selected.id}
          entry={selected}
          api={api}
          onBack={goBack}
          fromReview={Boolean(review)}
          onSaved={(entry) => {
            setSelected(entry);
            remote.refresh();
          }}
          onReview={() => {
            setReview(selected);
            setSelected(null);
          }}
        />
      ) : review ? (
        <GameReview api={api} entry={review} onBack={() => setReview(null)} onOpen={open} />
      ) : (
        <>
          <div className="notebook-filters" role="group" aria-label="Notebook filter">
            <button
              aria-pressed={!bookmarked}
              onClick={() => {
                setBookmarked(false);
                setPages([]);
              }}
            >
              All decisions
            </button>
            <button
              aria-pressed={bookmarked}
              onClick={() => {
                setBookmarked(true);
                setPages([]);
              }}
            >
              Bookmarked
            </button>
          </div>
          <ErrorNotice message={remote.error} onRetry={remote.refresh} />
          {remote.loading && !remote.data && <p role="status">Opening your notebook…</p>}
          {remote.data &&
            (remote.data.entries.length ? (
              <DecisionList entries={remote.data.entries} onOpen={open} />
            ) : (
              <Empty
                title={bookmarked ? "Keep a useful decision close" : "Your first page is waiting"}
              >
                {bookmarked
                  ? "Open a saved decision and bookmark it to find it here."
                  : "Ask the AI coach during a casual game. Your advice is saved here automatically, ready to revisit without spending another analysis."}
              </Empty>
            ))}
          {(pages.length > 0 || remote.data?.nextCursor) && (
            <div className="notebook-pagination">
              <button
                className="re-button-secondary"
                disabled={!pages.length || remote.loading}
                onClick={() => setPages((previous) => previous.slice(0, -1))}
              >
                <IconChevronLeft />
                Newer
              </button>
              <span>Page {pages.length + 1}</span>
              <button
                className="re-button-secondary"
                disabled={!remote.data?.nextCursor || remote.loading}
                onClick={() => {
                  if (remote.data?.nextCursor)
                    setPages((previous) => [...previous, remote.data!.nextCursor!]);
                }}
              >
                Older
                <IconChevronRight />
              </button>
            </div>
          )}
          <p className="notebook-footnote">
            Saved privately to this player account. Revisiting advice does not use your monthly
            allowance. Tournament and rated play are excluded.
          </p>
        </>
      )}
    </section>
  );
}

function DecisionList({
  entries,
  onOpen,
}: {
  entries: CoachNotebookEntry[];
  onOpen: (entry: CoachNotebookEntry) => void;
}) {
  return (
    <div className="notebook-ledger">
      {entries.map((entry) => (
        <button className="notebook-row" key={entry.id} onClick={() => onOpen(entry)}>
          <span className="notebook-row-meta">
            {entry.phase === "discard" ? "Discard" : "Pegging"} · {dateLabel(entry.createdAt)}
            {entry.bookmarked && <span className="notebook-bookmark">Bookmarked</span>}
          </span>
          <strong>{entry.advice.headline}</strong>
          <span className="notebook-row-bottom">
            <span>
              {entry.tableName} · {entry.completed ? "Game complete" : "Saved advice"}
            </span>
            <IconChevronRight />
          </span>
        </button>
      ))}
    </div>
  );
}

function chosenLabel(entry: CoachNotebookEntry) {
  const action = entry.chosenAction;
  if (!action) return "Your choice was not recorded for this position.";
  if (action.type === "go") return "You called Go.";
  const ids = action.type === "play" ? [action.cardId] : action.cardIds;
  const names = ids.map((id) => {
    const card = entry.ownHand.find((item) => item.id === id);
    return card ? cardName(card) : "a card";
  });
  return `You ${action.type === "play" ? "played" : "discarded"} ${names.join(" and ")}.`;
}

function Decision({
  entry,
  api,
  onBack,
  onSaved,
  onReview,
  fromReview,
}: {
  entry: CoachNotebookEntry;
  api: ClubApi;
  onBack: () => void;
  onSaved: (entry: CoachNotebookEntry) => void;
  onReview: () => void;
  fromReview: boolean;
}) {
  const draftKey = `table121.coach-draft:${entry.id}`;
  const [note, setNote] = useState(() => {
    try {
      return sessionStorage.getItem(draftKey) ?? entry.note;
    } catch {
      return entry.note;
    }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const save = async (body: { note?: string; bookmarked?: boolean }) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.request<CoachNotebookEntry>(
        `/api/coach/notebook/${encodeURIComponent(entry.id)}`,
        { method: "PATCH", body },
      );
      if (!alive.current) return;
      if (body.note !== undefined) {
        setNote(updated.note);
        try {
          sessionStorage.removeItem(draftKey);
        } catch {
          /* Saved on the server. */
        }
      }
      onSaved(updated);
      setNotice(
        body.note !== undefined
          ? "Note saved."
          : updated.bookmarked
            ? "Decision bookmarked."
            : "Bookmark removed.",
      );
    } catch (failure) {
      if (alive.current) setError(failureMessage(failure));
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  return (
    <article className="notebook-decision">
      <div className="notebook-toolbar">
        <button className="club-text-button" onClick={onBack}>
          <IconChevronLeft />
          {fromReview ? "Back to game review" : "Back to notes"}
        </button>
        <button
          className="re-button-secondary"
          disabled={busy}
          aria-pressed={entry.bookmarked}
          onClick={() => void save({ bookmarked: !entry.bookmarked })}
        >
          {entry.bookmarked ? "Bookmarked" : "Bookmark"}
        </button>
      </div>
      <p className="notebook-context">
        {entry.tableName} · {dateLabel(entry.createdAt)} ·{" "}
        {entry.phase === "discard"
          ? "Discard decision"
          : `Pegging${entry.count === null ? "" : ` at ${entry.count}`}`}
      </p>
      <div className="notebook-study">
        <section className="notebook-position" aria-label="Your saved position">
          <h3>Your cards</h3>
          {entry.ownHand.length ? (
            <div className="notebook-hand">
              {entry.ownHand.map((card) => (
                <PlayingCard key={card.id} card={card} width={64} />
              ))}
            </div>
          ) : (
            <p>Cards were not saved with this earlier analysis.</p>
          )}
          {entry.ownCrib !== null && <p>{entry.ownCrib ? "Your crib" : "Opponent’s crib"}</p>}
          <div className="notebook-your-choice">
            <h3>Your decision</h3>
            <p>{chosenLabel(entry)}</p>
            {entry.followedRecommendation !== null && (
              <p className="notebook-choice-note">
                {entry.followedRecommendation
                  ? "You followed the engine’s recommendation."
                  : "You chose another legal option. The recommendation is an estimate, not a verdict on your play."}
              </p>
            )}
          </div>
        </section>
        <section className="notebook-advice">
          <h3>{entry.advice.headline}</h3>
          {entry.advice.explanation.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {entry.advice.alternatives.length > 0 && (
            <details>
              <summary>Other options considered</summary>
              <ul>
                {entry.advice.alternatives.map((option) => (
                  <li key={option.cardIds.join(",")}>
                    <span>{option.label}</span>
                    <strong>
                      {option.points}{" "}
                      {option.metric === "average-hand"
                        ? "average hand points"
                        : "immediate points"}
                    </strong>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      </div>
      <form
        className="notebook-note club-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save({ note });
        }}
      >
        <label htmlFor="coach-private-note">
          Your private note
          <textarea
            id="coach-private-note"
            rows={4}
            maxLength={1000}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setNotice(null);
              try {
                sessionStorage.setItem(draftKey, event.target.value);
              } catch {
                /* Save note remains available. */
              }
            }}
            placeholder="What would you look for next time?"
            disabled={busy}
          />
        </label>
        <div className="notebook-note-footer">
          <span>
            {note.length}/1,000{note !== entry.note ? " · Unsaved changes" : ""}
          </span>
          <button className="re-button" disabled={busy || note === entry.note}>
            {busy ? "Saving…" : "Save note"}
          </button>
        </div>
        <ErrorNotice message={error} />
        {notice && (
          <p className="notebook-notice" role="status">
            {notice}
          </p>
        )}
      </form>
      {entry.completed && entry.gameNo !== null && (
        <button className="re-button-secondary" onClick={onReview}>
          Review this game
          <IconChevronRight />
        </button>
      )}
      <p className="notebook-footnote">
        This advice describes the saved position. It does not follow a live table or reveal the
        opponent’s hidden cards.
      </p>
    </article>
  );
}

function GameReview({
  api,
  entry,
  onBack,
  onOpen,
}: {
  api: ClubApi;
  entry: CoachNotebookEntry;
  onBack: () => void;
  onOpen: (entry: CoachNotebookEntry) => void;
}) {
  const [pages, setPages] = useState<string[]>([]);
  const cursor = lastItem(pages) ?? "";
  const load = useCallback(
    (signal: AbortSignal) =>
      api.request<CoachGameReview>(
        `/api/coach/review/${encodeURIComponent(entry.tableId)}/${entry.gameNo}?limit=40${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
        { signal },
      ),
    [api, entry.tableId, entry.gameNo, cursor],
  );
  const remote = useRemote(load, 60000);
  return (
    <div className="notebook-review">
      <button className="club-text-button" onClick={onBack}>
        <IconChevronLeft />
        All notes
      </button>
      <h3>{entry.tableName}</h3>
      <ErrorNotice message={remote.error} onRetry={remote.refresh} />
      {!remote.data && !remote.error && <p role="status">Opening your game review…</p>}
      {remote.data && (
        <>
          <p className="notebook-result">
            {remote.data.won ? "Won" : "Lost"} {remote.data.you}–{remote.data.them} ·{" "}
            {dateLabel(remote.data.completedAt)}
            {remote.data.reason === "forfeit" ? " · Forfeit" : ""}
          </p>
          <p>
            On this page: {remote.data.summary.analysedDecisions} saved{" "}
            {remote.data.summary.analysedDecisions === 1 ? "analysis" : "analyses"}.{" "}
            {remote.data.summary.followedRecommendations} of {remote.data.summary.recordedChoices}{" "}
            recorded {remote.data.summary.recordedChoices === 1 ? "choice" : "choices"} matched the
            recommendation.
          </p>
          <p className="notebook-footnote">
            A review of decisions you asked the coach about, not a full replay or a skill rating.
            Earlier analyses may not contain your eventual choice.
          </p>
          <DecisionList entries={remote.data.entries} onOpen={onOpen} />
          {(pages.length > 0 || remote.data.nextCursor) && (
            <div className="notebook-pagination">
              <button
                className="re-button-secondary"
                disabled={!pages.length || remote.loading}
                onClick={() => setPages((previous) => previous.slice(0, -1))}
              >
                Previous
              </button>
              <span>Page {pages.length + 1}</span>
              <button
                className="re-button-secondary"
                disabled={!remote.data.nextCursor || remote.loading}
                onClick={() => {
                  if (remote.data?.nextCursor)
                    setPages((previous) => [...previous, remote.data!.nextCursor!]);
                }}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
