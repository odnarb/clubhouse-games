import type { Card } from "../src/game/cards";
import type { GameState, Player } from "../src/game/engine";
import type { HandLedger } from "../src/game/scorecard";
import { scoreHandTotal } from "../src/game/scoring";
import { reviewedShowCount } from "../src/game/score-review";

export const GAME_XP = 25;
export const GOOD_HAND_POINTS = 12, GREAT_HAND_POINTS = 16;
export const GOOD_HAND_XP = 5, GREAT_HAND_XP = 10;
export type BestHand = { points: number; cards: Card[]; starter: Card };
export type CareerProgress = { careerXp: number; bestHand: BestHand | null };
export type MatchHandRewards = { bestHand: BestHand | null; goodHands: number; greatHands: number };
export type MatchCareerReceipt = MatchHandRewards & { handXp: number; completionXp: number; totalXp: number };

export function handXp(points: number) {
  return points >= GREAT_HAND_POINTS ? GREAT_HAND_XP : points >= GOOD_HAND_POINTS ? GOOD_HAND_XP : 0;
}

export function creditHand(progress: CareerProgress, hand: BestHand): CareerProgress {
  return {
    careerXp: progress.careerXp + handXp(hand.points),
    bestHand: !progress.bestHand || hand.points > progress.bestHand.points ? hand : progress.bestHand,
  };
}

/** Update the new reducer result only when its owner's career actually receives the hand. */
export function recordMatchHand(game: GameState, owner: Player, hand: BestHand) {
  if (!game.matchHands) return; // This match began before per-match earnings were recorded.
  const prior = game.matchHands[owner];
  const xp = handXp(hand.points);
  game.matchHands[owner] = {
    bestHand: prior?.bestHand && prior.bestHand.points >= hand.points ? prior.bestHand : hand,
    goodHands: (prior?.goodHands ?? 0) + Number(xp === GOOD_HAND_XP),
    greatHands: (prior?.greatHands ?? 0) + Number(xp === GREAT_HAND_XP),
  };
}

export function matchCareerReceipt(game: GameState | null, seat: Player | null,
    reason?: "completed" | "forfeit" | "disconnect" | null): MatchCareerReceipt | null {
  if (!game?.matchHands || !seat || game.phase !== "game-over" || !game.winner || !reason) return null;
  const tally = game.matchHands[seat] ?? { bestHand: null, goodHands: 0, greatHands: 0 };
  const bonus = tally.goodHands * GOOD_HAND_XP + tally.greatHands * GREAT_HAND_XP;
  const completionXp = reason === "completed" ? GAME_XP : 0;
  return { ...tally, handXp: bonus, completionXp, totalXp: completionXp + bonus };
}

/** Each owner receives credit exactly once, even when both hands are counted in one move. */
export function newlyCountedHands(before: GameState, after: GameState) {
  const starter = after.starter;
  if (!after.show || !starter) return [];
  const first = before.hand === after.hand ? reviewedShowCount(before) : 0;
  return after.show.steps.slice(first, reviewedShowCount(after)).filter(step => !step.isCrib)
    .map(step => ({ owner: step.owner, hand: { points: step.score.total, cards: step.cards, starter } }));
}

type CareerRecord = { reason?: string; you: number; them: number; scorecard?: HandLedger[] };

/** Before hand awards existed, retained finished archives are the only proof of personal counted hands. */
export function creditArchivedHands(progress: CareerProgress, record: CareerRecord) {
  if (!recordedGameXp(record)) return progress;
  for (const row of record.scorecard ?? []) {
    const starter = row.cards?.starter;
    const cards = row.cards?.shown.find(hand => hand.owner === "you" && !hand.isCrib)?.cards;
    if (!starter || cards?.length !== 4) continue;
    const points = scoreHandTotal(cards[0], cards[1], cards[2], cards[3], starter);
    progress = creditHand(progress, { points, cards, starter });
  }
  return progress;
}

export const BOARD_FINISHES = {
  room: { name: "Room board", level: 1 },
  honey: { name: "Honeywood & Brass", level: 2 },
  mahogany: { name: "Mahogany Diamond", level: 3 },
  maple: { name: "Maple Marquetry", level: 5 },
} as const;
export type BoardFinish = keyof typeof BOARD_FINISHES;
export const boardFinishes = Object.keys(BOARD_FINISHES) as BoardFinish[];
export function isBoardFinish(value: unknown): value is BoardFinish {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(BOARD_FINISHES, value);
}

/** Level 2 takes 50 XP. Each later threshold adds another 25 XP to the previous level's cost. */
export function levelFloor(level: number) {
  return GAME_XP * (level - 1) * (level + 2) / 2;
}
export function careerLevel(xp = 0) {
  return Number.isSafeInteger(xp) && xp >= 0 ? Math.floor((Math.sqrt(9 + 8 * xp / GAME_XP) - 1) / 2) : 1;
}
export function availableFinish(candidate: unknown, xp: number | undefined): BoardFinish {
  return isBoardFinish(candidate) && BOARD_FINISHES[candidate].level <= careerLevel(xp) ? candidate : "room";
}
export function recordedGameXp(record: { reason?: string; you: number; them: number }) {
  // Older practice records omitted the finish reason. Only a full 121 proves completion:
  // a score of 61 might have been a forfeit in a game to 121.
  return record.reason === "completed" || (record.reason == null && Math.max(record.you, record.them) === 121) ? GAME_XP : 0;
}
