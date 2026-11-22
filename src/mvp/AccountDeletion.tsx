import { useCallback, useState } from "react";
import type { LocalDeletionRequest } from "../../shared/account-deletion";
import { ClubApi, failureMessage } from "./api";
import { ClubDialog, ErrorNotice, useRemote } from "./ui";

type Status = { request: LocalDeletionRequest | null };
const path = "/api/me/deletion";

export function AccountDeletion({ api, handle }: { api: ClubApi; handle: string }) {
  const load = useCallback((signal: AbortSignal) => api.request<Status>(path, { signal }), [api]);
  const status = useRemote(load, 30000);
  const [confirm, setConfirm] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = status.data?.request;
  async function save(withdraw: boolean) {
    setBusy(true);
    setError(null);
    try {
      const next = await api.request<Status>(
        path,
        withdraw
          ? { method: "DELETE", body: { requestId: request?.requestId } }
          : { method: "POST", body: { confirmHandle: typed } },
      );
      status.setData(next);
      status.refresh();
      setConfirm(false);
      setTyped("");
    } catch (failure) {
      setError(failureMessage(failure));
      status.refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>Close local account</h2>
      <ErrorNotice message={status.error} onRetry={status.refresh} />
      <ErrorNotice message={confirm ? null : error} />
      {request?.status === "pending" ? (
        <>
          <p role="status">
            Deletion requested {new Date(request.requestedAt).toLocaleDateString()}. The server host
            will confirm with you before processing.
          </p>
          <p className="club-muted">
            Your request ID <code style={{ overflowWrap: "anywhere" }}>{request.requestId}</code>
          </p>
          <button className="club-text-button" disabled={busy} onClick={() => void save(true)}>
            Withdraw request
          </button>
        </>
      ) : request ? (
        <p role="status">
          {request.status === "completed"
            ? "Your local account has been closed."
            : "The server host is processing your deletion request."}
        </p>
      ) : (
        <button
          className="club-text-button"
          disabled={!status.data || busy}
          onClick={() => {
            setError(null);
            setTyped("");
            setConfirm(true);
          }}
        >
          Request account deletion
        </button>
      )}
      {confirm && (
        <ClubDialog
          title="Request account deletion?"
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
        >
          <p>
            Your server host must approve this request. You can withdraw it before processing.
            Finish or leave open games and events first.
          </p>
          <p>
            Processing removes your local profile, friends, invitations, messages, personal match
            history and coaching notebook. Shared game results show “Former player.” Moderation
            records and older server backups are retained. Your local login name is permanently
            retired on this server.
          </p>
          <div className="club-form">
            <label>
              <span>Type your handle <strong>{handle}</strong> to confirm</span>
              <input
                value={typed}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => setTyped(event.target.value)}
              />
            </label>
          </div>
          <ErrorNotice message={error} />
          <div className="club-toolbar">
            <button className="club-text-button" disabled={busy} onClick={() => setConfirm(false)}>
              Keep account
            </button>
            <button
              className="club-danger"
              disabled={busy || typed !== handle}
              onClick={() => void save(false)}
            >
              {busy ? "Submitting…" : "Submit request"}
            </button>
          </div>
        </ClubDialog>
      )}
    </>
  );
}
