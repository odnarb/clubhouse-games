import { useEffect, useRef, useState } from "react";
import type { TableSnapshot } from "../../shared/protocol";
import { IconBell, IconCheck } from "../fireside/icons";
import { failureMessage, requestId, type ClubApi } from "./api";

export function OpponentPing({ api, table, enabled, name, onRefresh }: {
  api: ClubApi; table: TableSnapshot; enabled: boolean; name: string; onRefresh: () => void
}) {
  const [localUntil, setLocalUntil] = useState(0);
  const [, tick] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<{ id: string; revision: number } | null>(null);
  const locked = useRef(false);
  const until = Math.max(localUntil, Date.parse(table.nextPingAt ?? "") || 0);
  const cooling = until > Date.now();
  useEffect(() => {
    if (!cooling) return;
    const timer = window.setTimeout(() => { tick(n => n + 1); onRefresh(); }, Math.max(0, until - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [cooling, until, onRefresh]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 3500);
    return () => clearTimeout(timer);
  }, [message]);
  const send = async () => {
    if (locked.current || cooling || !enabled) return;
    locked.current = true; setBusy(true);
    const pending = request.current?.revision === table.revision ? request.current : { id: requestId(), revision: table.revision };
    request.current = pending;
    try {
      const result = await api.request<{ nextAllowedAt: string }>("/api/tables/" + encodeURIComponent(table.id) + "/ping", {
        method: "POST", body: { revision: pending.revision, requestId: pending.id }
      });
      setLocalUntil(Date.parse(result.nextAllowedAt)); setMessage("Ping sent to " + name + "."); request.current = null;
    } catch (error) { setMessage(failureMessage(error)); }
    finally { locked.current = false; setBusy(false); onRefresh(); }
  };
  const offered = table.availableActions.includes("ping");
  if (!offered && !cooling && !message) return null;
  return <div className="fs-seat-ping">
    <button type="button" aria-label={cooling ? "Ping sent to " + name : "Ping " + name} title={cooling ? "Ping sent" : "Ping " + name}
      disabled={!offered || cooling || busy || !enabled} onClick={() => void send()}>{cooling ? <IconCheck /> : <IconBell />}</button>
    <span role="status" className={message ? "fs-ping-feedback" : "sr-only"}>{message}</span>
  </div>;
}
