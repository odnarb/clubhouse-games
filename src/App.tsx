import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { App as NativeApp } from "@capacitor/app";
import "./fireside/fireside.css";
import { MvpApp } from "./mvp/MvpApp";
import { ClubSession } from "./mvp/session";
import { setAudioActive } from "./fireside/audio";

const PracticeView = lazy(() => import("./fireside/PracticeView"));

function NativeLifecycle({ practice }: { practice: boolean }) {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const back = NativeApp.addListener("backButton", async () => {
      // Dispatch below window so modal/subview capture handlers run before the
      // shell's bubble fallback, regardless of listener registration order.
      const event = new Event("table121:back", { cancelable: true, bubbles: true });
      if (!document.dispatchEvent(event)) return;
      if (practice) {
        const world = await import("./online/world");
        const { nav } = world.getWorld();
        if (nav.stack.length) return world.goBack();
        if (nav.tab !== "lodge") return world.openTab("lodge");
        world.flushWorld();
      }
      void NativeApp.minimizeApp();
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
      void back.then((listener) => listener.remove());
      void state.then((listener) => listener.remove());
    };
  }, [practice]);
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
      <main className="grid min-h-dvh place-content-center gap-5 bg-ember p-8 text-center text-ivory">
        <h1 className="font-garamond text-4xl">Let’s reopen the lodge</h1>
        <p>The app could not restore this screen. Reopen it to reconnect.</p>
        <button className="fs-btn" onClick={() => window.location.reload()}>
          Reopen the clubhouse
        </button>
        <button
          className="club-text-button"
          onClick={async () => {
            const world = await import("./online/world");
            world.resetDemo();
            window.location.reload();
          }}
        >
          Reset offline practice data
        </button>
      </main>
    );
  }
}

export default function App() {
  const [practice, setPractice] = useState(false);
  return (
    <AppRecovery>
      <ClubSession>
        <NativeLifecycle practice={practice} />
        {practice ? (
          <Suspense
            fallback={
              <main className="club-page" role="status">
                Opening offline practice…
              </main>
            }
          >
            <PracticeView onExit={() => setPractice(false)} />
          </Suspense>
        ) : (
          <MvpApp onPractice={() => setPractice(true)} />
        )}
      </ClubSession>
    </AppRecovery>
  );
}
