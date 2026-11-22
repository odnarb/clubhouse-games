import { randomInt } from "node:crypto";
import { newDeck } from "../src/game/cards";
import { gameReducer, type GameState, type Player } from "../src/game/engine";
import type { CreateTableInput, MatchType, Visibility } from "../shared/protocol";
import { bool, requireThat, text } from "./errors";
import type { MemberDoc, TableDoc } from "./model";

export const seats: Player[] = ["you", "opp"];
export const seatOf = (table: TableDoc, id: string) =>
  seats.find((s) => table.seats[s] === id) ?? null;
export const secureShuffle = <T>(items: T[]) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};
export function freshGame(names: Record<Player, string>, target: number): GameState {
  const cuts = secureShuffle(newDeck()),
    you = cuts[0],
    opp = cuts.find((c) => c.rank !== you.rank)!;
  // new-game only reads the previous event counter; all actual shuffle/cut inputs come from node:crypto.
  return gameReducer({ nextEventId: 0 } as GameState, {
    type: "new-game",
    names,
    target,
    cut: { you, opp },
    deck: secureShuffle(newDeck()),
  });
}
export const visibility = (value: unknown): Visibility => {
  requireThat(
    ["public", "friends", "private"].includes(value as string),
    400,
    "INVALID_INPUT",
    "Choose public, friends or private.",
  );
  return value as Visibility;
};
export const matchType = (value: unknown): MatchType => {
  requireThat(
    value === undefined || value === "casual" || value === "rated",
    400,
    "INVALID_INPUT",
    "Choose casual or rated play.",
  );
  requireThat(
    value !== "rated",
    400,
    "RATING_NOT_ACTIVE",
    "Rated play is not available yet. Choose a casual game.",
  );
  return "casual";
};
export function makeTable(
  id: string,
  host: MemberDoc,
  input: CreateTableInput,
  at: string,
): TableDoc {
  requireThat(
    input.target === 61 || input.target === 121,
    400,
    "INVALID_INPUT",
    "Game length must be 61 or 121.",
  );
  return {
    id,
    name: text(input.name, "Table name", 1, 28),
    hostId: host.id,
    visibility: visibility(input.visibility),
    target: input.target,
    spectators: bool(input.spectators, "Spectators"),
    matchType: matchType(input.matchType),
    status: "waiting",
    seats: { you: host.id, opp: null },
    memberIds: [host.id],
    invitedMemberIds: [],
    game: null,
    revision: 1,
    gameNo: 0,
    settledGameNo: 0,
    acknowledged: [],
    rematchRequested: [],
    endReason: null,
    createdAt: at,
    updatedAt: at,
    processed: {},
    tournamentId: null,
  };
}
