import { randomInt } from "node:crypto";
import { Router } from "express";
import { actPoker, advancePokerBot, advancePokerBots, newPokerGame, nextPokerHand, pokerView, standPokerHand, topUpPoker, POKER_BUY_IN, type PokerAction, type PokerGame, type PokerPlayer } from "../shared/poker";
import type { PokerRoomPlayer, PokerRoomView, PokerSpectator } from "../shared/poker-room";
import { ApiFailure, requestId, requireThat, text } from "./errors";
import { ClubAccess } from "./access";
import { hash } from "./ids";
import type { Reader, Store, Transaction } from "./store";

type RoomSpectator = PokerSpectator & { bankedStack?: number; seatIndex?: number };
type Room = Pick<PokerRoomView, "code" | "hostId" | "revision" | "players" | "status"> & {
  // Firestore disallows nested arrays; only the service reads this private rules state.
  hand: string | null;
  spectators?: RoomSpectator[];
  botDueAt?: number;
  lastCommandRevision?: number;
};
type Operation = "create" | "join" | "start" | "action" | "next" | "top-up" | "stand" | "sit" | "leave" | "close";
type Receipt = { signature: string; code: string };
type Input = Record<string, unknown>;
const rooms = "pokerRooms", memberships = "pokerSeats", receipts = "pokerRequests";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const botNames = ["June", "Miles", "Ruth", "Eli", "Tess", "Morgan", "Ellis", "Robin", "Frankie", "Taylor"];
const access = new ClubAccess(() => new Date().toISOString());
const done = () => ({ ok: true as const });

function roomCode(value: string) {
  const code = value.trim().toUpperCase();
  requireThat(code.length === 6 && [...code].every(char => alphabet.includes(char)), 400, "INVALID_CODE", "Enter the six-character table code.");
  return code;
}

async function unusedCode(tx: Transaction) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
    if (!await tx.get(rooms, code)) return code;
  }
  throw new ApiFailure(503, "NO_TABLE_CODE", "Please try creating the table again.");
}

function seated(room: Room, actor: string) {
  return room.players.some(player => !player.bot && player.id === actor);
}

function spectator(room: Room, actor: string) {
  return room.spectators?.find(person => person.id === actor);
}

function participant(room: Room, actor: string) {
  return seated(room, actor) || Boolean(spectator(room, actor));
}

function seatAvailable(room: Room) {
  const queued = room.spectators?.filter(person => person.seatRequested).length ?? 0;
  return room.players.filter(player => !player.bot).length + queued < 6;
}

function view(room: Room, actor: string): PokerRoomView {
  const watcher = spectator(room, actor);
  requireThat(room.status !== "closed" && (watcher || seated(room, actor)), 403, "NOT_AT_TABLE", "You are no longer at this table.");
  return {
    code: room.code, revision: room.revision, hostId: room.hostId, viewerId: actor,
    viewerRole: watcher ? "spectator" : "player",
    spectators: (room.spectators ?? []).map(({ id, name, seatRequested }) => ({ id, name, seatRequested })),
    canTakeSeat: Boolean(watcher && !watcher.seatRequested && seatAvailable(room)),
    status: room.status, players: room.players,
    game: room.status === "playing" && room.hand ? pokerView(JSON.parse(room.hand), watcher ? null : actor) : null,
  };
}

async function getRoom(reader: Reader, code: string) {
  const room = await reader.get<Room>(rooms, code);
  requireThat(room, 404, "TABLE_NOT_FOUND", "No poker table has that code.");
  return room;
}

async function current(reader: Reader, actor: string) {
  const link = await reader.get<{ code: string }>(memberships, actor);
  if (!link) return null;
  const room = await reader.get<Room>(rooms, link.code);
  return room && room.status !== "closed" && participant(room, actor) ? room : null;
}

async function playerFor(tx: Transaction, actor: string, name: unknown): Promise<PokerRoomPlayer> {
  const profile = await access.active(tx, actor);
  const label = profile.handleChosen ? profile.handle : text(name, "Player name", 1, 24);
  requireThat(!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(label), 400, "INVALID_NAME", "Enter a readable player name.");
  return { id: actor, name: label, bot: false };
}

function newBots(players: PokerRoomPlayer[], watchers: RoomSpectator[], count: unknown): PokerRoomPlayer[] {
  requireThat(typeof count === "number" && Number.isInteger(count) && count >= 0 && count <= 6 - players.length,
    400, "INVALID_BOTS", "Choose enough bots to fill at most six seats.");
  const taken = new Set([...players, ...watchers].map(person => person.name.toLowerCase()));
  const names = botNames.filter(name => !taken.has(name.toLowerCase())).slice(0, count);
  for (let n = 1; names.length < count; n++) {
    const label = "Dealer " + n;
    if (!taken.has(label.toLowerCase())) names.push(label);
  }
  return names.map(name => ({ id: "bot-" + name.toLowerCase().replace(" ", "-"), name, bot: true }));
}

function parseAction(value: unknown): PokerAction {
  requireThat(value && typeof value === "object" && "type" in value, 400, "INVALID_ACTION", "Choose a poker action.");
  const { type } = value;
  if (type === "fold" || type === "check" || type === "call") return { type };
  requireThat(type === "raise" && "to" in value && typeof value.to === "number" && Number.isSafeInteger(value.to) && value.to > 0,
    400, "INVALID_ACTION", "Enter a whole-chip raise amount.");
  return { type, to: value.to };
}

// With observers, let each bot action appear on the table before the next one.
// The persisted deadline serializes concurrent polls across server instances.
function saveHand(room: Room, game: PokerGame) {
  if (!room.spectators?.length) game = advancePokerBots(game);
  if (game.seats.some(seat => seat.bot && seat.id === game.actorId)) {
    room.botDueAt ??= Date.now() + 1250;
  } else {
    delete room.botDueAt;
  }
  room.hand = JSON.stringify(game);
}

async function readView(store: Store, actor: string, code?: string): Promise<PokerRoomView | null> {
  const lookup = (reader: Reader) => code ? getRoom(reader, code) : current(reader, actor);
  const room = await lookup(store);
  if (!room) return null;
  if (!room.botDueAt || room.botDueAt > Date.now() || !participant(room, actor)) return view(room, actor);
  return store.transact(async tx => {
    const latest = await lookup(tx);
    if (!latest) return null;
    if (latest.hand && latest.botDueAt && latest.botDueAt <= Date.now() && participant(latest, actor)) {
      delete latest.botDueAt;
      saveHand(latest, advancePokerBot(JSON.parse(latest.hand)));
      latest.revision++;
      tx.set(rooms, latest.code, latest);
    }
    return view(latest, actor);
  });
}

function dealNext(room: Room, game: PokerGame) {
  requireThat(game.street === "finished", 409, "HAND_IN_PROGRESS", "Finish this hand before dealing.");
  const watchers = room.spectators ?? [];
  const lineup: PokerPlayer[] = game.seats.map(({ id, name, bot, stack }, index) => {
    const owner = spectator(room, id);
    if (!owner) return { id, name, bot, stack };
    // Bank the final settlement once, including a spectator's winning all-in.
    owner.bankedStack = stack;
    if (owner.seatRequested) return { id, name, bot: false, stack: stack || POKER_BUY_IN };
    return { id: "house-" + index, name: "House " + (index + 1), bot: true, stack: POKER_BUY_IN };
  });
  const queued = watchers.filter(person => person.seatRequested && !lineup.some(seat => seat.id === person.id));
  const returningSeat = (p: RoomSpectator): PokerPlayer => ({ id: p.id, name: p.name, bot: false, stack: p.bankedStack || POKER_BUY_IN });
  // Reuse an available original place before assigning remaining requests.
  for (const person of queued) {
    if (person.seatIndex !== undefined && lineup[person.seatIndex]?.bot) lineup[person.seatIndex] = returningSeat(person);
  }
  for (const person of queued) {
    if (lineup.some(seat => seat.id === person.id)) continue;
    const vacated = lineup.findIndex(seat => seat.bot && !seat.id.startsWith("bot-"));
    if (vacated >= 0) lineup[vacated] = returningSeat(person);
    else if (lineup.length < 6) lineup.push(returningSeat(person));
    else {
      const bot = lineup.findIndex(seat => seat.bot);
      requireThat(bot >= 0, 409, "TABLE_FULL", "There is no open poker seat.");
      lineup[bot] = returningSeat(person);
    }
  }
  const next = nextPokerHand(game, lineup);
  room.players = next.seats.map(({ id, name, bot }) => ({ id, name, bot }));
  room.spectators = watchers.filter(person => !person.seatRequested);
  return next;
}

function stand(room: Room, actor: string) {
  const seatIndex = room.players.findIndex(seat => seat.id === actor && !seat.bot);
  requireThat(seatIndex >= 0, 409, "ALREADY_WATCHING", "You are already watching this table.");
  const player = room.players[seatIndex];
  (room.spectators ??= []).push({ id: actor, name: player.name, seatRequested: false, ...(room.hand ? { seatIndex } : {}) });
  if (room.status === "waiting") {
    room.players = room.players.filter(seat => seat.id !== actor);
  } else {
    player.bot = true;
    saveHand(room, standPokerHand(JSON.parse(room.hand!), actor));
  }
}

function sit(room: Room, actor: string) {
  const watcher = spectator(room, actor);
  requireThat(watcher && !watcher.seatRequested, 409, "ALREADY_SEATED", "You already have a seat or a place in the next hand.");
  requireThat(seatAvailable(room), 409, "TABLE_FULL", "There is no open poker seat.");
  if (room.status === "waiting") {
    room.players.push({ id: actor, name: watcher.name, bot: false });
    room.spectators = room.spectators!.filter(person => person.id !== actor);
  } else watcher.seatRequested = true;
}

function play(room: Room, actor: string, operation: Operation, input: Input) {
  if (operation === "start") {
    requireThat(room.hostId === actor, 403, "HOST_REQUIRED", "Only the host can start the table.");
    requireThat(room.status === "waiting", 409, "TABLE_IN_PROGRESS", "The table has already started.");
    const watchers = room.spectators ?? [];
    const bots = newBots(room.players, watchers, input.bots ?? 0);
    if (watchers.length) {
      requireThat(room.players.length + bots.length >= 2, 409, "WAITING_FOR_PLAYERS", "Choose at least two seats, including bots, to deal.");
    } else {
      requireThat(room.players.length >= 2, 409, "WAITING_FOR_PLAYERS", "Two people must join before dealing.");
    }
    room.players.push(...bots);
    saveHand(room, newPokerGame(room.players));
    room.status = "playing";
    return;
  }
  requireThat(room.status === "playing" && room.hand, 409, "TABLE_NOT_PLAYING", "The hand has not started.");
  let game = JSON.parse(room.hand) as PokerGame;
  if (operation === "next") requireThat(room.hostId === actor, 403, "HOST_REQUIRED", "The host deals the next hand.");
  else requireThat(seated(room, actor), 403, "SPECTATOR", "Take a seat to play.");
  const action = operation === "action" ? parseAction(input.action) : null;
  try {
    if (action) game = actPoker(game, actor, action);
    if (operation === "top-up") game = topUpPoker(game, actor);
    if (operation === "next") game = dealNext(room, game);
    saveHand(room, game);
  } catch (error) {
    throw new ApiFailure(409, "POKER_ACTION_UNAVAILABLE", error instanceof Error ? error.message : "That poker action is unavailable.");
  }
}

function endRoom(tx: Transaction, room: Room) {
  for (const player of room.players) if (!player.bot) tx.delete(memberships, player.id);
  for (const watcher of room.spectators ?? []) tx.delete(memberships, watcher.id);
  room.status = "closed";
  room.hand = null;
  delete room.botDueAt;
}

function leave(tx: Transaction, room: Room, actor: string) {
  tx.delete(memberships, actor);
  room.spectators = (room.spectators ?? []).filter(person => person.id !== actor);
  const remaining = [...room.players.filter(player => player.id !== actor && !player.bot), ...room.spectators];
  if (!remaining.length) {
    endRoom(tx, room);
    return;
  }
  if (room.hostId === actor) room.hostId = remaining[0].id;
  if (room.status === "waiting") {
    room.players = room.players.filter(player => player.id !== actor);
    return;
  }
  // An explicit departure hands the seat and its existing stake to a house bot.
  // Backgrounding the app or losing the connection never calls this path.
  const game = JSON.parse(room.hand!) as PokerGame;
  room.players = room.players.map(player => player.id === actor ? { ...player, bot: true } : player);
  game.seats = game.seats.map(player => player.id === actor ? { ...player, bot: true } : player);
  saveHand(room, game);
}

async function mutate(store: Store, actor: string, operation: Operation, code: string, input: Input) {
  const key = hash(actor + "\n" + requestId(input.requestId));
  // Fingerprint typed data, so equivalent JSON object key order or casing of the room code is immaterial.
  const action = operation === "action" ? parseAction(input.action) : null;
  const handCheck = operation === "next" && input.handNumber !== undefined ? [input.handNumber] : [];
  const signature = JSON.stringify([operation, code, input.revision ?? null, input.name ?? null, input.bots ?? null, action, ...handCheck]);
  return store.transact(async tx => {
    const receipt = await tx.get<Receipt>(receipts, key);
    if (receipt) {
      requireThat(receipt.signature === signature, 409, "REQUEST_REUSED", "Use a new request for this action.");
      if (operation === "leave" || operation === "close") return done();
      return view(await getRoom(tx, receipt.code), actor);
    }
    let room: Room;
    if (operation === "create" || operation === "join") {
      const existing = await current(tx, actor);
      if (existing) {
        requireThat(operation === "join" && existing.code === code, 409, "ALREADY_SEATED", "Resume or leave your current poker table first.");
        tx.set(receipts, key, { signature, code: existing.code });
        return view(existing, actor);
      }
      const player = await playerFor(tx, actor, input.name);
      if (operation === "create") {
        room = { code: await unusedCode(tx), revision: 0, status: "waiting", hostId: actor, players: [player], hand: null };
      } else {
        room = await getRoom(tx, code);
        requireThat(room.status === "waiting" && room.players.length < 6, 409, "TABLE_UNAVAILABLE", "This table has started, filled up or closed.");
        const participants = [...room.players, ...(room.spectators ?? [])];
        requireThat(!participants.some(person => person.name.toLowerCase() === player.name.toLowerCase()), 409, "NAME_TAKEN", "Choose a different name for this table.");
        const blocked = await Promise.all(participants.map(person => access.blocked(tx, actor, person.id)));
        requireThat(!blocked.some(Boolean),
          403, "TABLE_UNAVAILABLE", "This table is unavailable.");
        room.players.push(player);
      }
      tx.set(memberships, actor, { code: room.code, joinedRevision: room.revision + 1 });
    } else {
      room = await getRoom(tx, code);
      requireThat(participant(room, actor), 403, "NOT_AT_TABLE", "Join this poker table first.");
      requireThat(room.status !== "closed", 409, "TABLE_CLOSED", "This poker table has closed.");
      const revision = input.revision;
      requireThat(typeof revision === "number" && Number.isSafeInteger(revision) && revision > 0 && revision <= room.revision,
        409, "STALE_REVISION", "The table has changed. Refresh and try again.");
      // A watcher can reserve or leave during bot animations. A seated player can
      // stand while the same bots act, since neither their stack nor role changed.
      const clockOnly = revision >= (room.lastCommandRevision ?? room.revision) &&
        (operation === "stand" || (spectator(room, actor) && (operation === "sit" || operation === "leave")));
      let sameEnrollment = false;
      if (operation === "leave" && revision !== room.revision) {
        const link = await tx.get<{ code: string; joinedRevision?: number }>(memberships, actor);
        // Older seat links predate this field. Every join since this update writes
        // a new boundary, so a delayed leave cannot end a later enrollment.
        sameEnrollment = link?.code === room.code && revision >= (link.joinedRevision ?? 1);
      }
      let sameFinishedHand = false;
      if (handCheck.length && room.hand) {
        const game = JSON.parse(room.hand) as PokerGame;
        sameFinishedHand = game.handNumber === input.handNumber && game.street === "finished";
        requireThat(sameFinishedHand, 409, "STALE_REVISION", "The table has already moved to another hand.");
      }
      requireThat(revision === room.revision || clockOnly || sameEnrollment || sameFinishedHand,
        409, "STALE_REVISION", "The table has changed. Refresh and try again.");
      if (operation === "close") {
        requireThat(room.hostId === actor, 403, "HOST_REQUIRED", "Only the host can close the table.");
        endRoom(tx, room);
      } else if (operation === "leave") leave(tx, room, actor);
      else if (operation === "stand") stand(room, actor);
      else if (operation === "sit") sit(room, actor);
      else play(room, actor, operation, input);
    }
    room.revision++;
    room.lastCommandRevision = room.revision;
    tx.set(rooms, room.code, room);
    tx.set(receipts, key, { signature, code: room.code });
    return operation === "leave" || operation === "close" ? done() : view(room, actor);
  });
}

export function pokerRouter(store: Store): Router {
  const router = Router();
  router.get("/current", async (_req, res) => {
    const actor = res.locals.memberId as string;
    res.json({ room: await readView(store, actor) });
  });
  router.get("/rooms/:code", async (req, res) => {
    res.json(await readView(store, res.locals.memberId, roomCode(req.params.code)));
  });
  const operations: Operation[] = ["create", "join", "start", "action", "next", "top-up", "stand", "sit", "leave", "close"];
  for (const operation of operations) {
    const route = operation === "create" ? "/rooms" : `/rooms/:code/${operation}`;
    router.post(route, async (req, res) => {
      requireThat(req.body && typeof req.body === "object" && !Array.isArray(req.body), 400, "INVALID_INPUT", "A JSON object is required.");
      const code = operation === "create" ? "" : roomCode(String(req.params.code));
      res.json(await mutate(store, res.locals.memberId, operation, code, req.body));
    });
  }
  return router;
}
