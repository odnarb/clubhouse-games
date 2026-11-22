import type { Player } from "./engine";

export type HandPoints = { pegging: number; hand: number; crib: number; heels: number };
export type HandLedger = { number: number; dealer: Player; you: HandPoints; opp: HandPoints };
export const emptyHandPoints = (): HandPoints => ({ pegging: 0, hand: 0, crib: 0, heels: 0 });

/** Record both columns in the account owner's seating order. */
export function personalScorecard(rows: HandLedger[], seat: Player): HandLedger[] {
  if (seat === "you") return rows;
  return rows.map((row) => ({
    number: row.number,
    dealer: row.dealer === "you" ? "opp" : "you",
    you: row.opp,
    opp: row.you,
  }));
}
