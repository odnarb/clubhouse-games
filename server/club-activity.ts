import type { SocialSnapshot } from "../shared/protocol";
import { turnDecisionKey } from "../shared/turn-deadlines";
import type { ClubAccess } from "./access";
import { bool } from "./errors";
import type { MemberDoc, TableDoc, TournamentDoc } from "./model";
import { backgroundLeaseMs, observeSeat, type TablePresence } from "./seat-presence";
import { seatOf } from "./table-setup";
import type { Store } from "./store";

type NoticeKind = "turn" | "ping" | "table-invite" | "friend-request" | "tournament-invite" | "upcoming" | "friend-host";
export type ActivityNotice = { key: string; kind: NoticeKind; target: string };

/** A resume, heartbeat or background transition never joins a table, advances play or sends chat. */
export async function clubActivity(store: Store, access: ClubAccess, actor: string, at: string,
  input: { background?: unknown; club?: unknown; since?: unknown }, social: () => Promise<SocialSnapshot>) {
  const background = bool(input.background, "Background");
  const includeClub = input.club === undefined ? false : bool(input.club, "Club alerts");
  const now = Date.parse(at);
  const member = await access.active(store, actor);
  const remaining = (member.backgroundUntil ?? 0) - now;
  if (background ? remaining < backgroundLeaseMs - 60_000 : remaining > 0) {
    await store.transact(async tx => {
      const current = await access.active(tx, actor);
      if (background) current.backgroundUntil = now + backgroundLeaseMs;
      else delete current.backgroundUntil;
      tx.set<MemberDoc>("members", actor, current);
    });
  }
  const notices: ActivityNotice[] = [];
  const notify = (kind: NoticeKind, target: string, key = target) => notices.push({ kind, target, key: kind + ":" + key });
  const tables = await store.list<TableDoc>("tables", { filters: [
    { field: "memberIds", op: "array-contains", value: actor }, { field: "status", op: "==", value: "playing" },
  ], limit: 100 });
  for (const table of tables) {
    const seat = seatOf(table, actor);
    if (!seat || !table.game) continue;
    const turn = turnDecisionKey(table.game, seat, table.acknowledged);
    if (turn) {
      notify("turn", table.id, table.id + ":" + table.gameNo + ":" + turn);
      const ping = table.lastPing;
      if (ping && ping.to === seat && ping.gameNo === table.gameNo && ping.decision === turn &&
        now - Date.parse(ping.sentAt) < 5 * 60_000 && table.seats[ping.from] &&
        !(await access.blocked(store, actor, table.seats[ping.from]!))) notify("ping", table.id, ping.id);
    }
    // Foreground table polling already witnesses the seat a player actually has open.
    // Only clear a previous background lease on resume on tables that have one.
    if (!background) {
      const p = await store.get<TablePresence>("tablePresence", table.id);
      if (!p?.backgroundUntil?.[seat]) continue;
    }
    await store.transact(async tx => {
      const current = await tx.get<TableDoc>("tables", table.id);
      if (current?.status === "playing" && current.gameNo === table.gameNo && current.seats[seat] === actor)
        await observeSeat(tx, current, seat, now, background);
    });
  }
  if (includeClub) {
    const inbox = await social();
    for (const i of inbox.invites) notify("table-invite", i.tableId, i.id + ":" + (i.offerId ?? i.createdAt));
    for (const r of inbox.incoming) notify("friend-request", r.id, r.id + ":" + r.createdAt);
    for (const event of inbox.tournamentInvites) notify("tournament-invite", event.id);
    const entered = await store.list<TournamentDoc>("tournaments", { filters: [
      { field: "entrantIds", op: "array-contains", value: actor }, { field: "status", op: "==", value: "registering" },
    ], limit: 200 });
    for (const event of [...entered, ...inbox.tournamentInvites]) {
      const start = event.scheduledStartAt && Date.parse(event.scheduledStartAt);
      if (start && start > now && start - now <= 15 * 60_000) notify("upcoming", event.id, event.id + ":" + start);
    }
    const yesterday = now - 24 * 60 * 60_000;
    const requested = typeof input.since === "number" && Number.isFinite(input.since) && input.since <= now
      ? input.since : yesterday;
    const since = new Date(Math.max(yesterday, requested)).toISOString();
    const ids = inbox.friends.map(friend => friend.id);
    // A private event is visible only to its host, entrants and invited members.
    for (let offset = 0; offset < ids.length; offset += 30) {
      const events = await store.list<TournamentDoc>("tournaments", { filters: [
        { field: "hostId", op: "in", value: ids.slice(offset, offset + 30) }, { field: "createdAt", op: ">=", value: since },
      ], orderBy: "createdAt", direction: "desc", limit: 100 });
      for (const e of events) if (e.status === "registering" && e.visibility !== "private" && !e.entrantIds.includes(actor)
        && !e.invitedMemberIds.includes(actor) && await access.canViewTournament(store, e, actor)) notify("friend-host", e.id);
    }
  }
  return { notices };
}
