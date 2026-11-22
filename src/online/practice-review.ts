import { lastItem } from "../last-item";
import type { Card } from "../game/cards";
import type { GameAction, GameState, Player } from "../game/engine";

export type PracticeHand = {
  number: number;
  ownCrib: boolean;
  kept: Card[];
  discarded: Card[];
  starter: Card | null;
  turns: { count: number; card: Card | null }[];
};

/** Called only after the reducer accepts the action at a personal practice table. */
export function recordPracticeTurn(
  hands: PracticeHand[],
  before: GameState,
  after: GameState,
  action: GameAction,
  seat: Player,
): PracticeHand[] {
  if (action.type === "discard" && action.player === seat) {
    return [
      ...hands,
      {
        number: before.hand,
        ownCrib: before.dealer === seat,
        kept: after.hands[seat],
        discarded: before.hands[seat].filter((card) => action.cardIds.includes(card.id)),
        starter: null,
        turns: [],
      },
    ];
  }
  const hand = lastItem(hands);
  if (!hand || hand.number !== before.hand) return hands;
  if (action.type === "cut") return [...hands.slice(0, -1), { ...hand, starter: after.starter }];
  if ((action.type !== "play" && action.type !== "go") || action.player !== seat) return hands;
  const card =
    action.type === "play" ? before.peg.remaining[seat].find((c) => c.id === action.cardId)! : null;
  return [
    ...hands.slice(0, -1),
    { ...hand, turns: [...hand.turns, { count: before.peg.count, card }] },
  ];
}
