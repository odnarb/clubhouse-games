import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CoachRequest,
  CoachResponse,
  CoachUsage,
  Me,
  TableSnapshot,
} from "../../shared/protocol";
import { MEMBERSHIP_PLANS } from "../../shared/membership-plans";
import { ApiFailure, ClubApi, failureMessage, requestId } from "./api";
import { ClubDialog, ErrorNotice, useRemote } from "./ui";

export function CoachPanel({
  table,
  me,
  api,
  compact = false,
  onOpenChange,
}: {
  table: TableSnapshot;
  me: Me;
  api: ClubApi;
  compact?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    onOpenChange?.(open);
    return () => onOpenChange?.(false);
  }, [open, onOpenChange]);
  if (!table.seat) return null;
  return (
    <>
      <button
        className={`coach-open${compact ? " coach-open-compact" : ""}`}
        aria-label="AI coach"
        aria-haspopup="dialog"
        title="AI coach"
        onClick={() => setOpen(true)}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <path d="M4 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-3H4zM20 4h-4a3 3 0 0 0-3 3v14a4 4 0 0 1 4-3h3z" />
        </svg>
        {!compact && "AI coach"}
      </button>
      {open && <CoachDialog table={table} me={me} api={api} onClose={() => setOpen(false)} />}
    </>
  );
}

function CoachDialog({
  table,
  me,
  api,
  onClose,
}: {
  table: TableSnapshot;
  me: Me;
  api: ClubApi;
  onClose: () => void;
}) {
  const load = useCallback(
    (signal: AbortSignal) => api.request<CoachUsage>("/api/coach", { signal }),
    [api],
  );
  const usage = useRemote(load, 30000);
  const [response, setResponse] = useState<CoachResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<CoachRequest | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const allowed = !table.tournamentId && (table.matchType ?? "casual") === "casual";
  const actionable = table.availableActions.some((action) =>
    ["discard", "play", "go"].includes(action),
  );
  const current =
    response?.tableId === table.id && response.revision === table.revision ? response : null;
  const status = usage.data;
  const eligible = status ? status.limit > 0 : false;
  const staleRetry = pending.current && pending.current.revision !== table.revision;
  const ask = async () => {
    if (busy) return;
    pending.current ??= { requestId: requestId(), revision: table.revision };
    setBusy(true);
    setError(null);
    try {
      const result = await api.request<CoachResponse>(
        `/api/tables/${encodeURIComponent(table.id)}/coach`,
        { method: "POST", body: pending.current },
      );
      if (!mounted.current) return;
      setResponse(result);
      usage.setData(result.usage);
      pending.current = null;
    } catch (failure) {
      if (!mounted.current) return;
      // A transport error keeps its key: retrying a lost successful response cannot spend twice.
      if (failure instanceof ApiFailure && failure.status > 0 && failure.status < 500)
        pending.current = null;
      setError(failureMessage(failure));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const nextPosition = () => {
    pending.current = null;
    setResponse(null);
    setError(null);
  };
  return (
    <ClubDialog className="coach-dialog" title="AI coach" onClose={onClose}>
      <div className="coach-content">
        <p className="coach-intro">Understand your options, then make your own play.</p>
        {!allowed ? (
          <div className="coach-unavailable">
            <h3>Independent play at this table</h3>
            <p>
              AI coaching is unavailable in tournament and rated games, for every membership level.
            </p>
          </div>
        ) : (
          <>
            {status && (
              <div className="coach-allowance">
                <strong>{MEMBERSHIP_PLANS[status.tier].name}</strong>
                <span>
                  {status.limit
                    ? `${status.remaining} of ${status.limit} analyses left this month`
                    : "AI coaching is not included"}
                </span>
                {status.limit > 0 && (
                  <small>
                    Resets{" "}
                    {new Date(status.resetsAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      timeZone: "UTC",
                    })}{" "}
                    · UTC
                  </small>
                )}
              </div>
            )}
            {!status && !usage.error && <p role="status">Checking your allowance…</p>}
            <ErrorNotice message={usage.error} onRetry={usage.refresh} />
            {status && !eligible && (
              <div className="coach-unavailable">
                <h3>Included with Plus and Pro</h3>
                <p>
                  Club Plus includes 20 analyses each month; Club Pro includes 100. These are
                  proposed allowances. Paid membership activation is not available yet.
                </p>
                <p>Your current plan is {MEMBERSHIP_PLANS[me.membership.tier].name}.</p>
              </div>
            )}
            {eligible && !actionable && !current && (
              <p className="coach-unavailable">
                Ask when it is time to discard or play your card. No analysis is charged while you
                wait.
              </p>
            )}
            {current && (
              <section className="coach-answer" aria-live="polite">
                <h3>{current.advice.headline}</h3>
                {current.advice.explanation.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                {current.advice.alternatives.length > 0 && (
                  <details>
                    <summary>Compare other options</summary>
                    <ul>
                      {current.advice.alternatives.map((option) => (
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
            )}
            {response && !current && (
              <p role="status">The table has moved on. Ask again for the current position.</p>
            )}
            <ErrorNotice message={error} />
            {staleRetry && !busy && (
              <p className="coach-retry-note">
                A previous request may have reached the server. Retry retrieves that result without
                another charge, or{" "}
                <button className="club-text-button" onClick={nextPosition}>
                  use the current position
                </button>
                .
              </p>
            )}
            {eligible && (
              <button
                className="fs-btn coach-ask"
                onClick={() => void ask()}
                disabled={
                  busy ||
                  (!pending.current &&
                    (!actionable || (status?.remaining ?? 0) === 0 || Boolean(current)))
                }
              >
                {busy
                  ? "Studying your cards…"
                  : pending.current
                    ? "Retry analysis"
                    : current
                      ? "Position analysed"
                      : (status?.remaining ?? 0) === 0
                        ? "Monthly allowance used"
                        : "Analyse this position"}
              </button>
            )}
          </>
        )}
        <p className="coach-footnote">
          Uses your hand and visible cards only. It never sees the opponent’s hidden hand. Advice
          comes from the local game engine, not a conversational AI service.
        </p>
      </div>
    </ClubDialog>
  );
}
