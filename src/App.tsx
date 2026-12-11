import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { App as NativeApp } from "@capacitor/app";
import { MvpApp } from "./mvp/MvpApp";
import { ClubSession } from "./mvp/session";
import { setAudioActive } from "./fireside/audio";
import { keepFocusedFieldVisible } from "./components/focused-field";
import { PlayModeContext, readOfflineMode, rememberOfflineMode } from "./play-mode";
import { DisplaySettingsProvider, readLargeMode } from "./display-settings";
import { TableLinkLanding, useIncomingTableLink } from "./mvp/TableLinkEntry";

const OfflineLodge = lazy(() => import("./fireside/OfflineLodge"));

function NativeLifecycle({ offline, onLobbyBack }: { offline: boolean; onLobbyBack?: () => void }) {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const stopWatchingField = keepFocusedFieldVisible();
    const back = NativeApp.addListener("backButton", async () => {
      // Dispatch below window so modal/subview capture handlers run before the
      // shell's bubble fallback, regardless of listener registration order.
      const event = new Event("table121:back", { cancelable: true, bubbles: true });
      if (!document.dispatchEvent(event)) return;
      if (offline) {
        const world = await import("./online/world");
        const { nav } = world.getWorld();
        if (nav.stack.length) return world.goBack();
        if (nav.tab !== "lodge") return world.openTab("lodge");
        world.flushWorld();
      }
      if (onLobbyBack) onLobbyBack();
      else void NativeApp.minimizeApp();
    });
    let stateChanged = false;
    let disposed = false;
    const updateActive = (isActive: boolean) => {
      setAudioActive(isActive);
      window.dispatchEvent(new CustomEvent("table121:app-active", { detail: isActive }));
    };
    const state = NativeApp.addListener("appStateChange", ({ isActive }) => {
      stateChanged = true;
      updateActive(isActive);
    });
    void NativeApp.getState()
      .then(({ isActive }) => {
        if (!disposed && !stateChanged) updateActive(isActive);
      })
      .catch(() => {
        /* Document visibility remains the fallback. */
      });
    return () => {
      disposed = true;
      stopWatchingField();
      void back.then((listener) => listener.remove());
      void state.then((listener) => listener.remove());
    };
  }, [offline, onLobbyBack]);
  return null;
}

class AppRecovery extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main data-large-cards={readLargeMode()} className="app-recovery grid h-(--app-height) content-start gap-5 overflow-y-auto bg-ember p-8 text-center text-ivory">
        <h1 className="font-garamond text-4xl">This screen couldn’t open</h1>
        <button className="fs-btn" onClick={() => window.location.reload()}>
          Reopen the clubhouse
        </button>
        <button
          className="club-text-button"
          onClick={async () => {
            if (!window.confirm("Clear the offline games, history, friends and chat saved on this device? Your settings will be kept.")) return;
            const world = await import("./online/world");
            world.resetDemo();
            window.location.reload();
          }}
        >
          Reset offline games
        </button>
      </main>
    );
  }
}

export default function App({ onLobbyBack }: { onLobbyBack?: () => void }) {
  const invitation = useIncomingTableLink();
  const [offline, setMode] = useState(readOfflineMode);
  const publicPage = ["/download", "/membership"].includes(window.location.pathname);
  // Cold-start offline without contacting the identity provider. Once opened,
  // keep the live session in memory so switching modes doesn't sign a player out.
  const [sessionOpened, setSessionOpened] = useState(!offline || publicPage || !!invitation.pending);
  const [openLodgeOnEntry, setOpenLodgeOnEntry] = useState(false);
  const setOffline = (value: boolean) => {
    rememberOfflineMode(value);
    setOpenLodgeOnEntry(value);
    if (!value) setSessionOpened(true);
    setMode(value);
  };
  const playOffline = offline && !publicPage && !invitation.pending;
  const lodge = invitation.arrival ? <TableLinkLanding key={JSON.stringify(invitation.arrival)} link={invitation.arrival}
    onClose={invitation.close} onAccept={link => { setOffline(false); invitation.accept(link); }} /> : playOffline ? (
    <Suspense fallback={null}>
      <OfflineLodge openLodgeOnEntry={openLodgeOnEntry} />
    </Suspense>
  ) : <MvpApp invitation={invitation.pending} onInvitationClose={invitation.consume} />;
  return (
    <AppRecovery>
      <DisplaySettingsProvider>
        <PlayModeContext.Provider value={{ offline, setOffline }}>
          <NativeLifecycle offline={playOffline} onLobbyBack={onLobbyBack} />
          {sessionOpened || !playOffline ? <ClubSession>{lodge}</ClubSession> : lodge}
        </PlayModeContext.Provider>
      </DisplaySettingsProvider>
    </AppRecovery>
  );
}
