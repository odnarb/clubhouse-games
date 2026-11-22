import { lastItem } from "../last-item";
import { useCallback, useState } from "react";
import { MATCH_HISTORY_PAGE_SIZE, type MatchHistoryPage } from "../../shared/protocol";
import type { ClubApi } from "./api";
import { Empty, ErrorNotice, useRemote } from "./ui";
import { HandScorecard } from "../fireside/HandScorecard";

const ROWS_PER_SCREEN = 10;

export function MatchHistory({ api }: { api: ClubApi }) {
  const [cursors, setCursors] = useState<string[]>([]);
  const [offset, setOffset] = useState(0);
  const cursor = lastItem(cursors);
  const load = useCallback(
    (signal: AbortSignal) =>
      api.request<MatchHistoryPage>(
        cursor ? `/api/history?cursor=${encodeURIComponent(cursor)}` : "/api/history",
        { signal },
      ),
    [api, cursor],
  );
  const page = useRemote(load, 60000);
  const records = page.data?.history ?? [];
  const nextOffset = offset + ROWS_PER_SCREEN;
  const visible = records.slice(offset, nextOffset);
  const start = cursors.length * MATCH_HISTORY_PAGE_SIZE + offset + 1;
  function newer() {
    if (offset) setOffset(offset - ROWS_PER_SCREEN);
    else {
      setCursors(cursors.slice(0, -1));
      setOffset(Math.floor((MATCH_HISTORY_PAGE_SIZE - 1) / ROWS_PER_SCREEN) * ROWS_PER_SCREEN);
    }
  }
  function older() {
    if (nextOffset < records.length) setOffset(nextOffset);
    else if (page.data?.nextCursor) {
      setCursors([...cursors, page.data.nextCursor]);
      setOffset(0);
    }
  }
  return (
    <>
      <h1 className="re-title">Your match history</h1>
      <ErrorNotice message={page.error} onRetry={page.refresh} />
      <p className="club-muted" role="status">
        {page.data && visible.length
          ? `Results ${start}–${start + visible.length - 1} · Most recent first`
          : page.loading
            ? "Loading results…"
            : ""}
      </p>
      <div className="club-list">
        {visible.map((record) => (
          <article key={record.id}>
            <div className="club-history-row">
              <div>
                <strong>
                  {record.won ? "Won" : "Lost"} against {record.opponent.displayName}
                </strong>
                <small>
                  {new Date(record.completedAt).toLocaleDateString()}
                  {record.reason === "forfeit" ? " · Forfeit" : ""}
                </small>
              </div>
              <strong>
                {record.you}–{record.them}
              </strong>
            </div>
            {record.scorecard && <HandScorecard rows={record.scorecard} />}
          </article>
        ))}
      </div>
      {page.data && !records.length && (
        <Empty title="No completed online games yet">Your final scores will appear here.</Empty>
      )}
      {(offset > 0 || cursors.length > 0 || records.length > ROWS_PER_SCREEN || page.data?.nextCursor) && (
        <nav className="club-history-pages" aria-label="Match history pages">
          <button
            className="re-button-secondary"
            disabled={!offset && !cursors.length}
            onClick={newer}
          >
            Newer results
          </button>
          <button
            className="re-button-secondary"
            disabled={nextOffset >= records.length && !page.data?.nextCursor}
            onClick={older}
          >
            Older results
          </button>
        </nav>
      )}
    </>
  );
}
