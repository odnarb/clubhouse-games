import { useEffect, useRef, useState } from "react";
import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { ClubApi } from "./api";
import { browserEntry } from "../game-entry";
import { localConnectionState } from "./local-server";

type Notice = { kind: string; target: string };
const bridge = registerPlugin<{
  watchActivity(value: { token?: string; member?: string; origin?: string }): Promise<void>;
  alertPermission(value: { ask?: boolean }): Promise<{ allowed: boolean }>;
  alertSettings(): Promise<void>;
  consumeAlert(): Promise<Partial<Notice>>;
  addListener(name: "clubNotice", callback: () => void): Promise<PluginListenerHandle>;
}>("Table121Local");

export function useClubActivity(api: ClubApi, member: string | null, token: () => Promise<string>, open: (n: Notice) => void) {
  const navigate = useRef(open);
  navigate.current = open;
  useEffect(() => {
    if (!member || !localConnectionState().available) return;
    try {
      if (localStorage.getItem("table121.askedForAlerts")) return;
      localStorage.setItem("table121.askedForAlerts", "true");
      void bridge.alertPermission({ ask: true }).catch(() => {});
    } catch { /* Android also exposes these controls in app notification settings. */ }
  }, [member]);
  useEffect(() => {
    if (!member) return;
    let live = true;
    const connection = localConnectionState();
    if (!connection.available) {
      // Browser tabs may throttle timers after the first visibility change. The server
      // records that transition immediately and holds the seat between heartbeats.
      const announce = () => {
        void api.request("/api/me/activity", { method: "POST", body: { background: document.hidden } }).catch(() => {});
      };
      document.addEventListener("visibilitychange", announce);
      const timer = window.setInterval(() => { if (document.hidden) announce(); }, 25000);
      return () => { clearInterval(timer); document.removeEventListener("visibilitychange", announce); };
    }
    const consume = async () => {
      try {
        const next = await bridge.consumeAlert();
        if (live && next.kind && next.target) navigate.current({ kind: next.kind, target: next.target });
      } catch { /* Opening the lodge still works on an older native bridge. */ }
    };
    const start = async () => {
      try {
        const value = await token();
        if (!live) return;
        await bridge.watchActivity({ token: value, member, origin: connection.origin });
        if (live) await consume();
      } catch { /* Resuming the app retries the signed-in Wi-Fi session. */ }
    };
    const resume = (e: Event) => { if ((e as CustomEvent<boolean>).detail) void start(); };
    const listener = bridge.addListener("clubNotice", () => void consume());
    window.addEventListener("table121:app-active", resume);
    void start();
    return () => {
      live = false;
      window.removeEventListener("table121:app-active", resume);
      void listener.then(h => h.remove()).catch(() => {});
      // Switching games keeps the signed-in player's seat and native alerts alive.
      if (browserEntry() === "cribbage") void bridge.watchActivity({}).catch(() => {});
    };
  }, [api, member, token]);
}

export function ClubAlertSettings() {
  const [status, setStatus] = useState("");
  const available = localConnectionState().available;
  useEffect(() => {
    if (!available) return;
    let live = true;
    const check = () => { void bridge.alertPermission({}).then(result => {
      if (live) setStatus(result.allowed ? "Notifications are on." : "Notifications are off in Android.");
    }).catch(() => {}); };
    const resume = (e: Event) => { if ((e as CustomEvent<boolean>).detail) check(); };
    check();
    window.addEventListener("table121:app-active", resume);
    return () => { live = false; window.removeEventListener("table121:app-active", resume); };
  }, [available]);
  if (!available) return null;
  return <details className="club-table-details"><summary>Phone notifications</summary>
    <p>{status} Choose alerts for turns, invitations, tournaments and app updates.</p>
    <button className="club-text-button" type="button" onClick={() => void bridge.alertSettings()
      .catch(() => setStatus("Open Android Settings → Apps → ClubHouse → Notifications."))}>Notification settings</button>
  </details>;
}

/** An explicit opt-in for sideload users who have never signed in to cribbage. */
export function UpdateAlertSettings() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (!localConnectionState().available) return;
    let active = true;
    const refresh = () => {
      if (!document.hidden) void bridge.alertPermission({}).then(value => {
        if (active) setAllowed(value.allowed);
      }).catch(() => {});
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => { active = false; document.removeEventListener("visibilitychange", refresh); };
  }, []);
  if (allowed !== false) return null;
  const enable = async () => {
    try {
      if (asked) await bridge.alertSettings();
      else {
        setAsked(true);
        setAllowed((await bridge.alertPermission({ ask: true })).allowed);
      }
    } catch { setAsked(true); }
  };
  return <button type="button" className="club-text-button" onClick={() => void enable()}>
    {asked ? "Open Android notification settings" : "Enable update notifications"}
  </button>;
}
