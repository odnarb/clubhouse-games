import { APP_ID, privateLanOrigin } from "./config";

export type TableLink = { tableId: string; purpose: "join" | "watch"; origin: string };
const tablePath = /^\/table\/(join|watch)\/([A-Za-z0-9_-]{1,100})\/?$/;
const pendingKey = "table121.pending-table-link";

export function shareableOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.username || url.password || url.hostname === "localhost" || url.hostname === "127.0.0.1" ||
        url.hostname === "[::1]" || url.hostname.endsWith(".localhost")) return null;
    return url.protocol === "https:" || privateLanOrigin(url.origin) ? url.origin : null;
  } catch { return null; }
}

export function parseTableLink(value: string): TableLink | null {
  try {
    const url = new URL(value);
    const match = tablePath.exec(url.pathname);
    if (!match || url.username || url.password) return null;
    const native = url.protocol === APP_ID + ":";
    if (native && url.host !== "clubhouse") return null;
    const origin = shareableOrigin(native ? url.searchParams.get("club") ?? "" : url.origin);
    return origin ? { tableId: match[2], purpose: match[1] === "watch" ? "watch" : "join", origin } : null;
  } catch { return null; }
}

export function tableLinkUrl(link: TableLink, native = false) {
  const path = "/table/" + link.purpose + "/" + encodeURIComponent(link.tableId);
  return native ? APP_ID + "://clubhouse" + path + "?club=" + encodeURIComponent(link.origin) : link.origin + path;
}

export function pendingTableLink(): TableLink | null {
  try { return parseTableLink(sessionStorage.getItem(pendingKey) ?? ""); } catch { return null; }
}

export function rememberTableLink(link: TableLink | null) {
  try {
    if (link) sessionStorage.setItem(pendingKey, tableLinkUrl(link));
    else sessionStorage.removeItem(pendingKey);
  } catch { /* The current view still holds the invitation. */ }
}
