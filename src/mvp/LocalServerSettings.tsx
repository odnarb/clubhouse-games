import { useEffect, useRef, useState } from "react";
import { failureMessage } from "./api";
import { initializeLocalConnection, localConnectionState, saveLocalServer } from "./local-server";
import { ClubDialog, ErrorNotice } from "./ui";
import { UpdateDialog } from "./UpdateDialog";

export function LocalServerSettings({ showUpdates = true }: { showUpdates?: boolean }) {
  const [connection, setConnection] = useState(localConnectionState);
  const [open, setOpen] = useState<"connection" | "updates" | null>(null);
  useEffect(() => {
    // Offline practice can open these settings before the clubhouse session has started.
    let mounted = true;
    void initializeLocalConnection().then(() => { if (mounted) setConnection(localConnectionState()); });
    return () => { mounted = false; };
  }, []);
  if (!connection.available) return null;
  return (
    <div className="local-server-setting">
      <button type="button" className="club-text-button" onClick={() => setOpen("connection")}>
        Wi-Fi connection
      </button>
      {connection.origin && <span>{connection.origin}</span>}
      {showUpdates && <button type="button" className="club-text-button" aria-haspopup="dialog" onClick={() => setOpen("updates")}>
        Check for updates
      </button>}
      {open === "connection" && <ConnectionDialog origin={connection.origin} onClose={() => setOpen(null)} />}
      {open === "updates" && <UpdateDialog connected={Boolean(connection.origin)} onConnect={() => setOpen("connection")} onClose={() => setOpen(null)} />}
    </div>
  );
}

function ConnectionDialog({ origin, onClose }: { origin: string; onClose: () => void }) {
  const [address, setAddress] = useState(origin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const connect = async (value: string) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    const controller = new AbortController();
    pending.current = controller;
    try {
      await saveLocalServer(value.trim(), controller.signal);
    } catch (failure) {
      if (controller.signal.aborted) return;
      setError(failureMessage(failure));
      setBusy(false);
    }
  };
  return (
    <ClubDialog
      title="Wi-Fi clubhouse"
      onClose={() => {
        pending.current?.abort();
        onClose();
      }}
    >
      <form
        className="club-form connection-form"
        onSubmit={(event) => {
          event.preventDefault();
          void connect(address);
        }}
      >
        <label htmlFor="local-server-address">
          Clubhouse address
          <input
            id="local-server-address"
            data-setting-field
            type="url"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="http://192.168.1.20:5173"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={100}
            required
            disabled={busy}
            aria-describedby="local-server-help"
          />
        </label>
        <p id="local-server-help" className="connection-help">
          Use the address shown on your computer. Keep both devices on the same Wi-Fi.
        </p>
        <ErrorNotice message={error} />
        <button className="fs-btn" type="submit" disabled={busy || !address.trim()}>
          {busy ? "Connecting…" : "Connect"}
        </button>
        {origin && (
          <button
            className="club-text-button"
            type="button"
            disabled={busy}
            onClick={() => void connect("")}
          >
            Disconnect
          </button>
        )}
        {origin && <p className="connection-help">Your live games stay with the clubhouse where you started them.</p>}
      </form>
    </ClubDialog>
  );
}
