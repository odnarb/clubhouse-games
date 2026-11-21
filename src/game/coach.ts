import { cardName, cardValue, newDeck, type Card } from "./cards";
import { itemLabel, scoreHand, scorePegging, sumPoints } from "./scoring";

/** The adviser deliberately cannot receive a deck, an opponent hand or an unshown crib. */
export type CoachPosition = {
  phase: "discard" | "pegging";
  ownHand: Card[];
  ownCrib: boolean;
  count: number;
  sequence: Card[];
  previous: Card[];
  starter: Card | null;
};
export type CoachOption = {
  cardIds: string[];
  label: string;
  points: number;
  metric: "average-hand" | "immediate-points";
};
export type CoachAdvice = {
  method: "table121-engine-v1";
  action: "discard" | "play" | "go";
  cardIds: string[];
  headline: string;
  explanation: string[];
  alternatives: CoachOption[];
};
const round = (value: number) => Math.round(value * 100) / 100;
const names = (cards: Card[]) => cards.map(cardName).join(" and ");

/** Small, explicit crib heuristic; this is not the expected score of a complete crib. */
function cribConnection([a, b]: Card[]) {
  return (
    (a.rank === b.rank ? 2 : 0) +
    (cardValue(a) + cardValue(b) === 15 ? 2 : 0) +
    (a.rank === 5 ? 1 : 0) +
    (b.rank === 5 ? 1 : 0) +
    (Math.abs(a.rank - b.rank) === 1 ? 0.5 : 0) +
    (a.suit === b.suit ? 0.2 : 0)
  );
}

/** Deterministic cribbage analysis. No external model, random sampling, or secret game state. */
export function advisePosition(position: CoachPosition): CoachAdvice {
  const hand = position.ownHand;
  if (position.phase === "discard") {
    if (hand.length !== 6) throw new Error("Discard analysis requires your six-card hand.");
    const known = new Set(hand.map((card) => card.id));
    const starters = newDeck().filter((card) => !known.has(card.id));
    const options: { cards: Card[]; average: number; value: number }[] = [];
    for (let i = 0; i < hand.length; i++) {
      for (let j = i + 1; j < hand.length; j++) {
        const cards = [hand[i], hand[j]];
        const keep = hand.filter((_, index) => index !== i && index !== j);
        const average =
          starters.reduce((sum, starter) => sum + scoreHand(keep, starter).total, 0) /
          starters.length;
        options.push({
          cards,
          average,
          value: average + (position.ownCrib ? 1 : -1) * cribConnection(cards),
        });
      }
    }
    options.sort(
      (a, b) =>
        b.value - a.value ||
        a.cards
          .map((c) => c.id)
          .join()
          .localeCompare(b.cards.map((c) => c.id).join()),
    );
    const best = options[0];
    return {
      method: "table121-engine-v1",
      action: "discard",
      cardIds: best.cards.map((card) => card.id),
      headline: `Consider discarding ${names(best.cards)}.`,
      explanation: [
        `The four cards you keep average ${round(best.average)} hand points across all 46 possible starters. This excludes pegging and the crib.`,
        position.ownCrib
          ? "It is your crib. The ranking also gives a small preference to pairs, fifteens, fives and connected cards in your discard."
          : "It is your opponent’s crib. The ranking also penalizes giving away pairs, fifteens, fives and connected cards.",
        "This is an estimate from your cards, not a guarantee or knowledge of the hidden cards.",
      ],
      alternatives: options.slice(1, 3).map((option) => ({
        cardIds: option.cards.map((card) => card.id),
        label: names(option.cards),
        points: round(option.average),
        metric: "average-hand",
      })),
    };
  }
  const playable = hand.filter((card) => position.count + cardValue(card) <= 31);
  if (!playable.length)
    return {
      method: "table121-engine-v1",
      action: "go",
      cardIds: [],
      headline: "Say Go.",
      explanation: [
        "None of your remaining cards fits without taking the count above 31. You cannot play a card on this turn.",
      ],
      alternatives: [],
    };
  const known = new Set(
    [
      ...hand,
      ...position.sequence,
      ...position.previous,
      ...(position.starter ? [position.starter] : []),
    ].map((card) => card.id),
  );
  const unknown = newDeck().filter((card) => !known.has(card.id));
  const options = playable
    .map((card) => {
      const count = position.count + cardValue(card);
      const sequence = [...position.sequence, card];
      const items = scorePegging(sequence, count);
      const points = sumPoints(items);
      const responses = count === 31 ? [] : unknown.filter((next) => count + cardValue(next) <= 31);
      const responseRisk = responses.length
        ? responses.reduce(
            (sum, next) =>
              sum + sumPoints(scorePegging([...sequence, next], count + cardValue(next))),
            0,
          ) / responses.length
        : 0;
      // Prioritize actual points; a one-reply heuristic breaks close decisions.
      const value = points * 4 - responseRisk + cardValue(card) * 0.025;
      return { card, count, points, items, value };
    })
    .sort((a, b) => b.value - a.value || a.card.id.localeCompare(b.card.id));
  const best = options[0];
  return {
    method: "table121-engine-v1",
    action: "play",
    cardIds: [best.card.id],
    headline: `Consider playing the ${cardName(best.card)}.`,
    explanation: [
      `This takes the count to ${best.count}${best.points ? ` and scores ${best.points} ${best.points === 1 ? "point" : "points"} (${best.items.map(itemLabel).join(", ").toLowerCase()})` : ", with no immediate points"}.`,
      best.count === 31
        ? "Thirty-one scores two and ends this sequence."
        : "The ranking favors immediate points, then compares possible one-card replies using only cards you can see. It does not predict your opponent’s actual hand.",
      "A tactical suggestion, not a complete search of the rest of the hand. You choose the play.",
    ],
    alternatives: options
      .slice(1, 3)
      .map((option) => ({
        cardIds: [option.card.id],
        label: cardName(option.card),
        points: option.points,
        metric: "immediate-points",
      })),
  };
}
