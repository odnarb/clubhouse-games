import assert from "node:assert/strict";
import test from "node:test";
import { advisePosition, type CoachPosition } from "../src/game/coach";
import { newDeck } from "../src/game/cards";

const card = (id: string) => newDeck().find((value) => value.id === id)!;
const position = (override: Partial<CoachPosition> = {}): CoachPosition => ({
  phase: "pegging",
  ownHand: [card("5S"), card("8H"), card("1D")],
  ownCrib: false,
  count: 10,
  sequence: [card("10C")],
  previous: [],
  starter: card("3S"),
  ...override,
});

test("coach recommends legal scoring plays, explains immediate points and is deterministic", () => {
  const input = position();
  const advice = advisePosition(input);
  assert.equal(advice.action, "play");
  assert.deepEqual(advice.cardIds, ["5S"]);
  assert(advice.explanation[0].includes("scores 2 points"));
  assert.deepEqual(advisePosition(input), advice);
  assert.deepEqual(
    input.ownHand.map((value) => value.id),
    ["5S", "8H", "1D"],
  );
  const go = advisePosition(position({ count: 30, ownHand: [card("2S"), card("5H")] }));
  assert.equal(go.action, "go");
  assert.deepEqual(go.cardIds, []);
});

test("coach compares all discard options without receiving any hidden cards", () => {
  const input = position({
    phase: "discard",
    ownHand: ["5S", "5H", "6D", "7C", "10S", "13H"].map(card),
    count: 0,
    sequence: [],
    starter: null,
  });
  const advice = advisePosition(input);
  assert.equal(advice.action, "discard");
  assert.equal(new Set(advice.cardIds).size, 2);
  assert(advice.cardIds.every((id) => input.ownHand.some((value) => value.id === id)));
  assert.equal(advice.alternatives.length, 2);
  assert(advice.explanation[0].includes("46 possible starters"));
  assert(advice.explanation[1].includes("opponent’s crib"));
  assert(advisePosition({ ...input, ownCrib: true }).explanation[1].includes("your crib"));
  assert.throws(() => advisePosition({ ...input, ownHand: input.ownHand.slice(0, 4) }));
});
