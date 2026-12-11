import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";
import { Firestore } from "@google-cloud/firestore";
import { createApp } from "../../server/app";
import { readConfig } from "../../server/config";
import { FirestoreStore, MemoryStore, type Store } from "../../server/store";
import type { PokerRoomView } from "../../shared/poker-room";

async function openApi(t: TestContext, store: Store) {
  const config = readConfig({ DEV_AUTH_ENABLED: "true", STORAGE_DRIVER: "memory" });
  const app = createApp(config, store).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => app.on("listening", resolve));
  t.after(() => new Promise<void>(resolve => app.close(() => resolve())));
  const address = app.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/poker`;
  const request = async (key: string, path: string, body?: Record<string, unknown>) => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (key) headers.Authorization = "Bearer dev:" + key;
    return fetch(base + path, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined });
  };
  async function snapshot(key: string, path: string, body?: Record<string, unknown>): Promise<PokerRoomView> {
    const response = await request(key, path, body);
    const result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result));
    return result;
  }
  return { request, snapshot };
}

const change = (revision: number, rest: Record<string, unknown> = {}) => ({ requestId: randomUUID(), revision, ...rest });

// Advance the server-owned clock in an isolated test room without sleeping.
async function expireBot(store: Store, code: string) {
  await store.transact(async tx => {
    const room = (await tx.get<{ botDueAt: number }>("pokerRooms", code))!;
    assert.ok(room.botDueAt);
    tx.set("pokerRooms", code, { ...room, botDueAt: 1 });
  });
}

async function verifyRoom(t: TestContext, store: Store) {
  const { request, snapshot } = await openApi(t, store);
  const host = randomUUID(), guest = randomUUID(), outside = randomUUID();
  const input = { requestId: randomUUID(), name: "Host" };
  assert.equal((await request("", "/rooms", input)).status, 401);
  const room = await snapshot(host, "/rooms", input);
  assert.match(room.code, /^[A-Z2-9]{6}$/);
  assert.equal(room.hostId, room.viewerId);
  assert.equal(room.players[0].id.includes(host), false);
  const path = "/rooms/" + room.code;
  assert.deepEqual(await snapshot(host, "/rooms", input), room);
  assert.equal((await request(host, path + "/start", { requestId: randomUUID(), revision: room.revision })).status, 409);
  assert.equal((await request(outside, path)).status, 403);
  const joined = await snapshot(guest, path.toLowerCase() + "/join", { name: "Guest", requestId: randomUUID() });
  assert.notEqual(joined.viewerId, room.hostId);
  assert.equal(joined.players.length, 2);
  assert.equal((await request(guest, path + "/start", change(joined.revision))).status, 403);
  const started = await snapshot(host, path + "/start", change(joined.revision, { bots: 0 }));
  const otherView = await snapshot(guest, path);
  for (const state of [started, otherView]) {
    assert.ok(state.game);
    assert.ok(!("deck" in state.game) && !("hand" in state));
    assert.equal(state.game.seats.find(s => s.id === state.viewerId)!.hole.length, 2);
    assert.equal(state.game.seats.find(s => s.id !== state.viewerId)!.hole.length, 0);
  }
  assert.equal((await request(outside, path + "/join", { name: "Third", requestId: randomUUID() })).status, 409);
  const current = await (await request(guest, "/current")).json();
  assert.deepEqual(current.room, otherView);
  assert.equal((await request(host, path + "/top-up", change(started.revision))).status, 409);
  const hostActs = started.game!.actorId === started.viewerId;
  const first = hostActs ? host : guest, second = hostActs ? guest : host;
  const fold = change(started.revision, { action: { type: "fold" } });
  assert.equal((await request(second, path + "/action", { ...fold, actorId: started.game!.actorId })).status, 409);
  const [end, replay] = await Promise.all([snapshot(first, path + "/action", fold), snapshot(first, path + "/action", fold)]);
  assert.deepEqual(end, replay);
  assert.equal(end.revision, started.revision + 1);
  assert.equal(end.game!.street, "finished");
  assert.equal(end.game!.seats.find(s => s.id !== end.viewerId)!.hole.length, 0);
  assert.equal((await request(first, path + "/next", fold)).status, 409);
  const topup = change(end.revision);
  const funded = await snapshot(first, path + "/top-up", topup);
  assert.equal(funded.game!.seats.find(s => s.id === funded.viewerId)!.stack, 1000);
  assert.deepEqual(await snapshot(first, path + "/top-up", topup), funded);
  assert.equal((await request(host, path + "/next", change(end.revision))).status, 409);
  const next = await snapshot(host, path + "/next", change(funded.revision));
  assert.equal(next.game!.handNumber, 2);
  const depart = change(next.revision);
  assert.deepEqual(await (await request(host, path + "/leave", depart)).json(), { ok: true });
  assert.deepEqual(await (await request(host, path + "/leave", depart)).json(), { ok: true });
  assert.equal((await request(host, path)).status, 403);
  assert.deepEqual(await (await request(host, "/current")).json(), { room: null });
  const handed = await snapshot(guest, path);
  assert.equal(handed.hostId, handed.viewerId);
  assert.equal(handed.players.find(s => s.id === room.hostId)!.bot, true);
  assert.notEqual(handed.game!.actorId, room.hostId);
  assert.equal((await request(guest, path + "/close", change(handed.revision))).status, 200);
  assert.deepEqual(await (await request(guest, "/current")).json(), { room: null });
  const newRoom = await snapshot(guest, "/rooms", { name: "Guest", requestId: randomUUID() });
  assert.notEqual(newRoom.code, room.code);
  const newPath = "/rooms/" + newRoom.code;
  const twoPeople = await snapshot(host, newPath + "/join", { name: "June", requestId: randomUUID() });
  let full = await snapshot(guest, newPath + "/start", change(twoPeople.revision, { bots: 4 }));
  assert.equal(full.players.length, 6);
  assert.equal(full.players.filter(player => player.bot).length, 4);
  assert.equal(new Set(full.players.map(player => player.name)).size, 6);
  // Both clients check or call until the river; the server seats and drives all four bots.
  for (let i = 0; full.game!.street !== "finished"; i++) {
    assert.ok(i < 80, "A two-person game with bots must make progress.");
    const active = full.game!.actorId === room.hostId ? host : guest;
    const own = await snapshot(active, newPath);
    assert.equal(own.game!.actorId, own.viewerId);
    assert.ok(own.game!.legal);
    assert.equal(own.game!.seats.filter(seat => seat.id !== own.viewerId).some(seat => seat.hole.length), false);
    full = await snapshot(active, newPath + "/action", change(own.revision, { action: { type: own.game!.legal.toCall ? "call" : "check" } }));
  }
  assert.equal(full.game!.board.length, 5);
  assert.equal(full.game!.seats.reduce((total, seat) => total + seat.stack, 0), 6000);
  assert.equal((await request(guest, newPath + "/close", change(full.revision))).status, 200);
}

async function verifySpectators(t: TestContext, store: Store) {
  const { request, snapshot } = await openApi(t, store);
  const host = randomUUID(), guest = randomUUID(), third = randomUUID();
  const h = await snapshot(host, "/rooms", { requestId: randomUUID(), name: "Host" });
  const path = "/rooms/" + h.code;
  const g = await snapshot(guest, path + "/join", { requestId: randomUUID(), name: "Guest" });
  const waiting = await snapshot(host, path + "/stand", change(g.revision));
  assert.equal(waiting.viewerRole, "spectator");
  assert.equal(waiting.canTakeSeat, true);
  assert.deepEqual(waiting.players.map(s => s.id), [g.viewerId]);
  const back = await snapshot(host, path + "/sit", change(waiting.revision));
  assert.equal(back.viewerRole, "player");
  const t3 = await snapshot(third, path + "/join", { requestId: randomUUID(), name: "Third" });
  const game = await snapshot(host, path + "/start", change(t3.revision));
  assert.equal(game.game!.actorId, g.viewerId);
  const standing = change(game.revision);
  const watching = await snapshot(host, path + "/stand", standing);
  assert.deepEqual(await snapshot(host, path + "/stand", standing), watching);
  assert.equal(watching.hostId, h.viewerId);
  assert.equal(watching.game!.actorId, g.viewerId, "Off-turn departure preserves the decision facing Guest.");
  assert.equal(watching.game!.seats.find(s => s.id === h.viewerId)!.folded, true);
  assert.equal(watching.game!.seats.some(s => s.hole.length), false);
  assert.equal(watching.game!.legal, null);
  assert.deepEqual((await (await request(host, "/current")).json()).room, watching);
  assert.equal((await request(host, path + "/action", change(watching.revision, { action: { type: "fold" } }))).status, 403);
  assert.equal((await request(host, path + "/top-up", change(watching.revision))).status, 403);
  const settled = await snapshot(guest, path + "/action", change(watching.revision, { action: { type: "fold" } }));
  const saved = settled.game!.seats.find(s => s.id === h.viewerId)!.stack;
  assert.equal(saved, 995);
  const fresh = await snapshot(host, path + "/next", change(settled.revision));
  assert.ok(!fresh.game!.seats.some(s => s.id === h.viewerId));
  assert.ok(!fresh.game!.seats.some(s => s.hole.length));
  const less = await snapshot(guest, path + "/stand", change(fresh.revision));
  const all = await snapshot(third, path + "/stand", change(less.revision));
  assert.equal(all.spectators.length, 3);
  assert.equal(all.game!.street, "finished");
  const firstFrame = await snapshot(host, path + "/next", change(all.revision));
  assert.equal(firstFrame.game!.street, "preflop");
  assert.equal(firstFrame.game!.log.length, 2, "Spectators see blinds before any bot action.");
  assert.ok(firstFrame.game!.seats.every(s => s.bot && !s.hole.length));
  const reserve = change(firstFrame.revision);
  await expireBot(store, h.code);
  assert.equal((await snapshot(guest, path)).revision, firstFrame.revision + 1);
  let bots = await snapshot(host, path + "/sit", reserve);
  assert.deepEqual(bots, await snapshot(host, path + "/sit", reserve));
  assert.equal(bots.viewerRole, "spectator");
  assert.equal(bots.canTakeSeat, false);
  assert.equal(bots.spectators.find(s => s.id === h.viewerId)?.seatRequested, true);
  for (let count = 0; bots.game!.street !== "finished"; count++) {
    assert.ok(count < 100, "Bot-only hands finish with spectators watching.");
    await expireBot(store, h.code);
    const updated = await snapshot(host, path);
    assert.equal(updated.revision, bots.revision + 1);
    assert.equal(updated.game!.legal, null);
    if (updated.game!.street !== "finished") assert.ok(updated.game!.seats.every(s => s.hole.length === 0));
    bots = updated;
  }
  const rejoined = await snapshot(host, path + "/next", change(bots.revision));
  const seat = rejoined.game!.seats.find(s => s.id === h.viewerId)!;
  assert.equal(rejoined.viewerRole, "player");
  assert.equal(rejoined.players.length, 3, "Returning to an open original seat does not grow the table.");
  assert.equal(seat.bot, false);
  assert.equal(seat.hole.length, 2);
  assert.equal(seat.stack + seat.contributed, saved);
  assert.equal((await request(host, path + "/leave", change(rejoined.revision))).status, 200);
  assert.deepEqual(await (await request(host, "/current")).json(), { room: null });
  const newHost = await snapshot(guest, path);
  assert.equal(newHost.viewerRole, "spectator");
  assert.equal(newHost.hostId, g.viewerId);
  assert.equal((await request(guest, path + "/close", change(newHost.revision))).status, 200);
  assert.deepEqual(await (await request(third, "/current")).json(), { room: null });
}

test("A host can stand before the first deal and watch two bots play", async t => {
  const { request, snapshot } = await openApi(t, new MemoryStore());
  const host = randomUUID();
  const room = await snapshot(host, "/rooms", { name: "June", requestId: randomUUID() });
  const path = "/rooms/" + room.code;
  assert.equal((await request(host, path + "/start", change(room.revision, { bots: 1 }))).status, 409);
  const waiting = await snapshot(host, path + "/stand", change(room.revision));
  assert.equal((await request(host, path + "/start", change(waiting.revision, { bots: 1 }))).status, 409);
  const table = await snapshot(host, path + "/start", change(waiting.revision, { bots: 2 }));
  assert.equal(table.viewerRole, "spectator");
  assert.equal(table.players.length, 2);
  assert.ok(table.players.every(p => p.bot && p.name !== "June"));
  assert.equal(table.game!.street, "preflop");
  assert.ok(table.game!.seats.every(s => !s.hole.length));
});

test("Leaving tolerates other members' changes and never removes a rejoined seat", async t => {
  const { request, snapshot } = await openApi(t, new MemoryStore());
  const host = randomUUID(), guest = randomUUID();
  const room = await snapshot(host, "/rooms", { name: "Host", requestId: randomUUID() });
  const path = "/rooms/" + room.code;
  const joined = await snapshot(guest, path + "/join", { name: "Guest", requestId: randomUUID() });
  const oldLeave = change(joined.revision);
  assert.equal((await request(guest, path + "/leave", oldLeave)).status, 200);
  const rejoined = await snapshot(guest, path + "/join", { name: "Guest", requestId: randomUUID() });
  assert.equal((await request(guest, path + "/leave", oldLeave)).status, 200);
  assert.equal((await request(guest, path + "/leave", change(joined.revision))).status, 409);
  assert.equal((await snapshot(guest, path)).revision, rejoined.revision);
  assert.equal((await request(host, path + "/leave", change(room.revision))).status, 200);
  assert.equal((await request(guest, path + "/leave", change(rejoined.revision))).status, 200);
  assert.deepEqual(await (await request(guest, "/current")).json(), { room: null });
});

test("After watching a heads-up hand the original seat, position and stack are restored", async t => {
  const { snapshot } = await openApi(t, new MemoryStore());
  const host = randomUUID(), guest = randomUUID();
  const created = await snapshot(host, "/rooms", { name: "Host", requestId: randomUUID() });
  const path = "/rooms/" + created.code;
  const two = await snapshot(guest, path + "/join", { name: "Guest", requestId: randomUUID() });
  const start = await snapshot(host, path + "/start", change(two.revision));
  const stood = await snapshot(host, path + "/stand", change(start.revision));
  const saved = stood.game!.seats[0].stack;
  const next = await snapshot(host, path + "/next", change(stood.revision));
  assert.ok(next.game!.seats[0].bot);
  const queued = await snapshot(host, path + "/sit", change(next.revision));
  const end = await snapshot(guest, path + "/action", change(queued.revision, { action: { type: "fold" } }));
  const returned = await snapshot(host, path + "/next", change(end.revision));
  assert.equal(returned.players.length, 2);
  assert.equal(returned.players[0].id, created.viewerId);
  assert.equal(returned.game!.seats[0].stack + returned.game!.seats[0].contributed, saved);
});

test("An all-in spectator receives the showdown settlement and the last spectator can leave", async t => {
  const { request, snapshot } = await openApi(t, new MemoryStore());
  const host = randomUUID(), guest = randomUUID();
  const h = await snapshot(host, "/rooms", { name: "Host", requestId: randomUUID() });
  const path = "/rooms/" + h.code;
  const joined = await snapshot(guest, path + "/join", { name: "Guest", requestId: randomUUID() });
  const started = await snapshot(host, path + "/start", change(joined.revision));
  const allIn = await snapshot(host, path + "/action", change(started.revision, { action: { type: "raise", to: 1000 } }));
  const watcher = await snapshot(host, path + "/stand", change(allIn.revision));
  assert.equal(watcher.game!.seats.find(s => s.id === h.viewerId)!.folded, false);
  assert.ok(watcher.game!.seats.every(s => !s.hole.length));
  const showdown = await snapshot(guest, path + "/action", change(watcher.revision, { action: { type: "call" } }));
  assert.equal(showdown.game!.board.length, 5);
  const exposed = await snapshot(host, path);
  assert.ok(exposed.game!.seats.every(s => s.hole.length === 2), "Contesting cards become public at showdown.");
  const settlement = exposed.game!.seats.find(s => s.id === h.viewerId)!.stack;
  const refilled = showdown.game!.seats.find(s => s.id === joined.viewerId)!.stack === 0
    ? await snapshot(guest, path + "/top-up", change(showdown.revision)) : showdown;
  await snapshot(host, path + "/sit", change(refilled.revision));
  const deal = change(refilled.revision, { handNumber: refilled.game!.handNumber });
  assert.equal((await request(guest, path + "/next", deal)).status, 403);
  const next = await snapshot(host, path + "/next", deal);
  assert.deepEqual(next, await snapshot(host, path + "/next", deal));
  assert.equal((await request(host, path + "/next", change(next.revision, { handNumber: refilled.game!.handNumber }))).status, 409);
  const player = next.game!.seats.find(s => s.id === h.viewerId)!;
  assert.equal(player.stack + player.contributed, settlement || 1000);
  const stood = await snapshot(host, path + "/stand", change(next.revision));
  assert.equal((await request(guest, path + "/leave", change(stood.revision))).status, 200);
  const alone = await snapshot(host, path);
  assert.equal(alone.viewerRole, "spectator");
  assert.equal((await request(host, path + "/leave", change(alone.revision))).status, 200);
  assert.deepEqual(await (await request(host, "/current")).json(), { room: null });
  assert.equal((await request(guest, path)).status, 403);
});

test("Wi-Fi poker preserves seats and private cards, serializes actions, grants free refills and transfers hosts", t => verifyRoom(t, new MemoryStore()));
test("Spectators watch real hands, preserve their stack, resume their role, reclaim a seat and leave", t => verifySpectators(t, new MemoryStore()));

test("Wi-Fi poker persists rooms and requests in the local Firestore emulator", {
  skip: !process.env.FIRESTORE_EMULATOR_HOST,
}, async t => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST!, /^(localhost|127\.0\.0\.1):\d+$/);
  const db = new Firestore({ projectId: "demo-poker-" + randomUUID().slice(0, 12) });
  t.after(() => db.terminate());
  await verifyRoom(t, new FirestoreStore(db));
  await verifySpectators(t, new FirestoreStore(db));
});
