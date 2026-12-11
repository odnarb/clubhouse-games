import type { Card } from "./cards";
import type { HandLedger } from "./scorecard";

/** A preview belongs to one recorded hand, in the match owner's perspective. */
export function matchPreviewCards(rows?: HandLedger[]): Card[] {
  for (const { cards } of rows ?? []) {
    if (!cards) continue;
    if (cards.dealt?.length) return cards.dealt.slice(0, 3);
    if (cards.shown.length) return cards.shown[0].cards.slice(0, 3);
    const played = cards.plays.flatMap(({ card }) => card ? [card] : []);
    if (played.length) return played.slice(0, 3);
    if (cards.starter) return [cards.starter];
  }
  return [];
}
