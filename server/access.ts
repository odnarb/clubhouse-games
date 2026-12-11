import type { Member, MemberSettings } from "../shared/protocol";
import { careerLevel } from "../shared/career";
import { notFound, requireThat, validateId } from "./errors";
import { pairId } from "./ids";
import { memberName } from "./member-name";
import type { FriendshipDoc, InviteDoc, MemberDoc, TableDoc, TournamentDoc } from "./model";
import type { Reader, Transaction } from "./store";
import { currentInviteId } from "./table-invitations";

export const defaultSettings: MemberSettings = {
  felt: "green",
  hints: true,
  sound: true,
  haptics: true,
  voice: false,
  allowWatch: true,
  showOnline: true,
};
export const unratedSkill = () =>
  ({ value: null, status: "unrated", ratedGames: 0, calculation: "not-active" }) as const;
export class ClubAccess {
  constructor(private readonly now: () => string) {}

  publicMember(m: MemberDoc): Member {
    return {
      ...(m.careerXp !== undefined ? { level: careerLevel(m.careerXp) } : {}),
      id: m.id,
      displayName: memberName(m),
      handle: m.handle,
      bio: m.bio,
      joinedAt: m.joinedAt,
      lastSeenAt: m.settings.showOnline ? m.lastSeenAt : "",
      online: m.settings.showOnline && (Date.parse(this.now()) - Date.parse(m.lastSeenAt) < 90000 ||
        (m.backgroundUntil ?? 0) > Date.parse(this.now())),
      membershipTier: m.membership.tier,
      skill: unratedSkill(),
    };
  }
  async member(reader: Reader, id: string): Promise<MemberDoc> {
    const m = await reader.get<MemberDoc>("members", validateId(id));
    if (!m) throw notFound();
    // Existing memberships gain new preferences without changing their saved choices.
    return { ...m, settings: { ...defaultSettings, ...m.settings } };
  }
  async active(reader: Reader, id: string) {
    const m = await this.member(reader, id);
    requireThat(
      m.membership.status === "active",
      403,
      "MEMBERSHIP_INACTIVE",
      "This membership is not active.",
    );
    return m;
  }
  async blocked(reader: Reader, a: string, b: string) {
    const [ma, mb] = await Promise.all([this.member(reader, a), this.member(reader, b)]);
    return ma.blockedMemberIds.includes(b) || mb.blockedMemberIds.includes(a);
  }
  async friends(reader: Reader, a: string, b: string) {
    return (await reader.get<FriendshipDoc>("friendships", pairId(a, b)))?.status === "accepted";
  }
  async rate(tx: Transaction, actor: string, category: string, limit: number) {
    const minute = Math.floor(Date.parse(this.now()) / 60000),
      id = `${actor}_${category}_${minute}`;
    const current = await tx.get<{ count: number }>("rateLimits", id);
    requireThat(
      (current?.count ?? 0) < limit,
      429,
      "RATE_LIMITED",
      "Please wait a moment before trying again.",
    );
    tx.set("rateLimits", id, {
      id,
      count: (current?.count ?? 0) + 1,
      expiresAt: new Date((minute + 2) * 60000).toISOString(),
    });
  }

  async canView(reader: Reader, table: TableDoc, actor: string): Promise<boolean> {
    if (table.memberIds.includes(actor) || table.hostId === actor) return true;
    if (table.status === "closed" || (!table.spectators && table.status !== "waiting"))
      return false;
    if (
      !table.tournamentId &&
      table.visibility === "private" &&
      !table.invitedMemberIds.includes(actor)
    )
      return false;
    for (const participant of table.memberIds)
      if (await this.blocked(reader, actor, participant)) return false;
    if (table.tournamentId) {
      const t = await reader.get<TournamentDoc>("tournaments", table.tournamentId);
      return Boolean(t && table.spectators && (await this.canViewTournament(reader, t, actor)));
    }
    if (
      table.visibility === "public" ||
      (table.visibility === "friends" && (await this.friends(reader, actor, table.hostId)))
    )
      return true;
    if (!table.invitedMemberIds.includes(actor)) return false;
    const invitation = await reader.get<InviteDoc>("invites", `${table.id}_${actor}`);
    return Boolean(
      invitation &&
      (invitation.status === "accepted" ||
        (invitation.status === "pending" && invitation.expiresAt > this.now() &&
          (await currentInviteId(reader, invitation.fromId, actor)) === invitation.id)),
    );
  }
  async getTable(reader: Reader, actor: string, id: string) {
    await this.active(reader, actor);
    const table = await reader.get<TableDoc>("tables", validateId(id));
    if (!table || !(await this.canView(reader, table, actor))) throw notFound();
    return table;
  }
  async canViewTournament(reader: Reader, t: TournamentDoc, actor: string) {
    if (t.hostId === actor || t.entrantIds.includes(actor)) return true;
    if (t.visibility === "private" && !t.invitedMemberIds.includes(actor)) return false;
    if (await this.blocked(reader, actor, t.hostId)) return false;
    return (
      t.invitedMemberIds.includes(actor) ||
      t.visibility === "public" ||
      (t.visibility === "friends" && (await this.friends(reader, actor, t.hostId)))
    );
  }
  async getTournament(reader: Reader, actor: string, id: string) {
    await this.active(reader, actor);
    const t = await reader.get<TournamentDoc>("tournaments", validateId(id));
    if (!t || !(await this.canViewTournament(reader, t, actor))) throw notFound();
    return t;
  }
}
