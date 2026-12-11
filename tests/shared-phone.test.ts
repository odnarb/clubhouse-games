import assert from "node:assert/strict";
import test from "node:test";
import { createGame, cardValueFits, scoreOf } from "../src/game/engine";
import { playSharedAction, sharedPhoneActor, readyForSharedDeal, type SharedPhoneState } from "../src/game/shared-phone";
import { reviewedShowSteps } from "../src/game/score-review";
import { validGame } from "../src/online/persistence";

test("two people can finish a saved one-phone game with automatic Go and a public show", () => {
  let game: SharedPhoneState = createGame({ target: 61, names: { you: "Riley", opp: "Jo" } });
  let reviews = 0;
  for (let i=0; i<1500 && !game.winner; i++) {
    const saved = JSON.parse(JSON.stringify(game));
    assert.ok(validGame(saved), "Every completed move is resumable at " + game.phase);
    const actor = sharedPhoneActor(saved);
    if (actor && saved.phase === "discard") {
      game = playSharedAction(saved, { type: "discard", player: actor, cardIds: saved.hands[actor].slice(0,2).map(c=>c.id) });
    } else if (actor && saved.phase === "pegging") {
      const card = saved.peg.remaining[actor].find(c=>cardValueFits(c,saved.peg.count));
      assert.ok(card);
      game = playSharedAction(saved,{ type: "play", player: actor, cardId: card.id });
    } else {
      assert.equal(saved.phase,"show");
      assert.equal(actor,null);
      assert.equal(saved.show?.index,2);
      assert.equal(reviewedShowSteps(saved).length,3, "Both hands and the crib are visible before either confirmation");
      const first = saved.hand % 2 ? "you" : "opp";
      const second = first === "you" ? "opp" : "you";
      const waiting = readyForSharedDeal(saved,first);
      assert.equal(waiting.hand,saved.hand);
      assert.equal(waiting.show?.readySeat,first);
      assert.equal(readyForSharedDeal(waiting,first),waiting);
      const resumed: SharedPhoneState = JSON.parse(JSON.stringify(waiting));
      assert.ok(validGame(resumed));
      assert.deepEqual(reviewedShowSteps(resumed),reviewedShowSteps(saved));
      assert.equal(readyForSharedDeal(resumed,first),resumed, "The first seat stays ready after a restart");
      game = readyForSharedDeal(resumed,second);
      assert.equal(game.hand,saved.hand+1);
      assert.equal(game.phase,"discard");
      assert.equal(game.show,null);
      assert.equal(readyForSharedDeal(game,second),game);
      reviews++;
    }
    assert.notEqual(game,saved);
  }
  assert.ok(game.winner);
  assert.ok(reviews > 0);
  assert.equal(scoreOf(game,game.winner),61);
});
