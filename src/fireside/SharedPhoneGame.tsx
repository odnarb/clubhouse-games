import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { useSwipeDismiss } from "../components/use-swipe-dismiss";
import { createGame, cardValueFits, other, scoreOf, type Player } from "../game/engine";
import { readyForSharedDeal, playSharedAction, sharedPhoneActor, type SharedPhoneState } from "../game/shared-phone";
import { reviewedShowSteps, settleShowForReview } from "../game/score-review";
import { cardName, sortHand } from "../game/cards";
import { toggleCribCard } from "./table/crib-selection";
import { validGame } from "../online/persistence";
import { useLargeCards } from "../display-settings";
import { protectSharedHand, useKeepTableAwake } from "../use-game-navigation";
import { PlayingCard } from "./cards";
import { Board } from "./Board";
import { WinningPoints } from "./table/WinningPoints";
import { VictoryCelebration } from "./table/VictoryCelebration";
import { SpectatorPlays } from "./table/parts";
import { HandScoreReview } from "./table/panels";
import { IconFriends } from "./icons";

const savedKey = "table121.sharedPhone.v1";
function resumeGame() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(savedKey) ?? "null");
    return validGame(saved) && !saved.rules ? settleShowForReview(saved) : null;
  } catch { return null; }
}

export function SharedPhoneEntry() {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="club-text-button shared-phone-entry" onClick={() => setOpen(true)}><IconFriends />Pass and play</button>
    {open && <SharedPhoneGame onClose={() => setOpen(false)} />}
  </>;
}

function SharedPhoneGame({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dismissRef = useSwipeDismiss(dialog, () => dialog.current?.close(), { handleOnly: true });
  const [game, setGame] = useState<SharedPhoneState | null>(resumeGame);
  const [firstName, setFirst] = useState("Player 1"), [secondName, setSecond] = useState("Player 2");
  const [target, setTarget] = useState(61);
  const [revealed, setRevealed] = useState<Player | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [ending, setEnding] = useState(false);
  const [message, setMessage] = useState("");
  const [privateReady, setPrivateReady] = useState(Capacitor.getPlatform() !== "android");
  const large = useLargeCards();
  const actor = game && sharedPhoneActor(game);
  useKeepTableAwake(!!game && game.phase !== "game-over");
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const cover = () => { setRevealed(null); setChosen([]); };
    const visibility = () => { if (document.hidden) cover(); };
    const active = (e: Event) => { if (!(e as CustomEvent<boolean>).detail) cover(); };
    const back = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); node.close(); };
    const orientation = window.matchMedia("(orientation: landscape)");
    orientation.addEventListener("change", cover);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", cover);
    window.addEventListener("blur", cover);
    window.addEventListener("orientationchange", cover);
    window.addEventListener("table121:app-active", active);
    window.addEventListener("table121:back", back, true);
    return () => {
      orientation.removeEventListener("change", cover);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", cover);
      window.removeEventListener("blur", cover);
      window.removeEventListener("orientationchange", cover);
      window.removeEventListener("table121:app-active", active);
      window.removeEventListener("table121:back", back, true);
    };
  }, []);
  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    let active = true;
    void protectSharedHand(true).then(() => { if (active) setPrivateReady(true); })
      .catch(() => { if (active) setMessage("Reopen the updated app to show private hands."); });
    return () => { active = false; void protectSharedHand(false).catch(() => {}); };
  }, []);
  const save = (next: SharedPhoneState | null) => {
    setGame(next); setChosen([]); setMessage("");
    setRevealed(null);
    if (next && actor && actor === sharedPhoneActor(next) && next.hand === game?.hand && game?.phase === next.phase) setRevealed(actor);
    try {
      if (next) localStorage.setItem(savedKey, JSON.stringify(next));
      else { localStorage.removeItem(savedKey); localStorage.removeItem(savedKey + ".result"); }
    } catch { setMessage("This device could not save the game for later."); }
  };
  const select = (id: string) => {
    setChosen(game?.phase === "discard" ? toggleCribCard(chosen, id) : chosen.includes(id) ? [] : [id]);
  };
  const reviewing = game?.phase === "show" && !!game.show;
  const latest = game?.events.filter(e => e.kind === "card" || e.kind === "peg" || e.kind === "go" || e.kind === "last").slice(-2) ?? [];
  const hand = game && actor && revealed === actor && privateReady ? sortHand(game.phase === "discard" ? game.hands[actor] : game.peg.remaining[actor]) : [];
  return <dialog className="shared-phone-game" data-finished={game?.winner ? true : undefined} data-score-review={reviewing || undefined} ref={dismissRef} onClose={onClose} aria-labelledby="shared-phone-title">
    <div className="shared-phone-inner">
      <header data-swipe-handle><h2 id="shared-phone-title">Pass and play</h2><button type="button" className="club-text-button" onClick={() => dialog.current?.close()}>{game && !game.winner ? "Save & close" : "Close"}</button></header>
      {!game ? <form className="shared-phone-setup" onSubmit={e => {
        e.preventDefault();
        const names = { you: firstName.trim() || "Player 1", opp: secondName.trim() || "Player 2" };
        if (names.you.toLocaleLowerCase() === names.opp.toLocaleLowerCase()) { setMessage("Use two different names so each player knows when to take the phone."); return; }
        save(createGame({ names, target }));
      }}>
        <label>First player<input className="fs-input" maxLength={24} value={firstName} onChange={e => setFirst(e.target.value)} /></label>
        <label>Second player<input className="fs-input" maxLength={24} value={secondName} onChange={e => setSecond(e.target.value)} /></label>
        <label>Play to<select className="fs-input" value={target} onChange={e => setTarget(Number(e.target.value))}><option value={61}>61 points</option><option value={121}>121 points</option></select></label>
        <button className="fs-btn" type="submit">Deal the cards</button>
      </form> : <>
        {!game.winner && <div className="shared-phone-scores">{(["you","opp"] as const).map(s => <span key={s}>{game.names[s]} <strong>{scoreOf(game,s)}</strong></span>)}</div>}
        {!game.winner && !large && !reviewing && <div className="shared-phone-board"><Board pegs={game.pegs} target={game.target} /></div>}
        {ending ? <section className="shared-phone-handoff"><h3>End this shared game?</h3><p>The saved game for these two players will be cleared.</p>
          <button type="button" className="fs-btn" onClick={() => setEnding(false)}>Keep playing</button>
          <button type="button" className="club-text-button" onClick={() => { setEnding(false); save(null); }}>End game</button></section>
        : game.winner ? <WinningPoints storageKey={savedKey + ".result"} names={game.names}
          game={{ ...game, sequence: game.peg.sequence, previous: game.peg.previous, step: game.show?.steps[game.show.index], review: reviewedShowSteps(game) }}>
          <VictoryCelebration headingId="shared-victory-heading" title={`${game.names[game.winner]} won!`}
            detail="" practice names={[game.names[game.winner], game.names[other(game.winner)]]}
            scores={[scoreOf(game, game.winner), scoreOf(game, other(game.winner))]}
            action={<button type="button" className="fs-btn fs-victory-next" onClick={() => save(null)}>New game</button>} />
        </WinningPoints>
        : reviewing ? <div className="shared-phone-review">
          <HandScoreReview key={game.hand} steps={reviewedShowSteps(game)} starter={game.starter} names={game.names}
            initialReviewComplete={Boolean(game.show?.readySeat)}
            readyControls={<fieldset className="shared-phone-ready">
              <legend>Ready for next hand</legend>
              {(["you", "opp"] as const).map(seat => {
                const confirmed = game.show?.readySeat === seat;
                return <button key={seat} type="button" className="fs-btn" disabled={confirmed}
                  aria-label={game.names[seat] + (confirmed ? " is ready" : ", ready for next hand")}
                  onClick={() => save(readyForSharedDeal(game, seat))}>{game.names[seat]}{confirmed && " ✓"}</button>;
              })}
            </fieldset>} />
        </div> : actor && (revealed !== actor || !privateReady) ? <section className="shared-phone-handoff">
          <h3>Pass to {game.names[actor]}</h3><p>Both hands are covered.</p>
          <button type="button" className="fs-btn" disabled={!privateReady} onClick={() => setRevealed(actor)}>Ready</button>
          <button type="button" className="club-text-button" onClick={() => setEnding(true)}>End game…</button>
        </section> : actor && <section className="shared-phone-hand">
          <h3>{game.names[actor]} · {game.phase === "discard" ? "Choose two discards" : "Play a card"}</h3>
          <p>Hand {game.hand} · {game.names[game.dealer]}’s crib{game.starter ? " · Starter " + cardName(game.starter) : ""}</p>
          {game.phase === "pegging" && <div><strong>Count {game.peg.count}</strong>
            <SpectatorPlays phase={game.phase} peg={game.peg} names={game.names} />
            {latest.filter(e => e.kind !== "card").map(e => <p key={e.id}>{game.names[e.player]} · {e.label}</p>)}</div>}
          <div className="shared-phone-faces">{hand.map(card => <button type="button" key={card.id} aria-label={cardName(card)} aria-pressed={chosen.includes(card.id)}
            disabled={game.phase === "pegging" && !cardValueFits(card,game.peg.count)} onClick={() => select(card.id)}><PlayingCard card={card} width="var(--shared-card)" selected={chosen.includes(card.id)} /></button>)}</div>
          <button type="button" className="fs-btn" disabled={chosen.length !== (game.phase === "discard" ? 2 : 1)} onClick={() => save(playSharedAction(game,
            game.phase === "discard" ? { type: "discard", player: actor, cardIds: chosen } : { type: "play", player: actor, cardId: chosen[0] }))}>{game.phase === "discard" ? "Send to crib" : "Play selected card"}</button>
          <button type="button" className="club-text-button" onClick={() => { setChosen([]); setRevealed(null); }}>Cover my hand</button>
        </section>}
      </>}
      {message && <p role="status">{message}</p>}
    </div>
  </dialog>;
}
