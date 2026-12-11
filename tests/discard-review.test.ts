import assert from "node:assert/strict";
import test from "node:test";
import { nextAutoStep } from "../src/game/autoplay";
import { BOT_DIFFICULTIES } from "../src/game/bot-difficulty";
import { newDeck } from "../src/game/cards";
import { dailyDeal, reviewDiscard, validDiscard } from "../src/game/discard-review";
import { createGame, gameReducer } from "../src/game/engine";
import { scoreHand } from "../src/game/scoring";

test("all devices derive the same unique daily hand, with alternating crib ownership", () => {
  const start = Date.UTC(2026, 9, 1);
  const hands = new Set<string>();
  for (let i = 0; i < 90; i++) {
    const day = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    const deal = dailyDeal(day);
    assert.deepEqual(deal, dailyDeal(day));
    assert.equal(new Set(deal.cards.map((c) => c.id)).size, 6);
    assert.equal(deal.ownCrib, Math.floor((start + i * 86_400_000) / 86_400_000) % 2 === 0);
    hands.add(deal.cards.map((c) => c.id).join(","));
  }
  assert.equal(hands.size, 90);
});

test("discard comparison measures hand across the full unknown deck and signs the crib by dealer", () => {
  const { cards } = dailyDeal("2026-11-23");
  const choice = cards.slice(0, 2).map((c) => c.id);
  const keep = cards.slice(2);
  const unknown = newDeck().filter((c) => !cards.some((held) => held.id === c.id));
  const average =
    unknown.reduce((sum, cut) => sum + scoreHand(keep, cut).total, 0) / unknown.length;
  const mine = reviewDiscard(cards, choice, true);
  const theirs = reviewDiscard(cards, choice, false);
  assert.equal(mine.chosen.hand, average);
  assert.equal(mine.chosen.crib, theirs.chosen.crib);
  assert.equal(mine.chosen.net, average + mine.chosen.crib);
  assert.equal(theirs.chosen.net, average - mine.chosen.crib);
  assert.notDeepEqual(mine.alternative.cards, mine.chosen.cards);
  assert.deepEqual(reviewDiscard([...cards].reverse(), [...choice].reverse(), true), mine);
  assert.ok(!validDiscard(cards, [choice[0], choice[0]]));
  assert.throws(() => reviewDiscard(cards, ["missing", choice[1]], false));
});

test("bot difficulty works from an identical deal and cannot distinguish hidden opponent or deck permutations", (t) => {
  const originalDeck = newDeck();
  const base = gameReducer(createGame(), {
    type: "new-game",
    names: { you: "You", opp: "Bot" },
    target: 121,
    deck: originalDeck,
    cut: { you: originalDeck[2], opp: originalDeck[0] },
  });
  const seats = { you: "human", opp: "bot" } as const;
  let sample = 0;
  t.mock.method(Math, "random", () => {
    sample = (Math.imul(sample, 1664525) + 1013904223) >>> 0;
    return sample / 0x1_0000_0000;
  });
  for (const difficulty of BOT_DIFFICULTIES) {
    const permuted = structuredClone(base);
    [permuted.hands.you[0], permuted.deck[0]] = [permuted.deck[0], permuted.hands.you[0]];
    permuted.deck.reverse();
    sample = 42;
    const initialCards = JSON.stringify(base.hands);
    const original = nextAutoStep(base, seats, false, difficulty)!.action;
    assert.equal(JSON.stringify(base.hands), initialCards);
    sample = 42;
    assert.deepEqual(nextAutoStep(permuted, seats, false, difficulty)!.action, original);
    let pegging = gameReducer(base, original);
    pegging = gameReducer(pegging, {
      type: "discard",
      player: "you",
      cardIds: pegging.hands.you.slice(0, 2).map((c) => c.id),
    });
    pegging = gameReducer(pegging, { type: "cut", index: 1 });
    if (pegging.peg.turn === "you")
      pegging = gameReducer(pegging, {
        type: "play",
        player: "you",
        cardId: pegging.peg.remaining.you[0].id,
      });
    assert.equal(pegging.peg.turn, "opp");
    const hidden = structuredClone(pegging);
    const privateCard = hidden.peg.remaining.you[0],
      replacement = hidden.deck[0];
    hidden.hands.you = hidden.hands.you.map((c) => (c.id === privateCard.id ? replacement : c));
    hidden.peg.remaining.you[0] = replacement;
    hidden.deck[0] = privateCard;
    sample = 77;
    const play = nextAutoStep(pegging, seats, false, difficulty)!.action;
    sample = 77;
    assert.deepEqual(nextAutoStep(hidden, seats, false, difficulty)!.action, play);
  }
});
