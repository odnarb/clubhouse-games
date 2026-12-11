import assert from "node:assert/strict";
import test from "node:test";
import type { ActionRequest, TableAction, TableSnapshot } from "../shared/protocol";
import { ApiFailure, type RequestOptions } from "../src/mvp/api";
import { sendTableAction } from "../src/mvp/table-action";

const discard: TableAction = { type: "discard", cardIds: ["1H", "5S"] };
function snapshot(show = false): TableSnapshot {
  return {
    id: "table-one", gameNo: 1, revision: 11, status: "playing", seat: "you",
    game: { hand: 2, phase: show ? "show" : "discard", discarded: { you: false, opp: false }, show: show ? { index: 1 } : null },
    availableActions: [show ? "continue" : "discard"], legalCardIds: ["1H", "5S", "7D"], acknowledged: [],
  } as TableSnapshot;
}
function conflictThen(latest: TableSnapshot) {
  const requests: RequestOptions[] = [];
  const api = { async request<T>(_path: string, options: RequestOptions = {}) {
    requests.push(options);
    if (requests.length === 1) throw new ApiFailure(409, "REVISION_CONFLICT", "The table changed.");
    return latest as T;
  }};
  return { api, requests };
}

test("simultaneous discards and show acknowledgements keep the player's exact choice and request ID", async () => {
  for (const action of [discard, { type: "continue" }] as const) {
    const showing = action.type === "continue";
    const before = snapshot(showing), latest = snapshot(showing);
    latest.revision++;
    if (showing) latest.acknowledged = ["opp"];
    else latest.game!.discarded.opp = true;
    const { api, requests } = conflictThen(latest);
    const input: ActionRequest = { revision: before.revision, requestId: "original-key", action };
    assert.equal(await sendTableAction(api, before, input), latest);
    assert.deepEqual(requests, [
      { method: "POST", body: input }, {}, { method: "POST", body: { ...input, revision: latest.revision } },
    ]);
  }
});

test("a stale discard cannot cross a hand, seat, rematch, invalid card, or unrelated revision", async () => {
  for (const change of [
    (s: TableSnapshot) => { s.game!.hand++; },
    (s: TableSnapshot) => { s.seat = "opp"; },
    (s: TableSnapshot) => { s.gameNo++; },
    (s: TableSnapshot) => { s.legalCardIds = ["1H"]; },
    (s: TableSnapshot) => { s.game!.discarded.opp = false; },
  ]) {
    const latest = snapshot();
    latest.revision++;
    latest.game!.discarded.opp = true;
    change(latest);
    const { api, requests } = conflictThen(latest);
    await assert.rejects(sendTableAction(api, snapshot(), { action: discard, requestId: "same-hand", revision: 11 }), ApiFailure);
    assert.equal(requests.length, 2, "only the original move and a fresh snapshot");
  }
});

test("acknowledging an old show step cannot advance the new one; other stale moves stay rejected", async () => {
  const latest = snapshot(true);
  latest.acknowledged = ["opp"];
  latest.game!.show!.index++;
  for (const action of [{ type: "continue" }, { type: "play", cardId: "1H" }, { type: "claim-muggins", points: 2 }] as const) {
    const { api, requests } = conflictThen(latest);
    await assert.rejects(sendTableAction(api, snapshot(true), { action, requestId: "stale-turn", revision: 11 }), ApiFailure);
    assert.equal(requests.length, action.type === "continue" ? 2 : 1);
  }
});
