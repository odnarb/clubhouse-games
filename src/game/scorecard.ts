import type { Player } from "./engine";
import type { Card } from "./cards";

export type HandPoints = { pegging: number; hand: number; crib: number; heels: number };
export type HandCards = {
  starter: Card | null;
  /** A null card is an explicit Go. Count is the running total at the end of this play. */
  plays: { by: Player; card: Card | null; count: number }[];
  shown: { owner: Player; isCrib: boolean; cards: Card[] }[];
  /** Only the archive owner's original hand and their own discards are included. */
  dealt?: Card[];
  discarded?: Card[];
};
export type HandLedger = { number: number; dealer: Player; you: HandPoints; opp: HandPoints; cards?: HandCards };
/** Private until settlement. Never return an engine row to a player or spectator. */
export type GameHandLedger = HandLedger & { pockets?: Record<Player, { dealt: Card[]; discarded: Card[] }> };
export const emptyHandPoints = (): HandPoints => ({ pegging: 0, hand: 0, crib: 0, heels: 0 });

/** Build an allowlisted archive in the owner's seating order; the other seat's private cards stay at the table. */
export function personalScorecard(rows: GameHandLedger[], seat: Player): HandLedger[] {
  const relative = (player: Player): Player => player === seat ? "you" : "opp";
  return rows.map(({ number, dealer, you, opp, cards, pockets }) => {
    const row: HandLedger = { number, dealer: relative(dealer), you: seat === "you" ? you : opp, opp: seat === "you" ? opp : you };
    if (cards) {
      const own = pockets?.[seat];
      row.cards = {
        starter: cards.starter,
        plays: cards.plays.map(({ by, card, count }) => ({ by: relative(by), card, count })),
        shown: cards.shown.map(({ owner, isCrib, cards }) => ({ owner: relative(owner), isCrib, cards })),
        ...(own && { dealt: own.dealt, discarded: own.discarded }),
      };
    }
    return row;
  });
}
