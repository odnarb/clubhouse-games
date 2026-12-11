import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import type { TableSnapshot } from "../../shared/protocol";
import { shareableOrigin, tableLinkUrl, type TableLink } from "./table-link";
import { localConnectionState } from "./local-server";

export function currentClubhouseOrigin() {
  if (!Capacitor.isNativePlatform()) return shareableOrigin(window.location.origin);
  return shareableOrigin(localConnectionState().origin || import.meta.env.VITE_PUBLIC_WEB_URL || import.meta.env.VITE_API_URL || "");
}

export function TableShare({ table, compact = false }: { table: TableSnapshot; compact?: boolean }) {
  const [open, setOpen] = useState(!compact);
  const joins = table.status === "waiting" && !table.tournamentId;
  const watches = table.spectators && (table.status === "waiting" || table.status === "playing");
  const [choice, setChoice] = useState<TableLink["purpose"]>("join");
  const purpose = joins && (!watches || choice === "join") ? "join" : "watch";
  const title = purpose === "join" ? "Join this table" : "Watch this table";
  const origin = currentClubhouseOrigin();
  const url = origin && (joins || watches) ? tableLinkUrl({ purpose, tableId: table.id, origin }) : "";
  const [qr, setQr] = useState<{ url: string; data: string } | null>(null);
  const [status, setStatus] = useState("");
  useEffect(() => {
    setStatus("");
    if (!url || !open) return;
    let active = true;
    void QRCode.toDataURL(url, { width: 240, margin: 4, errorCorrectionLevel: "M" })
      .then(data => { if (active) setQr({ url, data }); })
      .catch(() => { if (active) setStatus("Use the table link below."); });
    return () => { active = false; };
  }, [open, url]);
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(value === url ? "Table link copied." : "Table code copied.");
    } catch { setStatus("Press and hold the field to copy it."); }
  };
  const share = async () => {
    try {
      if (Capacitor.isNativePlatform()) await Share.share({ title, text: table.name, url, dialogTitle: title });
      else if (navigator.share) await navigator.share({ title, text: table.name, url });
      else await copy(url);
    } catch (error) {
      if (!(error instanceof Error && /abort|cancel/i.test(error.name + error.message))) setStatus("Select the link below to copy it.");
    }
  };
  const content = <>
    {url && <div className="table-share-content">
      {joins && watches && <div className="table-link-purpose" role="group" aria-label="Invitation type">
        <button type="button" aria-pressed={purpose === "join"} onClick={() => setChoice("join")}>Join</button>
        <button type="button" aria-pressed={purpose === "watch"} onClick={() => setChoice("watch")}>Watch</button>
      </div>}
      <figure>{qr?.url === url && <img src={qr.data} alt={title + " QR code"} width="164" height="164" />}
        <figcaption>{title} · {table.name}</figcaption></figure>
      {table.visibility !== "public" && <p>{table.visibility === "private" ? "Invite the player first. This link opens for invited members." : "This link opens for friends of the host and invited members."}</p>}
      <button type="button" className="fs-btn" onClick={() => void share()}>Share table link</button>
      <label>Table link<input className="fs-input" readOnly value={url} onFocus={e => e.target.select()} /></label>
    </div>}
    <label>Table code<input className="fs-input" readOnly value={table.id} onFocus={e => e.target.select()} /></label>
    <button type="button" className="club-text-button" onClick={() => void copy(table.id)}>Copy table code</button>
    {status && <p role="status">{status}</p>}
  </>;
  return compact ? <details className="club-table-details table-share" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Share table</summary>{open && content}</details> : <section className="table-share" aria-label="Share this table">{content}</section>;
}
