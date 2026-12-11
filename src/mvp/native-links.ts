import { App } from "@capacitor/app";
import { parseTableLink } from "./table-link";

type Destination = "table" | "auth";
type Arrival = { url: string; cold: boolean };
type Receiver = (arrival: Arrival) => void;
type LinkBridge = {
  addListener(name: "appUrlOpen", listener: (event: { url: string }) => void): Promise<unknown>;
  getLaunchUrl(): Promise<{ url: string } | undefined>;
};

/** The native bridge retains its original launch URL for the whole WebView lifetime. */
export function createNativeLinkInbox(bridge: LinkBridge) {
  const pending = new Map<Destination, Arrival>();
  const listeners = new Map<Destination, Receiver>();
  let started = false;
  function flush(kind: Destination) {
    const next = pending.get(kind);
    const receiver = listeners.get(kind);
    if (!next || !receiver) return;
    pending.delete(kind);
    receiver(next);
  }
  function receive(url: string, cold: boolean) {
    const kind = parseTableLink(url) ? "table" : "auth";
    pending.set(kind, { url, cold });
    flush(kind);
  }
  function start() {
    if (started) return;
    started = true;
    let receivedIntent = false;
    void bridge.addListener("appUrlOpen", ({ url }) => {
      receivedIntent = true;
      receive(url, false);
    }).then(() => bridge.getLaunchUrl()).then(result => {
      if (!receivedIntent && result?.url) receive(result.url, true);
    }).catch(() => {});
  }
  function subscribe(kind: Destination, receiver: Receiver) {
    start();
    listeners.set(kind, receiver);
    // StrictMode can unmount the first subscription before it handles a pending URL.
    queueMicrotask(() => flush(kind));
    return () => { if (listeners.get(kind) === receiver) listeners.delete(kind); };
  }
  return { start, subscribe };
}

export const nativeLinks = createNativeLinkInbox(App);
