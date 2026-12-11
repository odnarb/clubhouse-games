import { newDeck, sortHand, type Card } from "./cards";
import { scoreHandTotal } from "./scoring";

export type DiscardChoice = { cards: Card[]; hand: number; crib: number; net: number };
export type DiscardReview = {
  ownCrib: boolean;
  chosen: DiscardChoice;
  alternative: DiscardChoice;
  favoredChoice: boolean;
};
export type DailyDeal = { day: string; ownCrib: boolean; cards: Card[] };
export type DailyAnswer = { day: string; cardIds: string[] };

const pack = newDeck();

/** Stable, public daily puzzle. This generator is never used for a live deck. */
export function dailyDeal(day: string): DailyDeal {
  const daysSinceEpoch = Math.floor(Date.parse(day + "T00:00:00Z") / 86_400_000);
  // Mix adjacent UTC dates before drawing so successive puzzles explore the whole pack.
  let seed = Math.imul(daysSinceEpoch ^ 0x121da17, 0x85ebca6b);
  seed = Math.imul(seed ^ (seed >>> 13), 0xc2b2ae35);
  seed ^= seed >>> 16;
  const deck = [...pack];
  for (let i = 0; i < 6; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const at = i + Math.floor((seed / 0x1_0000_0000) * (deck.length - i));
    [deck[i], deck[at]] = [deck[at], deck[i]];
  }
  return { day, ownCrib: daysSinceEpoch % 2 === 0, cards: sortHand(deck.slice(0, 6)) };
}

export function validDiscard(hand: Card[], choice: unknown): choice is string[] {
  return (
    Array.isArray(choice) &&
    choice.length === 2 &&
    choice[0] !== choice[1] &&
    choice.every((id) => hand.some((card) => card.id === id))
  );
}

/** Only the owner's six are inputs. Every unseen starter, opposing pair and choice of starter
 * within that triple is equally likely. Pegging, board position and strategic discards are excluded. */
export function reviewDiscard(hand: Card[], cardIds: string[], ownCrib: boolean): DiscardReview {
  if (
    hand.length !== 6 ||
    new Set(hand.map((c) => c.id)).size !== 6 ||
    !validDiscard(hand, cardIds)
  )
    throw new Error("The original six cards and two discards are required.");
  const cards = sortHand(hand);
  const unknown = pack.filter((c) => !cards.some((held) => held.id === c.id));
  const options: DiscardChoice[] = [];
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const [a, b, c, d] = cards.filter((_, pos) => pos !== i && pos !== j);
      const toss = [cards[i], cards[j]];
      let handSum = 0;
      let cribSum = 0;
      let cribCount = 0;
      for (let first = 0; first < unknown.length; first++) {
        const x = unknown[first];
        handSum += scoreHandTotal(a, b, c, d, x);
        for (let second = first + 1; second < unknown.length; second++) {
          const y = unknown[second];
          for (let third = second + 1; third < unknown.length; third++) {
            const z = unknown[third];
            cribSum += scoreHandTotal(toss[0], toss[1], x, y, z, true);
            cribSum += scoreHandTotal(toss[0], toss[1], x, z, y, true);
            cribSum += scoreHandTotal(toss[0], toss[1], y, z, x, true);
            cribCount += 3;
          }
        }
      }
      const handMean = handSum / unknown.length;
      const cribMean = cribSum / cribCount;
      options.push({
        cards: toss,
        hand: handMean,
        crib: cribMean,
        net: handMean + (ownCrib ? cribMean : -cribMean),
      });
    }
  }
  options.sort((a, b) => b.net - a.net);
  const chosen = options.find((option) => option.cards.every((c) => cardIds.includes(c.id)))!;
  const alternative = options.find((option) => option !== chosen)!;
  return { ownCrib, chosen, alternative, favoredChoice: chosen.net >= options[0].net - 1e-9 };
}
