import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  checkUpdateNotice, consumeUpdateTap, initializeLocalConnection, listenForUpdateTap,
  localConnectionState, updatePresented, type UpdateCheck,
} from "./local-server";
import { UpdateDialog } from "./UpdateDialog";

// These are the three actual game-selection/lobby screens, including both cribbage lodges.
const lobbySelector = '.ch-home, .fs-lodge-home, .bw-lounge[data-view="lobby"]';
function lobbyHost() {
  return document.querySelector(lobbySelector)?.closest(".ch-home, .fs-app, .bw-app") ?? null;
}
function readyForPopup() {
  return !document.hidden && !!lobbyHost() && !document.querySelector('dialog[open], [aria-modal="true"]');
}

export default function ClubhouseUpdateNotice() {
  const [prompt, setPrompt] = useState<{ build: UpdateCheck; host: Element } | null>(null);
  useEffect(() => {
    let live = true, checking = false, queued = false, tapped = 0, shown = 0;
    let deferred: MutationObserver | undefined;
    const probe = async () => {
      if (!live || document.hidden) return;
      if (checking) { queued = true; return; }
      checking = true;
      try {
        await initializeLocalConnection();
        const { available, origin } = localConnectionState();
        if (!live || !available || !origin) return;
        tapped = Math.max(tapped, (await consumeUpdateTap()).code ?? 0);
        const result = await checkUpdateNotice(!readyForPopup());
        if (!live) return;
        deferred?.disconnect();
        const code = result.latest?.versionCode ?? 0;
        const requested = tapped > 0 && code >= tapped;
        if (code <= result.installedCode || (!requested && code <= Math.max(shown, result.presentedCode ?? 0))) return;
        if (!readyForPopup()) {
          deferred = new MutationObserver(() => {
            if (readyForPopup()) { deferred?.disconnect(); void probe(); }
          });
          deferred.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open", "data-view"] });
          return;
        }
        const host = lobbyHost();
        if (host) {
          tapped = 0;
          shown = code;
          setPrompt({ build: result, host });
          await updatePresented(origin, code);
        }
      } catch { /* A sleeping PC or an unavailable network leaves the game fully usable. */ }
      finally {
        checking = false;
        if (queued && live) { queued = false; void probe(); }
      }
    };
    const tick = () => { void probe(); };
    const tap = listenForUpdateTap(tick);
    const interval = window.setInterval(tick, 120_000);
    document.addEventListener("visibilitychange", tick);
    tick();
    return () => {
      live = false;
      deferred?.disconnect();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      void tap.then(listener => listener.remove()).catch(() => {});
    };
  }, []);
  useEffect(() => {
    if (!prompt) return;
    // A tournament can seat someone automatically while their lobby sheet is open.
    const observer = new MutationObserver(() => {
      if (lobbyHost() !== prompt.host) setPrompt(null);
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-view"] });
    return () => observer.disconnect();
  }, [prompt]);
  const close = () => setPrompt(null);
  return prompt && createPortal(<UpdateDialog initial={prompt.build} connected onConnect={close} onClose={close} />, prompt.host);
}
