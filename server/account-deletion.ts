import { randomUUID } from "node:crypto";
import type { LocalDeletionRequest } from "../shared/account-deletion";
import { defaultSettings } from "./access";
import { notFound, requireThat } from "./errors";
import type { MemberDoc, TableDoc, TournamentDoc } from "./model";
import type { Filter, Store, Transaction } from "./store";

const collection = "accountDeletions";
const formerPlayer = "Former player";
const equal = (field: string, value: string): Filter => ({ field, value, op: "==" });
const contains = (field: string, value: string): Filter => ({ field, value, op: "array-contains" });

export async function requestLocalDeletion(store: Store, actor: string, confirmHandle: unknown) {
  return store.transact(async (tx) => {
    const member = await tx.get<MemberDoc>("members", actor);
    if (!member || !member.authSubject.startsWith("dev:")) throw notFound();
    requireThat(
      Boolean(member.handle) && confirmHandle === member.handle,
      400,
      "CONFIRM_HANDLE",
      "Type your current handle to confirm.",
    );
    const existing = await tx.get<LocalDeletionRequest>(collection, actor);
    if (existing) return existing;
    const request: LocalDeletionRequest = {
      id: actor,
      requestId: randomUUID(),
      status: "pending",
      requestedAt: new Date().toISOString(),
    };
    tx.set(collection, actor, request);
    return request;
  });
}

export const localDeletionStatus = (store: Store, actor: string) =>
  store.get<LocalDeletionRequest>(collection, actor);

export async function withdrawLocalDeletion(store: Store, actor: string, requestId: unknown) {
  await store.transact(async (tx) => {
    const request = await tx.get<LocalDeletionRequest>(collection, actor);
    if (!request) return;
    requireThat(
      request.requestId === requestId && request.status === "pending",
      409,
      "DELETION_CHANGED",
      "This request has changed. Refresh its status.",
    );
    tx.delete(collection, actor);
  });
}

async function checkUnfinishedGames(tx: Transaction, actor: string) {
  const open = (value: string[]): Filter => ({ field: "status", op: "in", value });
  const [tables, entries, hosted] = await Promise.all([
    tx.list("tables", {
      filters: [contains("memberIds", actor), open(["waiting", "playing"])],
      limit: 1,
    }),
    tx.list("tournaments", {
      filters: [contains("entrantIds", actor), open(["registering", "running"])],
      limit: 1,
    }),
    tx.list("tournaments", {
      filters: [equal("hostId", actor), open(["registering", "running"])],
      limit: 1,
    }),
  ]);
  requireThat(
    !tables.length && !entries.length && !hosted.length,
    409,
    "GAMES_UNFINISHED",
    "Finish or leave open tables and events first. Cancel registration for events you host.",
  );
}

/** The operator's first transaction retires the identity before any background cleanup. */
async function beginErasure(store: Store, actor: string, requestId: string, operatorLabel: string) {
  return store.transact(async (tx) => {
    const request = await tx.get<LocalDeletionRequest>(collection, actor);
    requireThat(
      request && request.requestId === requestId,
      409,
      "DELETION_CHANGED",
      "The confirmed request is no longer current.",
    );
    if (request.status !== "pending") return request;
    const member = await tx.get<MemberDoc>("members", actor);
    requireThat(
      member && member.authSubject.startsWith("dev:"),
      403,
      "LOCAL_ONLY",
      "This operation requires a local test account.",
    );
    await checkUnfinishedGames(tx, actor);
    const handle = member.handle ? await tx.get<{ memberId: string }>("handles", member.handle) : null;
    if (handle?.memberId === actor) tx.delete("handles", member.handle);
    const at = new Date().toISOString();
    const placeholder: MemberDoc = {
      id: actor,
      erasedAt: at,
      authSubject: "",
      displayName: formerPlayer,
      handle: "",
      bio: "",
      joinedAt: "",
      lastSeenAt: "",
      blockedMemberIds: [],
      stats: { played: 0, won: 0, lost: 0, skunks: 0 },
      membership: { tier: "free", role: "member", status: "suspended", joinedAt: "" },
      settings: { ...defaultSettings, showOnline: false },
    };
    tx.set("members", actor, placeholder);
    const processing: LocalDeletionRequest = { ...request, status: "processing" };
    tx.set(collection, actor, processing);
    tx.set("operatorAudit", requestId, {
      action: "erase-local-account",
      targetId: actor,
      operatorLabel,
      createdAt: at,
    });
    return processing;
  });
}

/** Each page commits independently. Re-running against an already scrubbed page is harmless. */
async function cleanRows<T extends { id: string }>(
  store: Store,
  name: string,
  filters: Filter[],
  clean: (tx: Transaction, row: T) => void,
) {
  let afterId: string | undefined;
  for (;;) {
    const last: string | undefined = await store.transact(async (tx) => {
      const rows = await tx.list<T>(name, { filters, afterId, limit: 20 });
      for (const row of rows) clean(tx, row);
      return rows.length === 20 ? rows.at(-1)!.id : undefined;
    });
    if (!last) return;
    afterId = last;
  }
}

/** Invoked only by the guarded local operator CLI; never exposed as an HTTP mutation. */
export async function eraseRequestedLocalAccount(
  store: Store,
  actor: string,
  requestId: string,
  operatorLabel: string,
) {
  const request = await beginErasure(store, actor, requestId, operatorLabel);
  if (request.status === "completed") return request;
  for (const [name, filter] of [
    ["coachAnalyses", equal("actorId", actor)],
    ["coachDecisions", equal("actorId", actor)],
    ["quickMatchRequests", equal("actorId", actor)],
    ["coachUsage", equal("memberId", actor)],
    ["matchRecords", equal("memberId", actor)],
    ["messages", equal("fromId", actor)],
    ["friendships", contains("memberIds", actor)],
    ["invites", equal("fromId", actor)],
    ["invites", equal("toId", actor)],
    ["currentTableInvites", equal("fromId", actor)],
    ["currentTableInvites", equal("toId", actor)],
  ] as const) {
    await cleanRows(store, name, [filter], (tx, row) => tx.delete(name, row.id));
  }
  for (const name of ["tables", "tournaments"]) {
    await cleanRows<TableDoc | TournamentDoc>(
      store,
      name,
      [contains("invitedMemberIds", actor)],
      (tx, row) => {
        tx.set(name, row.id, {
          ...row,
          invitedMemberIds: row.invitedMemberIds.filter((id) => id !== actor),
          revision: row.revision + 1,
        });
      },
    );
  }
  await cleanRows<TableDoc>(store, "tables", [equal("directInviteeId", actor)], (tx, table) => {
    delete table.directInviteeId;
    if (table.status === "waiting" && !table.invitedMemberIds.length) table.status = "closed";
    tx.set("tables", table.id, { ...table, revision: table.revision + 1 });
  });
  await cleanRows<MemberDoc>(store, "members", [contains("blockedMemberIds", actor)], (tx, row) => {
    tx.set("members", row.id, {
      ...row,
      blockedMemberIds: row.blockedMemberIds.filter((id) => id !== actor),
    });
  });
  await cleanRows<TableDoc>(store, "tables", [contains("memberIds", actor)], (tx, table) => {
    const seat = table.seats.you === actor ? "you" : "opp";
    if (
      !table.game ||
      (table.game.names[seat] === formerPlayer &&
        table.game.events.every((event) => event.kind !== "info" || event.label === "Cut for deal"))
    )
      return;
    table.game.names[seat] = formerPlayer;
    // The opening cut message embeds both players' names. Scores and plays stay intact.
    table.game.events = table.game.events.map((event) =>
      event.kind === "info" ? { ...event, label: "Cut for deal" } : event,
    );
    tx.set("tables", table.id, { ...table, revision: table.revision + 1 });
  });
  return store.transact(async (tx) => {
    const current = await tx.get<LocalDeletionRequest>(collection, actor);
    requireThat(
      current?.requestId === requestId,
      409,
      "DELETION_CHANGED",
      "The deletion request has changed.",
    );
    if (current.status === "completed") return current;
    const done: LocalDeletionRequest = {
      ...current,
      status: "completed",
      completedAt: new Date().toISOString(),
    };
    tx.set(collection, actor, done);
    return done;
  });
}
