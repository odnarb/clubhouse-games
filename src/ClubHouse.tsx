import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as NativeApp } from "@capacitor/app";
import { browserEntry, clubGames, gamePaths as paths, type GameEntry as Entry } from "./game-entry";
import { GameNavigation } from "./GameSwitch";
import { nativeLinks } from "./mvp/native-links";
import { gameWindow } from "./game-window";

const Cribbage = lazy(() => import("./App"));
const Poker = lazy(() => import("./poker/PokerApp"));
const native = Capacitor.getPlatform() === "android";

export default function ClubHouse() {
  const [entry, setEntry] = useState<Entry | null>(() => native ? null : browserEntry());
  const [cribbageHasLobbyBack, setCribbageHasLobbyBack] = useState(false);
  const navigate = useCallback((next: Entry) => {
    setCribbageHasLobbyBack(next === "cribbage");
    if (native) void gameWindow.openGame({ entry: next });
    if (browserEntry() !== next) {
      if (native) history.replaceState(null, "", paths[next]);
      else history.pushState(null, "", paths[next]);
    }
    setEntry(next);
  }, []);
  useEffect(() => {
    if (Capacitor.isNativePlatform()) nativeLinks.start();
    if (!native) {
      const onPop = () => setEntry(browserEntry());
      window.addEventListener("popstate", onPop);
      return () => window.removeEventListener("popstate", onPop);
    }
    let active = true;
    let changed = false;
    const receive = (next: Entry) => {
      if (!active) return;
      setCribbageHasLobbyBack(false);
      if (browserEntry() !== next) history.replaceState(null, "", paths[next]);
      setEntry(next);
    };
    const subscription = gameWindow.addListener("gameEntryChanged", ({ entry: next }) => {
      changed = true;
      receive(next);
    });
    void subscription.then(() => gameWindow.gameEntry()).then(({ entry: next }) => {
      if (!changed) receive(next);
    }).catch(() => receive(browserEntry()));
    return () => { active = false; void subscription.then(handle => handle.remove()); };
  }, []);
  useEffect(() => {
    if (!entry) return;
    document.title = entry === "clubhouse" ? "ClubHouse" : clubGames[entry].name;
    if (!native || entry === "cribbage") return;
    const back = NativeApp.addListener("backButton", () => {
      if (!document.dispatchEvent(new Event("table121:back", { cancelable: true, bubbles: true }))) return;
      if (entry === "poker") navigate("clubhouse");
      else void NativeApp.minimizeApp();
    });
    return () => { void back.then(handler => handler.remove()); };
  }, [entry, navigate]);
  const returnToHub = useCallback(() => navigate("clubhouse"), [navigate]);

  if (!entry) return null;
  if (entry !== "clubhouse") return <GameNavigation.Provider value={navigate}>
    <Suspense fallback={<div className="ch-loading" role="status">Opening {clubGames[entry].name}…</div>}>
      {entry === "cribbage" ? <Cribbage onLobbyBack={cribbageHasLobbyBack ? returnToHub : undefined} /> : <Poker onExit={returnToHub} />}
    </Suspense>
  </GameNavigation.Provider>;
  return <main className="ch-home">
    <section className="ch-hall">
      <header><img src="/clubhouse-launch.webp" alt="" /><h1>ClubHouse</h1></header>
      <nav aria-label="Games">
        {(["cribbage", "poker"] as const).map(game => <button key={game} onClick={() => navigate(game)}>
          <img src={clubGames[game].icon} alt="" /><span><strong>{clubGames[game].name}</strong><small>{clubGames[game].game}</small></span><b aria-hidden="true">›</b>
        </button>)}
      </nav>
    </section>
  </main>;
}
