import { ClubAccess, defaultSettings, unratedSkill } from "./access";
import { ClubCoaching, coachDecisionId, coachPosition } from "./coaching";
import { hash, pairId } from "./ids";
import { freshGame, makeTable, seatOf, seats, secureShuffle } from "./table-setup";
import { ClubTournaments } from "./tournaments";
import { personalScorecard } from "../src/game/scorecard";
import { MATCH_HISTORY_PAGE_SIZE } from "../shared/protocol";
import { canUseFelt, isTableFelt } from "../shared/table-styles";
import { randomInt, randomUUID } from "node:crypto";
import { newDeck } from "../src/game/cards";
import { cardValueFits, gameReducer, other, scoreOf } from "../src/game/engine";
import type {
  ActionRequest,
  ChatMessage,
  CoachChoice,
  CreateTableInput,
  FriendRequest,
  MatchRecord,
  MatchHistoryPage,
  Me,
  Member,
  MemberProfile,
  MutationRequest,
  SocialSnapshot,
  TableAction,
  TableInvite,
  TableSnapshot,
  TableSummary,
  Tournament,
} from "../shared/protocol";
import type { Identity } from "./auth";
import { ApiFailure, bool, notFound, requestId, requireThat, text, validateId } from "./errors";
import type {
  FriendshipDoc,
  CoachDecisionDoc,
  InviteDoc,
  MemberDoc,
  MessageDoc,
  RecordDoc,
  TableDoc,
  TournamentDoc,
} from "./model";
import type { Filter, Reader, Store, Transaction } from "./store";
import { requestReader } from "./store";
import { exportMemberData } from "./data-export";
import { visibleRecent } from "./discovery";

const emptyStats = () => ({ played: 0, won: 0, lost: 0, skunks: 0 });
export class GameService {
  private readonly access: ClubAccess;
  readonly coaching: ClubCoaching;
  readonly tournaments: ClubTournaments;

  constructor(
    readonly store: Store,
    private now = () => new Date().toISOString(),
    private admins: string[] = [],
  ) {
    this.access = new ClubAccess(now);
    this.coaching = new ClubCoaching(store, this.access, now);
    this.tournaments = new ClubTournaments(store, this.access, now);
  }
  memberId(subject: string) {
    return `m_${hash(subject).slice(0, 28)}`;
  }
  async provision(identity: Identity): Promise<string> {
    const id = this.memberId(identity.subject),
      at = this.now();
    await this.store.transact(async (tx) => {
      const existing = await tx.get<MemberDoc>("members", id);
      if (existing) {
        requireThat(!existing.erasedAt, 410, "ACCOUNT_DELETED", "This local account has been closed. Choose a different test name to start again.");
        requireThat(
          existing.authSubject === identity.subject,
          403,
          "IDENTITY_CONFLICT",
          "Cannot use this membership.",
        );
        if (Date.parse(at) - Date.parse(existing.lastSeenAt) > 30000)
          tx.set("members", id, { ...existing, lastSeenAt: at });
        return;
      }
      let handle = `player_${id.slice(2, 14)}`;
      // A member may already have chosen another future member's default handle.
      // Never overwrite that reservation when provisioning a new identity.
      while (await tx.get("handles", handle))
        handle = `p_${randomUUID().replaceAll("-", "").slice(0, 18)}`;
      const member: MemberDoc = {
        id,
        authSubject: identity.subject,
        displayName: identity.name?.trim().slice(0, 32) || `Player ${id.slice(-4)}`,
        handle,
        bio: "",
        joinedAt: at,
        lastSeenAt: at,
        membership: {
          tier: "free",
          role: this.admins.includes(identity.subject) ? "admin" : "member",
          status: "active",
          joinedAt: at,
        },
        settings: { ...defaultSettings },
        stats: { played: 0, won: 0, lost: 0, skunks: 0 },
        blockedMemberIds: [],
      };
      tx.set("members", id, member);
      tx.set("handles", handle, { memberId: id });
    });
    return id;
  }
  async me(id: string): Promise<Me> {
    const m = await this.access.active(this.store, id);
    const blockedMembers = await Promise.all(
      m.blockedMemberIds.map(async (blockedId) =>
        this.access.publicMember(await this.access.member(this.store, blockedId)),
      ),
    );
    return {
      member: this.access.publicMember(m),
      membership: m.membership,
      settings: { ...m.settings, felt: isTableFelt(m.settings.felt) && canUseFelt(m.membership.tier, m.settings.felt) ? m.settings.felt : "green" },
      stats: m.stats,
      blockedMemberIds: m.blockedMemberIds,
      blockedMembers,
    };
  }

  async exportData(id: string) {
    await this.store.transact(async (tx) => {
      await this.access.member(tx, id);
      await this.access.rate(tx, id, "export", 2);
    });
    const exported = await exportMemberData(this.store, id, this.now());
    // A paginated export may overlap the operator retiring this identity.
    const current = await this.access.member(this.store, id);
    requireThat(!current.erasedAt, 410, "ACCOUNT_DELETED", "This local account has been closed.");
    return exported;
  }
  async updateMe(id: string, input: Record<string, unknown>): Promise<Me> {
    await this.store.transact(async (tx) => {
      const m = await this.access.active(tx, id);
      await this.access.rate(tx, id, "profile", 20);
      if (input.displayName !== undefined) m.displayName = text(input.displayName, "Name", 2, 32);
      if (input.bio !== undefined) m.bio = text(input.bio, "Bio", 0, 160);
      if (input.handle !== undefined) {
        const next = text(input.handle, "Handle", 3, 20).toLowerCase();
        requireThat(
          /^[a-z0-9_]+$/.test(next),
          400,
          "INVALID_HANDLE",
          "Use letters, numbers and underscores for your handle.",
        );
        const owner = await tx.get<{ memberId: string }>("handles", next);
        requireThat(
          !owner || owner.memberId === id,
          409,
          "HANDLE_TAKEN",
          "That handle is already in use.",
        );
        if (m.handle !== next) {
          tx.delete("handles", m.handle);
          tx.set("handles", next, { memberId: id });
          m.handle = next;
        }
      }
      if (input.settings !== undefined) {
        requireThat(
          input.settings !== null &&
            typeof input.settings === "object" &&
            !Array.isArray(input.settings),
          400,
          "INVALID_INPUT",
          "Invalid settings.",
        );
        const settings = input.settings as Record<string, unknown>;
        if (settings.felt !== undefined) {
          requireThat(isTableFelt(settings.felt), 400, "INVALID_INPUT", "Unknown felt.");
          requireThat(canUseFelt(m.membership.tier, settings.felt), 403, "CLUB_STYLE_REQUIRED", "This table style is included with Club membership.");
          m.settings.felt = settings.felt;
        }
        for (const key of [
          "hints",
          "sound",
          "haptics",
          "voice",
          "allowWatch",
          "showOnline",
        ] as const)
          if (settings[key] !== undefined) m.settings[key] = bool(settings[key], key);
      }
      tx.set("members", id, m);
    });
    return this.me(id);
  }
  async searchMembers(actor: string, query: string): Promise<Member[]> {
    const me = await this.access.active(this.store, actor),
      q = query.trim().toLowerCase().replace(/^@/, "");
    if (q.length < 2) return [];
    requireThat(q.length <= 32, 400, "INVALID_INPUT", "Search is too long.");
    const members = await this.store.list<MemberDoc>("members", {
      filters: [
        { field: "handle", op: ">=", value: q },
        { field: "handle", op: "<=", value: `${q}\uf8ff` },
      ],
      orderBy: "handle",
      limit: 30,
    });
    return members
      .filter(
        (m) =>
          m.id !== actor &&
          m.membership.status === "active" &&
          !me.blockedMemberIds.includes(m.id) &&
          !m.blockedMemberIds.includes(actor),
      )
      .map((m) => this.access.publicMember(m));
  }
  async memberProfile(actor: string, id: string): Promise<MemberProfile> {
    const reader = requestReader(this.store);
    await this.access.active(reader, actor);
    const target = await this.access.member(reader, id);
    if (
      target.membership.status !== "active" ||
      (actor !== id && (await this.access.blocked(reader, actor, id)))
    )
      throw notFound();
    const relation =
      actor === id ? null : await reader.get<FriendshipDoc>("friendships", pairId(actor, id));
    const relationship: MemberProfile["relationship"] =
      actor === id
        ? "self"
        : relation?.status === "accepted"
          ? "friend"
          : relation?.status === "pending"
            ? relation.fromId === actor
              ? "outgoing"
              : "incoming"
            : "none";
    const records = await reader.list<RecordDoc>("matchRecords", {
      filters: [{ field: "memberId", op: "==", value: id }],
      orderBy: "completedAt",
      direction: "desc",
      limit: 50,
    });
    const recentMatches: MatchRecord[] = [];
    for (const record of records) {
      const table = await reader.get<TableDoc>("tables", record.tableId);
      if (!table || !(await this.access.canView(reader, table, actor))) continue;
      if (actor !== id && (await this.access.blocked(reader, actor, record.opponentId))) continue;
      recentMatches.push(await this.matchRecord(record, reader));
      if (recentMatches.length === 10) break;
    }
    const tournamentStats = { played: 0, won: 0 };
    let afterId: string | undefined;
    for (;;) {
      const page = await reader.list<TournamentDoc>("tournaments", {
        filters: [{ field: "entrantIds", op: "array-contains", value: id }],
        limit: 200,
        ...(afterId ? { afterId } : {}),
      });
      for (const event of page) {
        if (
          (event.status === "running" || event.status === "complete") &&
          (await this.access.canViewTournament(reader, event, actor))
        ) {
          tournamentStats.played++;
          if (event.championId === id && event.status === "complete") tournamentStats.won++;
        }
      }
      if (page.length < 200) break;
      afterId = page.at(-1)!.id;
    }
    const member = this.access.publicMember(target);
    let watchTableId: string | null = null;
    if (member.online && actor !== id) {
      const activeTables = await reader.list<TableDoc>("tables", {
        filters: [
          { field: "memberIds", op: "array-contains", value: id },
          { field: "status", op: "==", value: "playing" },
        ],
        limit: 20,
      });
      for (const table of activeTables) {
        if (
          table.spectators &&
          !table.memberIds.includes(actor) &&
          (await this.access.canView(reader, table, actor))
        ) {
          watchTableId = table.id;
          break;
        }
      }
    }
    return {
      member,
      membership: { tier: target.membership.tier },
      skill: unratedSkill(),
      stats: target.stats,
      ratedStats: emptyStats(),
      tournamentStats,
      recentMatches,
      sportsmanship: {
        status: "not-active",
        verifiedOpponents: 0,
        respectfulPlay: 0,
        wouldPlayAgain: 0,
      },
      relationship,
      watchTableId,
    };
  }
  private async publicRequest(
    r: FriendshipDoc,
    reader: Reader = this.store,
  ): Promise<FriendRequest> {
    const [from, to] = await Promise.all([
      this.access.member(reader, r.fromId),
      this.access.member(reader, r.toId),
    ]);
    return {
      id: r.id,
      from: this.access.publicMember(from),
      to: this.access.publicMember(to),
      status: r.status,
      createdAt: r.createdAt,
    };
  }
  private async publicInvite(i: InviteDoc, reader: Reader = this.store): Promise<TableInvite> {
    const [from, to, table] = await Promise.all([
      this.access.member(reader, i.fromId),
      this.access.member(reader, i.toId),
      reader.get<TableDoc>("tables", i.tableId),
    ]);
    return {
      id: i.id,
      tableId: i.tableId,
      tableName: table?.name ?? "Closed table",
      from: this.access.publicMember(from),
      to: this.access.publicMember(to),
      status: i.status,
      createdAt: i.createdAt,
      expiresAt: i.expiresAt,
    };
  }
  async social(actor: string): Promise<SocialSnapshot> {
    const reader = requestReader(this.store);
    await this.access.active(reader, actor);
    const relations = (
      await Promise.all(
        ["accepted", "pending"].map((status) =>
          reader.list<FriendshipDoc>("friendships", {
            filters: [
              { field: "memberIds", op: "array-contains", value: actor },
              { field: "status", op: "==", value: status },
            ],
            orderBy: "updatedAt",
            direction: "desc",
            limit: 200,
          }),
        ),
      )
    ).flat();
    const friends: Member[] = [],
      incoming: FriendRequest[] = [],
      outgoing: FriendRequest[] = [];
    for (const relation of relations) {
      const otherId = relation.memberIds.find((id) => id !== actor)!;
      if (await this.access.blocked(reader, actor, otherId)) continue;
      if (relation.status === "accepted")
        friends.push(this.access.publicMember(await this.access.member(reader, otherId)));
      else if (relation.status === "pending")
        (relation.toId === actor ? incoming : outgoing).push(
          await this.publicRequest(relation, reader),
        );
    }
    const invites: TableInvite[] = [];
    for (const invite of await reader.list<InviteDoc>("invites", {
      filters: [
        { field: "toId", op: "==", value: actor },
        { field: "status", op: "==", value: "pending" },
        { field: "expiresAt", op: ">=", value: this.now() },
      ],
      orderBy: "expiresAt",
      limit: 200,
    })) {
      const table = await reader.get<TableDoc>("tables", invite.tableId);
      if (
        invite.status === "pending" &&
        invite.expiresAt > this.now() &&
        table &&
        table.status !== "closed" &&
        !table.memberIds.includes(actor) &&
        ((table.status === "waiting" && !table.seats.opp) || table.spectators) &&
        !(await this.access.blocked(reader, actor, invite.fromId)) &&
        (await this.access.canView(reader, table, actor))
      )
        invites.push(await this.publicInvite(invite, reader));
    }
    const tournamentInvites: Tournament[] = [];
    for (const event of await reader.list<TournamentDoc>("tournaments", {
      filters: [
        { field: "invitedMemberIds", op: "array-contains", value: actor },
        { field: "status", op: "==", value: "registering" },
      ],
      orderBy: "updatedAt",
      direction: "desc",
      limit: 200,
    })) {
      if (
        event.hostId !== actor &&
        !event.entrantIds.includes(actor) &&
        !(await this.access.blocked(reader, actor, event.hostId))
      )
        tournamentInvites.push(await this.tournaments.get(actor, event.id, reader));
    }
    return { friends, incoming, outgoing, invites, tournamentInvites };
  }
  async requestFriend(actor: string, otherId: string): Promise<FriendRequest> {
    requireThat(actor !== otherId, 400, "INVALID_INPUT", "You cannot add yourself.");
    const id = pairId(actor, validateId(otherId)),
      at = this.now();
    const relation = await this.store.transact(async (tx) => {
      await this.access.active(tx, actor);
      await this.access.active(tx, otherId);
      await this.access.rate(tx, actor, "friend", 20);
      requireThat(
        !(await this.access.blocked(tx, actor, otherId)),
        403,
        "UNAVAILABLE",
        "This member is unavailable.",
      );
      const existing = await tx.get<FriendshipDoc>("friendships", id);
      if (existing && existing.status !== "declined") return existing;
      const r: FriendshipDoc = {
        id,
        memberIds: [actor, otherId],
        fromId: actor,
        toId: otherId,
        status: "pending",
        createdAt: at,
        updatedAt: at,
      };
      tx.set("friendships", id, r);
      return r;
    });
    return this.publicRequest(relation);
  }
  async respondFriend(actor: string, id: string, accept: boolean) {
    await this.store.transact(async (tx) => {
      await this.access.active(tx, actor);
      const r = await tx.get<FriendshipDoc>("friendships", validateId(id));
      if (!r) throw notFound();
      requireThat(r.toId === actor, 403, "FORBIDDEN", "Only the recipient can respond.");
      requireThat(
        !(await this.access.blocked(tx, r.fromId, actor)),
        403,
        "UNAVAILABLE",
        "This member is unavailable.",
      );
      if (r.status === "pending")
        tx.set("friendships", id, {
          ...r,
          status: accept ? "accepted" : "declined",
          updatedAt: this.now(),
        });
    });
    return this.social(actor);
  }
  async removeFriend(actor: string, otherId: string) {
    await this.store.transact(async (tx) => {
      await this.access.active(tx, actor);
      tx.delete("friendships", pairId(actor, validateId(otherId)));
    });
  }
  async block(actor: string, otherId: string, blocked: boolean) {
    requireThat(actor !== otherId, 400, "INVALID_INPUT", "You cannot block yourself.");
    await this.store.transact(async (tx) => {
      const me = await this.access.active(tx, actor);
      const target = await this.access.member(tx, otherId);
      if (blocked && target.erasedAt) throw notFound();
      me.blockedMemberIds = blocked
        ? [...new Set([...me.blockedMemberIds, otherId])]
        : me.blockedMemberIds.filter((id) => id !== otherId);
      requireThat(me.blockedMemberIds.length <= 200, 400, "LIMIT_REACHED", "Block list is full.");
      tx.set("members", actor, me);
      if (blocked) tx.delete("friendships", pairId(actor, otherId));
    });
    return this.me(actor);
  }

  private async summary(table: TableDoc, reader: Reader = this.store): Promise<TableSummary> {
    const you = table.seats.you
      ? this.access.publicMember(await this.access.member(reader, table.seats.you))
      : null;
    const opp = table.seats.opp
      ? this.access.publicMember(await this.access.member(reader, table.seats.opp))
      : null;
    return {
      id: table.id,
      name: table.name,
      hostId: table.hostId,
      visibility: table.visibility,
      target: table.target,
      spectators: table.spectators,
      status: table.status,
      players: { you, opp },
      scores: {
        you: table.game ? scoreOf(table.game, "you") : 0,
        opp: table.game ? scoreOf(table.game, "opp") : 0,
      },
      revision: table.revision,
      createdAt: table.createdAt,
      updatedAt: table.updatedAt,
      gameNo: table.gameNo,
      tournamentId: table.tournamentId,
      matchType: table.matchType ?? "casual",
    };
  }
  async table(actor: string, id: string): Promise<TableSnapshot> {
    const reader = requestReader(this.store);
    const t = await this.access.getTable(reader, actor, id),
      seat = seatOf(t, actor),
      game = t.game;
    const availableActions: TableSnapshot["availableActions"] = [];
    let legalCardIds: string[] = [];
    if (seat) {
      if (t.status !== "closed") availableActions.push("leave");
      if (game?.phase === "discard" && !game.discarded[seat]) {
        availableActions.push("discard");
        legalCardIds = game.hands[seat].map((c) => c.id);
      }
      if (game?.phase === "pegging" && !game.peg.done && game.peg.turn === seat) {
        legalCardIds = game.peg.remaining[seat]
          .filter((c) => cardValueFits(c, game.peg.count))
          .map((c) => c.id);
        if (legalCardIds.length) availableActions.push("play");
        else if (game.peg.remaining[seat].length) availableActions.push("go");
      }
      if (game?.phase === "show" && !t.acknowledged.includes(seat))
        availableActions.push("continue");
      if (t.status === "finished" && !t.tournamentId && !t.rematchRequested.includes(seat)) {
        const opponent = t.seats[other(seat)];
        if (opponent && (await this.access.member(reader, opponent)).membership.status === "active")
          availableActions.push("rematch");
      }
    } else if (t.status === "waiting" && !t.seats.opp) availableActions.push("join");
    const ownHand =
      !seat || !game ? [] : game.phase === "pegging" ? game.peg.remaining[seat] : game.hands[seat];
    return {
      ...(await this.summary(t, reader)),
      seat,
      availableActions,
      legalCardIds,
      acknowledged: t.acknowledged,
      rematchRequested: t.rematchRequested,
      endReason: t.endReason,
      game: game
        ? {
            phase: game.phase,
            hand: game.hand,
            target: game.target,
            dealer: game.dealer,
            turn: game.phase === "pegging" ? game.peg.turn : null,
            winner: game.winner,
            ownHand,
            handCounts: {
              you: game.phase === "pegging" ? game.peg.remaining.you.length : game.hands.you.length,
              opp: game.phase === "pegging" ? game.peg.remaining.opp.length : game.hands.opp.length,
            },
            discarded: game.discarded,
            starter: game.starter,
            count: game.peg.count,
            sequence: game.peg.sequence,
            previous: game.peg.previous,
            pegs: game.pegs,
            scores: { you: scoreOf(game, "you"), opp: scoreOf(game, "opp") },
            show:
              game.show && (game.phase === "show" || game.phase === "game-over")
                ? { index: game.show.index, step: game.show.steps[game.show.index] }
                : null,
            events: game.events.slice(-12),
          }
        : null,
    };
  }
  async tables(actor: string, view: string) {
    const reader = requestReader(this.store);
    await this.access.active(reader, actor);
    const filters: Filter[] = [
      { field: "status", op: "in", value: ["waiting", "playing", "finished"] },
    ];
    if (view === "mine") filters.push({ field: "memberIds", op: "array-contains", value: actor });
    const tables = await visibleRecent<TableDoc>(
      reader,
      "tables",
      filters,
      100,
      async (table) => !table.tournamentId && this.access.canView(reader, table, actor),
    );
    return Promise.all(tables.map((table) => this.summary(table, reader)));
  }
  async createTable(actor: string, input: CreateTableInput) {
    const creationRequest = input.requestId === undefined ? null : requestId(input.requestId);
    const id = creationRequest
      ? `t_${hash(`table:${actor}:${creationRequest}`).slice(0, 40)}`
      : `t_${randomUUID()}`;
    await this.store.transact(async (tx) => {
      const me = await this.access.active(tx, actor);
      const table = makeTable(id, me, input, this.now());
      if (creationRequest) {
        const fingerprint = hash(
          JSON.stringify({
            name: table.name,
            target: table.target,
            visibility: table.visibility,
            spectators: table.spectators,
          }),
        );
        const existing = await tx.get<TableDoc>("tables", id);
        if (existing) {
          requireThat(
            existing.hostId === actor && existing.creationFingerprint === fingerprint,
            409,
            "IDEMPOTENCY_CONFLICT",
            "That creation request has already been used with different table options.",
          );
          return;
        }
        table.creationFingerprint = fingerprint;
      }
      await this.access.rate(tx, actor, "create", 10);
      const active = (
        await Promise.all(
          ["waiting", "playing"].map((status) =>
            tx.list<TableDoc>("tables", {
              filters: [
                { field: "memberIds", op: "array-contains", value: actor },
                { field: "status", op: "==", value: status },
              ],
              limit: 10,
            }),
          ),
        )
      ).flat();
      requireThat(
        active.filter((t) => ["waiting", "playing"].includes(t.status)).length < 10,
        409,
        "TABLE_LIMIT",
        "Finish or leave another table first.",
      );
      tx.set("tables", id, table);
    });
    return this.table(actor, id);
  }
  private dedupe(t: TableDoc, actor: string, input: MutationRequest, operation: unknown): boolean {
    const id = requestId(input.requestId),
      fingerprint = hash(JSON.stringify(operation)),
      previous = t.processed[id];
    if (previous) {
      requireThat(
        previous.actorId === actor && previous.fingerprint === fingerprint,
        409,
        "IDEMPOTENCY_CONFLICT",
        "That request identifier has already been used.",
      );
      return true;
    }
    if (input.revision !== undefined)
      requireThat(
        Number.isSafeInteger(input.revision) && input.revision === t.revision,
        409,
        "REVISION_CONFLICT",
        "The table changed. Refresh and try again.",
      );
    t.processed = {
      ...Object.fromEntries(Object.entries(t.processed).slice(-199)),
      [id]: { actorId: actor, fingerprint },
    };
    return false;
  }
  private touch(t: TableDoc) {
    t.revision++;
    t.updatedAt = this.now();
  }
  private async seatGuest(reader: Reader, table: TableDoc, guestId: string) {
    const [host, guest] = await Promise.all([
      this.access.active(reader, table.hostId),
      this.access.active(reader, guestId),
    ]);
    table.seats.opp = guestId;
    table.memberIds.push(guestId);
    table.status = "playing";
    table.gameNo = 1;
    table.game = freshGame({ you: host.displayName, opp: guest.displayName }, table.target);
  }
  async join(actor: string, id: string, input: MutationRequest) {
    await this.store.transact(async (tx) => {
      const t = await this.access.getTable(tx, actor, id);
      if (this.dedupe(t, actor, input, { type: "join" })) return;
      if (seatOf(t, actor)) return;
      requireThat(
        t.status === "waiting" && !t.seats.opp && !t.tournamentId,
        409,
        "SEAT_TAKEN",
        "That seat is no longer available.",
      );
      requireThat(
        !(await this.access.blocked(tx, actor, t.hostId)),
        403,
        "UNAVAILABLE",
        "This table is unavailable.",
      );
      await this.seatGuest(tx, t, actor);
      this.touch(t);
      tx.set("tables", id, t);
    });
    return this.table(actor, id);
  }
  async action(actor: string, id: string, input: ActionRequest) {
    requireThat(
      input &&
        typeof input.action === "object" &&
        input.action !== null &&
        Number.isSafeInteger(input.revision),
      400,
      "INVALID_INPUT",
      "Action and table revision are required.",
    );
    await this.store.transact(async (tx) => {
      const t = await this.access.getTable(tx, actor, id),
        seat = seatOf(t, actor);
      requireThat(seat, 403, "NOT_SEATED", "Only seated players can play.");
      if (this.dedupe(t, actor, input, input.action)) return;
      requireThat(t.status === "playing" && t.game, 409, "NOT_PLAYING", "This game is not active.");
      await this.access.rate(tx, actor, "move", 120);
      const g = t.game,
        a = input.action as TableAction;
      let next = g;
      if (a.type === "discard") {
        requireThat(
          Array.isArray(a.cardIds) &&
            a.cardIds.length === 2 &&
            a.cardIds.every((id) => typeof id === "string"),
          400,
          "INVALID_MOVE",
          "Choose exactly two cards.",
        );
        next = gameReducer(g, { type: "discard", player: seat, cardIds: a.cardIds });
      } else if (a.type === "play") {
        requireThat(typeof a.cardId === "string", 400, "INVALID_MOVE", "Choose a card.");
        next = gameReducer(g, { type: "play", player: seat, cardId: a.cardId });
      } else if (a.type === "go") next = gameReducer(g, { type: "go", player: seat });
      else if (a.type === "continue") {
        requireThat(
          g.phase === "show" && g.show && !t.acknowledged.includes(seat),
          409,
          "INVALID_MOVE",
          "There is no count waiting for you.",
        );
        t.acknowledged.push(seat);
        if (t.acknowledged.length === 2) {
          next = gameReducer(
            g,
            g.show.index < 2
              ? { type: "show-next" }
              : { type: "next-hand", deck: secureShuffle(newDeck()) },
          );
          t.acknowledged = [];
        }
      } else throw new ApiFailure(400, "INVALID_MOVE", "Unknown game action.");
      requireThat(
        next !== g || a.type === "continue",
        409,
        "INVALID_MOVE",
        "That move is not legal at this point.",
      );
      if (!t.tournamentId && (t.matchType ?? "casual") === "casual" && a.type !== "continue") {
        const decisionId = coachDecisionId(actor, t, coachPosition(g, seat));
        const decision = await tx.get<CoachDecisionDoc>("coachDecisions", decisionId);
        if (decision?.actorId === actor && !decision.action) {
          // Save only the accepted own action, in the same transaction as the game move.
          const action: CoachChoice =
            a.type === "discard"
              ? { type: "discard", cardIds: [...a.cardIds] }
              : a.type === "play"
                ? { type: "play", cardId: a.cardId }
                : { type: "go" };
          tx.set("coachDecisions", decisionId, { ...decision, action, recordedAt: this.now() });
        }
      }
      if (next.phase === "cut")
        next = gameReducer(next, { type: "cut", index: randomInt(next.deck.length) });
      if (next.phase === "pegging" && next.peg.done)
        next = gameReducer(next, { type: "start-show" });
      t.game = next;
      this.touch(t);
      if (next.winner) {
        t.status = "finished";
        t.endReason = "completed";
        await this.settle(tx, t);
      }
      tx.set("tables", id, t);
    });
    return this.table(actor, id);
  }
  async leave(actor: string, id: string, input: MutationRequest) {
    await this.store.transact(async (tx) => {
      const t = await this.access.getTable(tx, actor, id),
        seat = seatOf(t, actor);
      requireThat(seat, 403, "NOT_SEATED", "You are not seated at this table.");
      if (this.dedupe(t, actor, input, { type: "leave" })) return;
      if (t.status === "waiting") t.status = "closed";
      if (t.status === "playing" && t.game) {
        t.game.phase = "game-over";
        t.game.winner = other(seat);
        t.status = "finished";
        t.endReason = "forfeit";
        await this.settle(tx, t);
      }
      this.touch(t);
      tx.set("tables", id, t);
    });
    return this.table(actor, id);
  }
  async rematch(actor: string, id: string, input: MutationRequest) {
    await this.store.transact(async (tx) => {
      const t = await this.access.getTable(tx, actor, id),
        seat = seatOf(t, actor);
      requireThat(seat, 403, "NOT_SEATED", "You are not seated at this table.");
      if (this.dedupe(t, actor, input, { type: "rematch" })) return;
      requireThat(
        t.status === "finished" && !t.tournamentId,
        409,
        "REMATCH_UNAVAILABLE",
        "A rematch is not available here.",
      );
      await this.access.active(tx, t.seats[other(seat)]!);
      requireThat(
        !(await this.access.blocked(tx, t.seats.you!, t.seats.opp!)),
        403,
        "UNAVAILABLE",
        "This member is unavailable.",
      );
      t.rematchRequested = [...new Set([...t.rematchRequested, seat])];
      if (t.rematchRequested.length === 2) {
        const [a, b] = await Promise.all([
          this.access.active(tx, t.seats.you!),
          this.access.active(tx, t.seats.opp!),
        ]);
        t.game = freshGame({ you: a.displayName, opp: b.displayName }, t.target);
        t.gameNo++;
        t.status = "playing";
        t.endReason = null;
        t.rematchRequested = [];
        t.acknowledged = [];
      }
      this.touch(t);
      tx.set("tables", id, t);
    });
    return this.table(actor, id);
  }
  private async settle(tx: Transaction, t: TableDoc) {
    if (!t.game?.winner || t.settledGameNo === t.gameNo) return;
    const g = t.game,
      winner = g.winner!,
      at = this.now();
    for (const seat of seats) {
      const memberId = t.seats[seat]!,
        opponentId = t.seats[other(seat)]!,
        member = await this.access.member(tx, memberId);
      const won = seat === winner,
        skunk = won && t.endReason === "completed" && scoreOf(g, other(seat)) < t.target - 30;
      member.stats = {
        played: member.stats.played + 1,
        won: member.stats.won + (won ? 1 : 0),
        lost: member.stats.lost + (won ? 0 : 1),
        skunks: member.stats.skunks + (skunk ? 1 : 0),
      };
      const id = `${t.id}_${t.gameNo}_${memberId}`;
      const record: RecordDoc = {
        ...(g.scorecard?.length ? { scorecard: personalScorecard(g.scorecard, seat) } : {}),
        id,
        memberId,
        opponentId,
        tableId: t.id,
        gameNo: t.gameNo,
        you: scoreOf(g, seat),
        them: scoreOf(g, other(seat)),
        won,
        skunk,
        reason: t.endReason ?? "completed",
        completedAt: at,
        matchType: t.matchType ?? "casual",
      };
      tx.set("members", memberId, member);
      tx.set("matchRecords", id, record);
    }
    t.settledGameNo = t.gameNo;
    if (t.tournamentId) await this.tournaments.advance(tx, t);
  }

  async invite(actor: string, tableId: string, otherId: string): Promise<TableInvite> {
    const id = `${validateId(tableId)}_${validateId(otherId)}`;
    const invite = await this.store.transact(async (tx) => {
      const t = await this.access.getTable(tx, actor, tableId);
      requireThat(
        t.hostId === actor && t.status !== "closed" && !t.tournamentId,
        403,
        "FORBIDDEN",
        "Only this table’s host can invite members.",
      );
      await this.access.active(tx, otherId);
      requireThat(
        actor !== otherId && !t.memberIds.includes(otherId),
        400,
        "INVALID_INPUT",
        "That member is already at the table.",
      );
      requireThat(
        !(await this.access.blocked(tx, actor, otherId)),
        403,
        "UNAVAILABLE",
        "This member is unavailable.",
      );
      await this.access.rate(tx, actor, "invite", 30);
      requireThat(
        t.status === "waiting" || t.spectators,
        409,
        "NO_SEAT",
        "This table does not allow spectators.",
      );
      const i: InviteDoc = {
        id,
        tableId,
        fromId: actor,
        toId: otherId,
        status: "pending",
        createdAt: this.now(),
        expiresAt: new Date(Date.parse(this.now()) + 86400000).toISOString(),
      };
      t.invitedMemberIds = [...new Set([...t.invitedMemberIds, otherId])];
      requireThat(
        t.invitedMemberIds.length <= 50,
        409,
        "INVITE_LIMIT",
        "This table has too many invitations.",
      );
      this.touch(t);
      tx.set("tables", tableId, t);
      tx.set("invites", id, i);
      return i;
    });
    return this.publicInvite(invite);
  }
  async respondInvite(actor: string, id: string, accept: boolean): Promise<TableSnapshot | null> {
    const tableId = await this.store.transact(async (tx) => {
      await this.access.active(tx, actor);
      const i = await tx.get<InviteDoc>("invites", validateId(id));
      if (!i) throw notFound();
      requireThat(i.toId === actor, 403, "FORBIDDEN", "Only the recipient can respond.");
      if (!accept) {
        requireThat(
          i.status !== "accepted",
          409,
          "INVITE_EXPIRED",
          "This invitation was already answered.",
        );
        if (i.status !== "pending") return i.tableId;
        // Declining only removes the recipient's invitation. A closed/full table,
        // block, or expiry must not trap a stale invitation in their inbox.
        const table = await tx.get<TableDoc>("tables", i.tableId);
        if (table && !table.memberIds.includes(actor) && table.invitedMemberIds.includes(actor)) {
          table.invitedMemberIds = table.invitedMemberIds.filter((memberId) => memberId !== actor);
          this.touch(table);
          tx.set("tables", table.id, table);
        }
        tx.set("invites", id, { ...i, status: "declined" });
        return i.tableId;
      }
      if (i.status === "accepted") return i.tableId;
      requireThat(
        i.status === "pending",
        409,
        "INVITE_EXPIRED",
        "This invitation was already answered.",
      );
      requireThat(i.expiresAt > this.now(), 409, "INVITE_EXPIRED", "This invitation has expired.");
      const t = await this.access.getTable(tx, actor, i.tableId);
      if (t.status === "waiting" && !t.seats.opp) await this.seatGuest(tx, t, actor);
      else
        requireThat(
          t.spectators || !!seatOf(t, actor),
          409,
          "SEAT_TAKEN",
          "The seat is no longer available.",
        );
      this.touch(t);
      tx.set("tables", t.id, t);
      tx.set("invites", id, { ...i, status: "accepted" });
      return t.id;
    });
    return accept ? this.table(actor, tableId) : null;
  }
  async messages(actor: string, tableId: string): Promise<ChatMessage[]> {
    const reader = requestReader(this.store);
    await this.access.getTable(reader, actor, tableId);
    const docs = await reader.list<MessageDoc>("messages", {
      filters: [{ field: "tableId", op: "==", value: tableId }],
      orderBy: "createdAt",
      direction: "desc",
      limit: 100,
    });
    const result: ChatMessage[] = [];
    for (const m of docs.reverse())
      if (!(await this.access.blocked(reader, actor, m.fromId)))
        result.push({
          id: m.id,
          tableId: m.tableId,
          text: m.text,
          createdAt: m.createdAt,
          from: this.access.publicMember(await this.access.member(reader, m.fromId)),
        });
    return result;
  }
  async sendMessage(
    actor: string,
    tableId: string,
    input: { requestId: string; text: string },
  ): Promise<ChatMessage> {
    const id = `msg_${hash(`${actor}:${tableId}:${requestId(input.requestId)}`).slice(0, 40)}`,
      body = text(input.text, "Message", 1, 240);
    const message = await this.store.transact(async (tx) => {
      const t = await this.access.getTable(tx, actor, tableId);
      requireThat(t.status !== "closed", 409, "TABLE_CLOSED", "This table is closed.");
      const existing = await tx.get<MessageDoc>("messages", id);
      if (existing) {
        requireThat(
          existing.text === body,
          409,
          "IDEMPOTENCY_CONFLICT",
          "That message request has already been used.",
        );
        return existing;
      }
      for (const player of t.memberIds)
        requireThat(
          !(await this.access.blocked(tx, actor, player)),
          403,
          "UNAVAILABLE",
          "Chat is unavailable with a blocked member.",
        );
      await this.access.rate(tx, actor, "chat", 30);
      const m: MessageDoc = { id, tableId, fromId: actor, text: body, createdAt: this.now() };
      tx.set("messages", id, m);
      return m;
    });
    return {
      id: message.id,
      tableId,
      text: message.text,
      createdAt: message.createdAt,
      from: this.access.publicMember(await this.access.member(this.store, actor)),
    };
  }
  async history(actor: string, cursor?: unknown): Promise<MatchHistoryPage> {
    const reader = requestReader(this.store);
    const member = await this.access.active(reader, actor);
    const archive = member.membership.tier !== "free";
    let afterSort;
    if (cursor !== undefined) {
      requireThat(archive, 403, "CLUB_HISTORY_REQUIRED", "Earlier games are included with Club membership.");
      requireThat(typeof cursor === "string" && /^[\w-]{1,250}$/.test(cursor), 400, "INVALID_CURSOR", "Open your latest results to start again.");
      const anchor = await reader.get<RecordDoc>("matchRecords", cursor);
      requireThat(anchor?.memberId === actor, 400, "INVALID_CURSOR", "Open your latest results to start again.");
      afterSort = { id: cursor, value: anchor.completedAt };
    }
    const records = await reader.list<RecordDoc>("matchRecords", {
      filters: [{ field: "memberId", op: "==", value: actor }],
      orderBy: "completedAt",
      direction: "desc",
      afterSort,
      limit: archive ? MATCH_HISTORY_PAGE_SIZE + 1 : MATCH_HISTORY_PAGE_SIZE,
    });
    const page = records.slice(0, MATCH_HISTORY_PAGE_SIZE);
    return {
      history: await Promise.all(page.map(async r => ({
        ...await this.matchRecord(r, reader), ...(r.scorecard ? { scorecard: r.scorecard } : {}),
      }))),
      nextCursor: records.length > page.length ? page[page.length - 1].id : null,
    };
  }
  private async matchRecord(r: RecordDoc, reader: Reader = this.store): Promise<MatchRecord> {
    return {
      id: r.id,
      tableId: r.tableId,
      gameNo: r.gameNo,
      opponent: this.access.publicMember(await this.access.member(reader, r.opponentId)),
      you: r.you,
      them: r.them,
      won: r.won,
      skunk: r.skunk,
      reason: r.reason,
      completedAt: r.completedAt,
      matchType: r.matchType ?? "casual",
    };
  }
  async report(actor: string, input: { memberId: string; tableId?: string; reason: string }) {
    const id = `r_${randomUUID()}`;
    await this.store.transact(async (tx) => {
      await this.access.active(tx, actor);
      await this.access.member(tx, input.memberId);
      requireThat(actor !== input.memberId, 400, "INVALID_INPUT", "Choose another member.");
      if (input.tableId) await this.access.getTable(tx, actor, input.tableId);
      await this.access.rate(tx, actor, "report", 5);
      tx.set("reports", id, {
        id,
        fromId: actor,
        memberId: input.memberId,
        tableId: input.tableId ?? null,
        reason: text(input.reason, "Reason", 5, 1000),
        status: "open",
        createdAt: this.now(),
      });
    });
    return { id };
  }
}
