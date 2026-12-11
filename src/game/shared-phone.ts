import { gameReducer, nextHandAction, other, resolveForcedGo, type GameAction, type GameState, type Player } from "./engine";
import { settleShowForReview } from "./score-review";

export type SharedPhoneState = Omit<GameState, "show"> & {
  show: (NonNullable<GameState["show"]> & { readySeat?: Player }) | null;
};

export function sharedPhoneActor(game: GameState): Player | null {
  if (game.phase === "discard") {
    const first = other(game.dealer);
    return game.discarded[first] ? game.dealer : first;
  }
  return game.phase === "pegging" ? game.peg.turn : null;
}

/** Resolve public transitions before the phone is passed. No opponent is automated. */
export function playSharedAction(game: SharedPhoneState, action: GameAction): SharedPhoneState {
  if (game.phase === "show") return game;
  let next = gameReducer(game, action);
  if (next === game) return game;
  if (next.phase === "cut") next = gameReducer(next, { type: "cut", index: 0 });
  next = resolveForcedGo(next);
  if (next.phase === "pegging" && next.peg.done) next = gameReducer(next, { type: "start-show" });
  return settleShowForReview(next);
}

export function readyForSharedDeal(game: SharedPhoneState, seat: Player): SharedPhoneState {
  if (game.phase !== "show" || !game.show || game.show.index !== 2 || game.pendingCount || game.show.readySeat === seat) return game;
  if (game.show.readySeat) return gameReducer(game, nextHandAction(game));
  return { ...game, show: { ...game.show, readySeat: seat } };
}
