import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { nativeLinks } from "./native-links";
import type { TableSnapshot } from "../../shared/protocol";
import { describeTableRules } from "../../shared/table-rules";
import { describeTurnClock, DEFAULT_TURN_CLOCK } from "../../shared/turn-clock";
import { Sheet } from "../fireside/ui";
import { IconTables } from "../fireside/icons";
import { ApiFailure, ClubApi, failureMessage, requestId } from "./api";
import { initializeLocalConnection, localConnectionState, saveLocalServer } from "./local-server";
import { privateLanOrigin } from "./config";
import { rememberOfflineMode } from "../play-mode";
import { currentClubhouseOrigin } from "./TableShare";
import { parseTableLink, pendingTableLink, rememberTableLink, tableLinkUrl, type TableLink } from "./table-link";
import { ErrorNotice, useRemote } from "./ui";
import { useRetryableAction } from "./useRetryableAction";

export function useIncomingTableLink() {
  const [arrival, setArrival] = useState(() => parseTableLink(window.location.href));
  const [pending, setPending] = useState(pendingTableLink);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    return nativeLinks.subscribe("table", ({ url, cold }) => {
      const link = parseTableLink(url);
      const saved = pendingTableLink();
      if (link && (!cold || !saved || tableLinkUrl(saved, true) !== url)) setArrival(link);
    });
  }, []);
  const close = () => {
    setArrival(null);
    if (parseTableLink(window.location.href)) history.replaceState(null, "", "/");
  };
  const accept = (link: TableLink) => { rememberTableLink(link); setPending(link); close(); };
  const consume = useCallback(() => { rememberTableLink(null); setPending(null); }, []);
  return { arrival, pending, close, accept, consume };
}

export function TableLinkLanding({ link, onAccept, onClose }: {
  link: TableLink; onAccept: (link: TableLink) => void; onClose: () => void;
}) {
  const native = Capacitor.isNativePlatform();
  const [ready, setReady] = useState(!native);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const connecting = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true;
    void initializeLocalConnection().then(() => { if (active) setReady(true); });
    return () => { active = false; connecting.current?.abort(); };
  }, []);
  useEffect(() => {
    const back = (event: Event) => {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!busy) onClose();
    };
    window.addEventListener("table121:back", back, true);
    return () => window.removeEventListener("table121:back", back, true);
  }, [busy, onClose]);
  const different = ready && native && currentClubhouseOrigin() !== link.origin;
  const connect = async () => {
    if (!different) return onAccept(link);
    if (connecting.current) return;
    const controller = new AbortController();
    connecting.current = controller;
    setBusy(true); setError("");
    try {
      await saveLocalServer(link.origin, controller.signal, () => {
        rememberTableLink(link);
        rememberOfflineMode(false);
      });
    } catch (failure) {
      if (!controller.signal.aborted) { setError(failureMessage(failure)); setBusy(false); }
    } finally { connecting.current = null; }
  };
  const canConnect = !different || (localConnectionState().available && !!privateLanOrigin(link.origin));
  return <main className="club-app fs-lodge"><article className="club-invitation">
    <h1>{link.purpose === "watch" ? "Watch a table" : "Take a seat"}</h1>
    <p>{different ? "This invitation is for a different clubhouse." : link.purpose === "watch" ? "Follow the play from the rail." : "See the table and its rules before you join."} <strong>{new URL(link.origin).host}</strong></p>
    {!native && <a className="fs-btn" href={tableLinkUrl(link, true)}>Open in Table121</a>}
    {canConnect && <button type="button" className={native ? "fs-btn" : "club-text-button"} disabled={!ready || busy} onClick={() => void connect()}>
      {busy ? "Connecting…" : different ? "Connect to this Wi-Fi clubhouse" : native ? "Open online table" : "Continue in browser"}
    </button>}
    {different && !canConnect && <p>Open the invitation in a browser connected to that clubhouse.</p>}
    <ErrorNotice message={error} />
    <button type="button" className="club-text-button" disabled={busy} onClick={onClose}>Back to the lodge</button>
  </article></main>;
}

export function TableLinkPreview({ api, link, onOpen, onClose }: {
  api: ClubApi; link: TableLink; onOpen: (watch: boolean) => void; onClose: () => void;
}) {
  const watch = link.purpose === "watch";
  const path = "/api/tables/" + encodeURIComponent(link.tableId);
  const load = useCallback(async (signal: AbortSignal) => {
    if (currentClubhouseOrigin() !== link.origin) throw new Error("Reconnect to the clubhouse where this invitation was shared.");
    try { return await api.request<TableSnapshot>(path + (watch ? "?view=watch&preview=1" : "?preview=1"), { signal }); }
    catch (failure) {
      if (failure instanceof ApiFailure && [403,404,410].includes(failure.status)) throw new ApiFailure(failure.status, failure.code, "This table is unavailable. If it’s private, ask the host for a current invitation.");
      throw failure;
    }
  }, [api, path, watch, link.origin]);
  const remote = useRemote(load, 5000);
  const operation = useRetryableAction();
  const table = remote.data;
  const ended = table?.status === "finished" || table?.status === "closed";
  const canJoin = table?.availableActions.includes("join");
  const enter = () => {
    if (!table || ended) return;
    if (watch || table.seat) return onOpen(watch);
    const body = { requestId: requestId(), revision: table.revision };
    void operation.run(() => api.request<TableSnapshot>(path + "/join", { method: "POST", body }), () => onOpen(false));
  };
  return <Sheet title={watch ? "Watch a table" : "Join a table"} icon={IconTables} onClose={onClose}>
    <div className="club-invitation-details">
      {table ? <>
        <h3>{table.name}</h3>
        <p>{table.target} points · {table.rules ? describeTableRules(table.rules) : "Automatic scoring"}</p>
        <p>{describeTurnClock(table.turnClock ?? DEFAULT_TURN_CLOCK)}</p>
        {ended ? <p>This table has finished.</p> : watch || table.seat || canJoin
          ? <button type="button" className="fs-btn" disabled={operation.busy || !!remote.error} onClick={enter}>{watch ? "Watch from the rail" : table.seat ? "Return to my seat" : "Take a seat"}</button>
          : <p>This table is full.</p>}
      </> : !remote.error && <p role="status">Finding the table…</p>}
      <ErrorNotice message={remote.error || operation.error} onRetry={operation.canRetry ? () => void operation.retry() : remote.refresh} />
    </div>
  </Sheet>;
}
