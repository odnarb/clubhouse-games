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
      <h2>Close your clubhouse account</h2>
      <ErrorNotice message={status.error} onRetry={status.refresh} />
      <ErrorNotice message={confirm ? null : error} />
      {request?.status === "pending" ? (
        <>
          <p role="status">
            Deletion requested {new Date(request.requestedAt).toLocaleDateString()}. The clubhouse host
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
            ? "Your account on this clubhouse has been closed."
            : "The clubhouse host is processing your deletion request."}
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
            Finish or leave your games and events first. The clubhouse host reviews your request. You can withdraw it before processing begins.
          </p>
          <p>
            Closing your account removes your profile, friends, invitations, messages, personal match
            history and coaching notebook from this clubhouse. Shared game results will show “Former
            player.” The host keeps moderation records and older backups. No one can reuse your
            player name on this clubhouse.
          </p>
          <div className="club-form">
            <label>
              <span>Type your player name <strong>{handle}</strong> to confirm</span>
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
              {busy ? "Requesting deletion…" : "Request deletion"}
            </button>
          </div>
        </ClubDialog>
      )}
    </>
  );
}
