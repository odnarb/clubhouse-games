import { MemoryStore } from "../../server/store";
import assert from "node:assert/strict";
import test from "node:test";
import { GameService } from "../../server/service";
import { createTableDeck } from "../../server/table-setup";
import { createGameDeck } from "../../src/game/deck-shuffle";
import { collectDeck, createGame } from "../../src/game/engine";
import type { MessageDoc, TableDoc } from "../../server/model";
import { registerConformance } from "./conformance";
registerConformance("memory", async () => new MemoryStore());

test("live shuffle gathers casual hands and starts competitive hands from an independent pack", () => {
  const previous = createGame();
  const draw = (limit: number) => Math.floor(limit / 3);
  const casual = { tournamentId: null };
  assert.deepEqual(createTableDeck(casual, undefined, draw), createGameDeck({ randomInt: draw }));
  assert.deepEqual(
    createTableDeck(casual, previous, draw),
    createGameDeck({ previous: collectDeck(previous), randomInt: draw }),
  );
  const freshCompetitive = createGameDeck({ competitive: true, randomInt: draw });
  for (const table of [
    { tournamentId: "bracket" },
    { tournamentId: null, rules: { muggins: false, manualPegging: false } },
    { tournamentId: null, matchType: "rated" as const },
  ]) {
    assert.deepEqual(createTableDeck(table, undefined, draw), freshCompetitive);
    assert.deepEqual(createTableDeck(table, previous, draw), freshCompetitive);
  }
});

test("lobby and chat read each member once per request and observe subsequent privacy changes", async () => {
  class CountingStore extends MemoryStore {
    memberReads = 0;
    override get<T>(collection: string, id: string) {
      if (collection === "members") this.memberReads++;
      return super.get<T>(collection, id);
    }
  }
  const store = new CountingStore();
  const game = new GameService(store);
  const [host, guest, viewer] = await Promise.all(
    ["host", "guest", "viewer"].map((subject) => game.provision({ subject })),
  );
  const table = await game.createTable(host, {
    name: "Lobby",
    target: 61,
    spectators: true,
    visibility: "public",
  });
  await game.join(guest, table.id, { requestId: "join-lobby-game" });
  const doc = (await store.get<TableDoc>("tables", table.id))!;
  await store.transact(async (tx) => {
    for (let i = 1; i < 100; i++) {
      const id = `table-${i}`;
      tx.set("tables", id, { ...doc, id });
    }
    for (let i = 0; i < 100; i++) {
      const id = `message-${i}`;
      tx.set<MessageDoc>("messages", id, {
        id,
        tableId: table.id,
        fromId: i % 2 ? host : guest,
        text: `Message ${i}`,
        createdAt: doc.updatedAt,
      });
    }
  });
  store.memberReads = 0;
  assert.equal((await game.tables(viewer, "public")).length, 100);
  assert.equal(store.memberReads, 3);
  store.memberReads = 0;
  assert.equal((await game.messages(host, table.id)).length, 100);
  assert.equal(store.memberReads, 2);
  await game.block(guest, viewer, true);
  assert.equal((await game.tables(viewer, "public")).length, 0);
  await game.block(host, guest, true);
  assert.equal((await game.messages(host, table.id)).length, 50);
});
