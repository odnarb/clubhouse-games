import { useEffect, useRef, useState } from "react";
import { failureMessage } from "./api";
import { localConnectionState, saveLocalServer } from "./local-server";
import { ClubDialog, ErrorNotice } from "./ui";
import "./local-server-settings.css";

export function LocalServerSettings() {
  const connection = localConnectionState();
  const [open, setOpen] = useState(false);
  if (!connection.available) return null;
  return (
    <div className="local-server-setting">
      <button className="club-text-button" onClick={() => setOpen(true)}>
        Local server
      </button>
      <span>{connection.origin || "Connect to your computer for local multiplayer"}</span>
      {open && <ConnectionDialog origin={connection.origin} onClose={() => setOpen(false)} />}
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
      title="Local clubhouse"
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
        <p>Play together on your Wi-Fi. Enter the address shown by Table121 on your computer.</p>
        <label htmlFor="local-server-address">
          Server address
          <input
            id="local-server-address"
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
          Keep the computer awake and use the same trusted Wi-Fi on both devices. Local test names
          have no password.
        </p>
        <ErrorNotice message={error} />
        <button className="fs-btn" type="submit" disabled={busy || !address.trim()}>
          {busy ? "Checking the clubhouse…" : "Connect to server"}
        </button>
        {origin && (
          <button
            className="club-text-button"
            type="button"
            disabled={busy}
            onClick={() => void connect("")}
          >
            Disconnect local server
          </button>
        )}
        <p className="connection-help">
          Changing servers reopens the app. Your online games stay on their original server; offline
          practice stays on this phone.
        </p>
      </form>
    </ClubDialog>
  );
}
