import type { InviteDoc, TableDoc, FriendshipDoc } from "./model";
import type { Store } from "./store";

/** Bounded, repeatable cleanup. Active/finished games and personal records are retained. */
export async function runMaintenance(store: Store, now = new Date().toISOString()) {
  let expiredInvites = 0,
    closedTables = 0,
    expiredRequests = 0,
    removedRateBuckets = 0;
  const invites = await store.list<InviteDoc>("invites", {
    filters: [
      { field: "status", op: "==", value: "pending" },
      { field: "expiresAt", op: "<=", value: now },
    ],
    orderBy: "expiresAt",
    limit: 200,
  });
  for (const i of invites)
    if (i.expiresAt <= now)
      expiredInvites += await store.transact(async (tx) => {
        const current = await tx.get<InviteDoc>("invites", i.id);
        if (current?.status === "pending" && current.expiresAt <= now) {
          const table = await tx.get<TableDoc>("tables", i.tableId);
          tx.set("invites", i.id, { ...current, status: "expired" });
          if (table && !table.memberIds.includes(i.toId)) {
            table.invitedMemberIds = table.invitedMemberIds.filter((id) => id !== i.toId);
            table.revision++;
            tx.set("tables", table.id, table);
          }
          return 1;
        }
        return 0;
      });
  const yesterday = new Date(Date.parse(now) - 86400000).toISOString(),
    tables = await store.list<TableDoc>("tables", {
      filters: [
        { field: "status", op: "==", value: "waiting" },
        { field: "updatedAt", op: "<=", value: yesterday },
      ],
      orderBy: "updatedAt",
      limit: 200,
    });
  for (const t of tables)
    if (t.updatedAt < yesterday)
      closedTables += await store.transact(async (tx) => {
        const current = await tx.get<TableDoc>("tables", t.id);
        if (current?.status === "waiting" && current.updatedAt < yesterday) {
          tx.set("tables", t.id, {
            ...current,
            status: "closed",
            revision: current.revision + 1,
            updatedAt: now,
          });
          return 1;
        }
        return 0;
      });
  const monthAgo = new Date(Date.parse(now) - 30 * 86400000).toISOString(),
    requests = await store.list<FriendshipDoc>("friendships", {
      filters: [
        { field: "status", op: "==", value: "pending" },
        { field: "updatedAt", op: "<=", value: monthAgo },
      ],
      orderBy: "updatedAt",
      limit: 200,
    });
  for (const r of requests)
    if (r.updatedAt < monthAgo)
      expiredRequests += await store.transact(async (tx) => {
        const current = await tx.get<FriendshipDoc>("friendships", r.id);
        if (current?.status === "pending" && current.updatedAt < monthAgo) {
          tx.set("friendships", r.id, { ...current, status: "declined", updatedAt: now });
          return 1;
        }
        return 0;
      });
  for (const bucket of await store.list<{ id: string; expiresAt: string }>("rateLimits", {
    filters: [{ field: "expiresAt", op: "<=", value: now }],
    orderBy: "expiresAt",
    limit: 400,
  }))
    if (bucket.id)
      removedRateBuckets += await store.transact(async (tx) => {
        const current = await tx.get<{ expiresAt: string }>("rateLimits", bucket.id);
        if (!current || current.expiresAt > now) return 0;
        tx.delete("rateLimits", bucket.id);
        return 1;
      });
  return { expiredInvites, closedTables, expiredRequests, removedRateBuckets };
}
