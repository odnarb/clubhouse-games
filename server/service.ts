import { ClubAccess, defaultSettings, unratedSkill } from "./access";
import { ClubCoaching, casualDiscardRecord, coachDecisionId, coachPosition } from "./coaching";
import { creationFingerprints, hash, pairId } from "./ids";
import { clockSettings, createTableDeck, freshGame, makeTable, seatOf, seats, tournamentRules, validateLegacyAutoGo } from "./table-setup";
import { ClubTournaments } from "./tournaments";
import { needsHeartbeat, observeSeat, seatRecovery, type TablePresence } from "./seat-presence";
import { clubActivity } from "./club-activity";
import { currentInviteId, setCurrentInvite } from "./table-invitations";
import { personalScorecard } from "../src/game/scorecard";
import { reviewedShowSteps, settleShowForReview } from "../src/game/score-review";
import { matchPreviewCards } from "../src/game/match-preview";
import { MATCH_HISTORY_PAGE_SIZE } from "../shared/protocol";
import { DEFAULT_TURN_CLOCK } from "../shared/turn-clock";
import { nextTurnDeadlines, turnDecisionKey } from "../shared/turn-deadlines";
import { canUseFelt, isStudyRoom, isTableFelt } from "../shared/table-styles";
import { randomInt, randomUUID } from "node:crypto";
import { cardValueFits, forcedGoAction, gameReducer, other, resolveForcedGo, scoreOf, type GameState, type Player } from "../src/game/engine";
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
  TableRulesInput,
  SocialSnapshot,
  TournamentAssignments,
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
import { retainedHand } from "./retained-hand";
import { hasChosenHandle, memberFullName, memberName } from "./member-name";
import { availableFinish, careerLevel, creditHand, GAME_XP, isBoardFinish, matchCareerReceipt, newlyCountedHands, recordMatchHand } from "../shared/career";
import { memberCareer } from "./career";

function normalizeHandle(value: unknown): string {
  requireThat(typeof value === "string" && /^[a-z0-9_]{3,20}$/i.test(value.trim()), 400, "INVALID_HANDLE",
    "Use 3–20 letters, numbers or underscores for your handle.");
  return value.trim().toLowerCase();
}

const emptyStats = () => ({ played: 0, won: 0, lost: 0, skunks: 0 });

function waitingBetweenCounts(game: GameState) {
  return game.phase === "show" && game.show !== null && game.show.index < 2 && !game.pendingCount;
}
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
    return (await this.provisionAccount(identity)).id;
  }
  async provisionAccount(identity: Identity) {
    const id = this.memberId(identity.subject),
      at = this.now();
    return this.store.transact(async (tx) => {
      const existing = await tx.get<MemberDoc>("members", id);
      if (existing) {
        requireThat(!existing.erasedAt, 410, "ACCOUNT_DELETED", "This local account has been closed. Choose a different test name to start again.");
        requireThat(
          existing.authSubject === identity.subject,
          403,
          "IDENTITY_CONFLICT",
          "Cannot use this membership.",
        );
        // Old releases generated a random alternate only if somebody already held this
        // member's normal default. A deliberately chosen handle can have the same shape.
        const checkAlternate = existing.handleChosen === undefined && /^p_[0-9a-f]{18}$/.test(existing.handle);
        if (checkAlternate) {
          const reservation = await tx.get<{ memberId: string }>("handles", `player_${id.slice(2, 14)}`);
          existing.handleChosen = !reservation || reservation.memberId === id;
        }
        const migrateName = existing.fullName === undefined && (existing.authSubject.startsWith("dev:") || Boolean(identity.name));
        if (migrateName) {
          existing.fullName = memberFullName(existing, identity.name);
          existing.displayName = memberName(existing);
        }
        const migrateCareer = existing.careerXp === undefined || existing.bestHand === undefined;
        if (migrateCareer) Object.assign(existing, await memberCareer(tx, existing));
        if (checkAlternate || migrateName || migrateCareer || Date.parse(at) - Date.parse(existing.lastSeenAt) > 30000)
          tx.set("members", id, { ...existing, lastSeenAt: at });
        return { id, needsHandle: !hasChosenHandle(existing) };
      }
      const member: MemberDoc = {
        id,
        careerXp: 0,
        bestHand: null,
        authSubject: identity.subject,
        displayName: "Club member",
        fullName: "",
        handle: "",
        handleChosen: false,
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
      return { id, needsHandle: true };
    });
  }
  async handleAvailability(actor: string, handle: unknown) {
    const normalized = normalizeHandle(handle);
    await this.access.active(this.store, actor);
    const reservation = await this.store.get<{ memberId: string }>("handles", normalized);
    return { available: !reservation || reservation.memberId === actor };
  }
  async me(id: string): Promise<Me> {
    const m = await this.access.active(this.store, id);
    const { careerXp, bestHand } = await memberCareer(this.store, m);
    const blockedMembers = await Promise.all(
      m.blockedMemberIds.map(async (blockedId) =>
        this.access.publicMember(await this.access.member(this.store, blockedId)),
      ),
    );
    return {
      member: this.access.publicMember({ ...m, careerXp }),
      careerXp,
      bestHand,
      fullName: memberFullName(m),
      needsHandle: !hasChosenHandle(m),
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
      const name = input.fullName !== undefined ? input.fullName : input.displayName;
      if (name !== undefined && (input.fullName !== undefined || name !== memberName(m)))
        m.fullName = text(name, "Full name", 0, 32);
      if (input.bio !== undefined) m.bio = text(input.bio, "Bio", 0, 160);
      if (input.handle !== undefined) {
        const next = normalizeHandle(input.handle);
        const owner = await tx.get<{ memberId: string }>("handles", next);
        requireThat(
          !owner || owner.memberId === id,
          409,
          "HANDLE_TAKEN",
          "That handle is already in use.",
        );
        if (m.handle && m.handle !== next) {
          const previous = await tx.get<{ memberId: string }>("handles", m.handle);
          if (previous?.memberId === id) tx.delete("handles", m.handle);
        }
        tx.set("handles", next, { memberId: id });
        m.handle = next;
        m.handleChosen = true;
      }
      if (m.fullName !== undefined) m.displayName = memberName(m);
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
        if (settings.boardFinish !== undefined) {
          requireThat(isBoardFinish(settings.boardFinish), 400, "INVALID_INPUT", "Unknown board finish.");
          Object.assign(m, await memberCareer(tx, m));
          requireThat(availableFinish(settings.boardFinish, m.careerXp) === settings.boardFinish,
            403, "BOARD_LEVEL_REQUIRED", "Reach this board’s level to equip it.");
          m.settings.boardFinish = settings.boardFinish;
        }
        if (settings.felt !== undefined) {
          requireThat(isTableFelt(settings.felt), 400, "INVALID_INPUT", "Unknown felt.");
          requireThat(canUseFelt(m.membership.tier, settings.felt), 403, "CLUB_STYLE_REQUIRED",
            isStudyRoom(settings.felt) ? "This room is included with Club Pro." : "This table style is included with Club membership.");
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
          m.membership.status === "active" && hasChosenHandle(m) &&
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
      recentMatches.push(await this.matchRecord(record, reader, actor === id));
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
    const member = { ...this.access.publicMember(target), level: careerLevel((await memberCareer(reader, target)).careerXp) };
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
      offerId: i.offerId ?? i.createdAt,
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
      direction: "desc",
      limit: 200,
    })) {
      const table = await reader.get<TableDoc>("tables", invite.tableId);
      if (
        invite.status === "pending" &&
        invite.expiresAt > this.now() &&
        table &&
        table.status !== "closed" &&
        !table.memberIds.includes(actor) &&
        ((table.status === "waiting" && !table.seats.opp) || (table.status === "playing" && table.spectators)) &&
        (await currentInviteId(reader, invite.fromId, actor)) === invite.id &&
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
      quickMatch: !!table.quickMatch,
      turnClock: table.turnClock ?? DEFAULT_TURN_CLOCK,
      autoGo: true,
      ...(table.rules && { rules: table.rules }),
    };
  }
  async table(actor: string, id: string, watchOnly = false, atTable = false): Promise<TableSnapshot> {
    let reader = requestReader(this.store);
    let t = await this.access.getTable(reader, actor, id);
    if (t.status === "playing" && t.game && (forcedGoAction(t.game) || waitingBetweenCounts(t.game))) {
      // Resume old games paused for Go or between show steps, including concurrent reconnects.
      t = await this.store.transact(async tx => {
        const current = await this.access.getTable(tx, actor, id);
        if (current.status === "playing" && current.game) {
          const next = resolveForcedGo(current.game);
          if (next !== current.game || waitingBetweenCounts(next))
            await this.finishMove(tx, current, next, current.acknowledged);
        }
        return current;
      });
      reader = requestReader(this.store); // Scoring can change player levels and settle the match.
    }
    if (watchOnly) requireThat(t.spectators && t.status !== "closed", 403, "WATCH_UNAVAILABLE", "This table is closed to spectators.");
    const seat = watchOnly ? null : seatOf(t, actor),
      game = t.game,
      pending = t.status === "playing" ? game?.pendingCount : null;
    const countTurn = pending && (pending.stage === "declare" ? pending.owner : other(pending.owner));
    const availableActions: TableSnapshot["availableActions"] = [];
    let legalCardIds: string[] = [];
    if (seat) {
      if (t.status !== "closed") availableActions.push("leave");
      if (this.pingDecision(t, seat) && !(await this.access.blocked(reader, actor, t.seats[other(seat)]!)))
        availableActions.push("ping");
      if (game?.phase === "discard" && !game.discarded[seat]) {
        availableActions.push("discard");
        legalCardIds = game.hands[seat].map((c) => c.id);
      }
      if (pending) {
        if (countTurn === seat)
          availableActions.push(pending.stage === "declare" ? "declare-count" : "claim-muggins");
      } else if (game?.phase === "pegging" && !game.peg.done && game.peg.turn === seat) {
        legalCardIds = game.peg.remaining[seat]
          .filter((c) => cardValueFits(c, game.peg.count))
          .map((c) => c.id);
        if (legalCardIds.length) availableActions.push("play");
      }
      if (!pending && game?.phase === "show" && game.show?.index === 2 && !t.acknowledged.includes(seat))
        availableActions.push("continue");
      if (t.status === "finished" && !t.tournamentId && !t.rematchRequested.includes(seat)) {
        const opponent = t.seats[other(seat)];
        if (opponent && (await this.access.member(reader, opponent)).membership.status === "active")
          availableActions.push("rematch");
      }
    } else if (!watchOnly && t.status === "waiting" && !t.seats.opp) availableActions.push("join");
    const ownHand =
      !seat || !game ? [] : game.phase === "pegging" ? game.peg.remaining[seat] : game.hands[seat];
    const step = game?.show?.steps[game.show.index];
    const summary = await this.summary(t, reader);
    let recovery: TableSnapshot["recovery"] = null;
    if (t.status === "playing" && seat) {
      const now = Date.parse(this.now());
      let presence = await reader.get<TablePresence>("tablePresence", id);
      if (atTable && needsHeartbeat(presence, t.gameNo, seat, now)) {
        presence = await this.store.transact(async tx => {
          const current = await tx.get<TableDoc>("tables", id);
          if (current?.status !== "playing" || current.gameNo !== t.gameNo || current.seats[seat] !== actor) return null;
          return observeSeat(tx, current, seat, Date.parse(this.now()));
        });
      }
      recovery = seatRecovery(presence, t.gameNo, !!t.tournamentId, Date.parse(this.now()));
      if (recovery?.absent === seat) recovery = null;
    }
    let pendingInviteeIds: string[] | undefined;
    if (seat && t.hostId === actor && t.status === "waiting" && t.invitedMemberIds.length) {
      const offered = await reader.list<InviteDoc>("invites", { filters: [
        { field: "tableId", op: "==", value: id }, { field: "status", op: "==", value: "pending" },
      ] });
      const current = await Promise.all(offered.filter(i => i.expiresAt > this.now() && t.invitedMemberIds.includes(i.toId))
        .map(async i => await currentInviteId(reader, actor, i.toId) === i.id ? i.toId : null));
      pendingInviteeIds = current.filter((id): id is string => id !== null);
    }
    const matchCareer = t.status === "finished" ? matchCareerReceipt(game, seat, t.endReason) : null;
    return {
      ...summary,
      ...(matchCareer && { matchCareer }),
      ...(pendingInviteeIds && { pendingInviteeIds }),
      ...(recovery && { recovery }),
      ...(seat && availableActions.includes("ping") && t.nextPingAt?.[seat] && { nextPingAt: t.nextPingAt[seat] }),
      ...(seat && t.lastPing && t.lastPing.to === seat && t.lastPing.gameNo === t.gameNo &&
        this.pingDecision(t, other(seat)) === t.lastPing.decision &&
        Date.parse(this.now()) - Date.parse(t.lastPing.sentAt) < 60_000 &&
        !(await this.access.blocked(reader, actor, t.seats[other(seat)]!)) && {
          lastPing: { id: t.lastPing.id, from: t.lastPing.from, to: seat, sentAt: t.lastPing.sentAt },
        }),
      turnDeadlines: t.turnDeadlines ?? {},
      clockProposal: seat ? t.clockProposal ?? null : null,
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
            turn: countTurn ?? (game.phase === "pegging" ? game.peg.turn : null),
            pendingCount: pending
              ? { owner: pending.owner, stage: pending.stage, source: pending.source, declared: pending.declared }
              : null,
            lastCount: game.lastCount ?? null,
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
              game.show && step && (game.phase === "show" || game.phase === "game-over")
                ? { index: game.show.index, step: { ...step, score: game.pendingCount ? null : step.score }, review: reviewedShowSteps(game) }
                : null,
            events: game.events.slice(-12).map(event => {
              if (event.kind === "info" && event.label.includes(". Low card: ") &&
                seats.some(seat => game.names[seat] !== summary.players[seat]?.displayName)) {
                // Earlier games can contain names copied from a sign-in provider in the opening cut.
                return { ...event, label: `Opening cut: ${summary.players[event.player]?.displayName ?? "Dealer"} deals.` };
              }
              return event;
            }),
          }
        : null,
    };
  }
  async tournamentSeats(actor: string): Promise<TournamentAssignments> {
    await this.access.active(this.store, actor);
    const assignments: TournamentAssignments = { seats: [], hasActiveRegistration: false };
    let afterId: string | undefined;
    for (;;) {
      const page = await this.store.list<TournamentDoc>("tournaments", {
        filters: [
          { field: "entrantIds", op: "array-contains", value: actor },
          { field: "status", op: "in", value: ["registering", "running"] },
        ],
        limit: 100,
        afterId,
      });
      for (const event of page) {
        assignments.hasActiveRegistration = true;
        for (const round of event.rounds) {
          const match = round.matches.find(match => !match.winnerId && match.playerIds.includes(actor));
          if (match) assignments.seats.push({ tournamentId: event.id, tableId: match.tableId });
        }
      }
      if (page.length < 100) return assignments;
      afterId = page[page.length - 1].id;
    }
  }
  activity(actor: string, input: { background?: unknown; club?: unknown; since?: unknown }) {
    return clubActivity(this.store, this.access, actor, this.now(), input, () => this.social(actor));
  }
  async tables(actor: string, view: string) {
    const reader = requestReader(this.store);
    await this.access.active(reader, actor);
    const filters: Filter[] = [
      { field: "status", op: "in", value: view === "mine" ? ["waiting", "playing"] : ["waiting", "playing", "finished"] },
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
    const invitee = input.inviteeId === undefined ? null : validateId(input.inviteeId);
    if (invitee) requireThat(creationRequest, 400, "INVALID_INPUT", "A request ID is required to open a table with an invitation.");
    const id = creationRequest
      ? `t_${hash(`table:${actor}:${creationRequest}`).slice(0, 40)}`
      : `t_${randomUUID()}`;
    await this.store.transact(async (tx) => {
      const me = await this.access.active(tx, actor);
      const table = makeTable(id, me, input, this.now());
      if (creationRequest) {
        const existing = await tx.get<TableDoc>("tables", id);
        const fingerprints = creationFingerprints({
          name: input.name?.trim() || null,
          target: table.target,
          visibility: table.visibility,
          spectators: table.spectators,
          ...(invitee && { inviteeId: invitee }),
          ...(table.turnClock && (table.turnClock.seconds !== DEFAULT_TURN_CLOCK.seconds || table.turnClock.bell !== DEFAULT_TURN_CLOCK.bell) && { turnClock: table.turnClock }),
          ...(table.rules && { rules: table.rules }),
        });
        if (existing) {
          requireThat(
            existing.hostId === actor && !!existing.creationFingerprint && fingerprints.includes(existing.creationFingerprint),
            409,
            "IDEMPOTENCY_CONFLICT",
            "That creation request has already been used with different table options.",
          );
          return;
        }
        table.creationFingerprint = fingerprints[0];
      }
      await this.access.rate(tx, actor, "create", 10);
      const active = await this.activeSeats(tx, actor);
      if (invitee) {
        table.directInviteeId = invitee;
        await this.writeTableInvite(tx, actor, table, invitee);
      }
      // The invite can retire a previous reserved table in this transaction.
      // Firestore queries see the original documents; direct reads see staged closures.
      let roomAvailable = active.length < 10;
      if (!roomAvailable && invitee) {
        for (const seat of active.filter(seat => seat.status === "waiting" && seat.directInviteeId === invitee)) {
          if ((await tx.get<TableDoc>("tables", seat.id))?.status === "closed") {
            roomAvailable = true;
            break;
          }
        }
      }
      requireThat(
        roomAvailable,
        409,
        "TABLE_LIMIT",
        "Finish or leave another table first.",
      );
      if (!invitee) tx.set("tables", id, table);
    });
    return this.table(actor, id);
  }
  private activeSeats(reader: Reader, actor: string) {
    return reader.list<TableDoc>("tables", {
      filters: [
        { field: "memberIds", op: "array-contains", value: actor },
        { field: "status", op: "in", value: ["waiting", "playing"] },
      ],
      orderBy: "updatedAt",
      direction: "desc",
      limit: 10,
    });
  }
  async quickMatch(actor: string, input: Pick<MutationRequest, "requestId">) {
    const receipt = hash(`quick:${actor}:${requestId(input.requestId)}`);
    const id = await this.store.transact(async tx => {
      const me = await this.access.active(tx, actor);
      const prior = await tx.get<{ tableId: string }>("quickMatchRequests", receipt);
      if (prior) return prior.tableId;
      // Two empty searches must not both open a waiting seat. Serialize that read/choose/write in Firestore.
      await tx.get("matchmaking", "public-121");
      const active = await this.activeSeats(tx, actor);
      let table = active.find(t => t.quickMatch);
      await this.access.rate(tx, actor, "quickMatch", 20);
      if (!table) {
        requireThat(active.length < 10, 409, "TABLE_LIMIT", "Finish or leave another table first.");
        const [available] = await visibleRecent<TableDoc>(tx, "tables", [
          { field: "quickMatch", op: "==", value: true }, { field: "status", op: "==", value: "waiting" },
        ], 1, async candidate => {
          if (candidate.hostId === actor || candidate.seats.opp || candidate.visibility !== "public" || candidate.tournamentId) return false;
          const host = await this.access.member(tx, candidate.hostId);
          return host.membership.status === "active" && !host.blockedMemberIds.includes(actor) && !me.blockedMemberIds.includes(host.id);
        }, "asc");
        if (available) {
          table = available;
          await this.seatGuest(tx, table, actor);
          this.touch(table);
        } else {
          table = makeTable(`t_${randomUUID()}`, me,
            { name: "Quick match", visibility: "public", target: 121, spectators: true }, this.now());
          table.quickMatch = true;
        }
        tx.set("tables", table.id, table);
        tx.set("matchmaking", "public-121", { lastTableId: table.id });
      }
      tx.set("quickMatchRequests", receipt, { id: receipt, actorId: actor, tableId: table.id });
      return table.id;
    });
    return this.table(actor, id);
  }
  async setRules(actor: string, id: string, input: TableRulesInput) {
    validateLegacyAutoGo(input.autoGo);
    const rules = input.rules === null ? null : tournamentRules(input.rules);
    requireThat(Number.isSafeInteger(input.revision), 400, "INVALID_INPUT", "A table revision is required.");
    await this.store.transact(async tx => {
      const t = await this.access.getTable(tx, actor, id);
      requireThat(t.hostId === actor, 403, "HOST_ONLY", "Only the table host can change these rules.");
      if (this.dedupe(t, actor, input, { type: "set-rules", autoGo: true, rules }, { type: "set-rules", autoGo: false, rules })) return;
      requireThat(t.status === "waiting" && !t.quickMatch && !t.tournamentId, 409, "RULES_LOCKED", "Choose the rules before both players sit down.");
      t.autoGo = true;
      if (rules) t.rules = rules;
      else delete t.rules;
      this.touch(t);
      tx.set("tables", id, t);
    });
    return this.table(actor, id);
  }
  async setClock(actor: string, id: string, input: MutationRequest & { settings: unknown }) {
    const settings = clockSettings(input.settings);
    await this.store.transact(async tx => {
      const t = await this.access.getTable(tx, actor, id), seat = seatOf(t, actor);
      requireThat(seat, 403, "NOT_SEATED", "Only seated players can change the table timer.");
      if (this.dedupe(t, actor, input, { type: "set-clock", settings })) return;
      requireThat(!t.tournamentId && (t.status === "waiting" || t.status === "playing"), 409, "CLOCK_UNAVAILABLE", "The timer cannot be changed at this table.");
      if (t.quickMatch) {
        requireThat(t.status === "playing" && t.seats.opp, 409, "NEED_OPPONENT", "Both players must be seated to agree on a timer.");
        requireThat(!t.clockProposal, 409, "PROPOSAL_PENDING", "Resolve the current timer proposal first.");
        t.clockProposal = { id: randomUUID(), by: seat, settings };
      } else {
        requireThat(t.hostId === actor, 403, "HOST_ONLY", "Only the table creator can set the timer.");
        const changed = settings.seconds !== (t.turnClock ?? DEFAULT_TURN_CLOCK).seconds;
        t.turnClock = settings;
        if (changed) this.startTurnClock(t, t.game);
      }
      this.touch(t);
      tx.set("tables", id, t);
    });
    return this.table(actor, id);
  }
  async respondClock(actor: string, id: string, input: MutationRequest & { proposalId: string; accept: boolean }) {
    const proposalId = requestId(input.proposalId), accept = bool(input.accept, "Consent");
    await this.store.transact(async tx => {
      const t = await this.access.getTable(tx, actor, id), seat = seatOf(t, actor);
      requireThat(seat, 403, "NOT_SEATED", "Only seated players can respond to a timer proposal.");
      // The offer's identity stays valid while cards are being played. It cannot approve a later offer.
      if (this.dedupe(t, actor, { requestId: input.requestId }, { type: "vote-clock", proposalId, accept })) return;
      const proposal = t.clockProposal;
      requireThat(t.quickMatch && !t.tournamentId && t.status === "playing" && proposal?.id === proposalId,
        409, "PROPOSAL_EXPIRED", "That timer proposal is no longer open.");
      requireThat(!accept || seat !== proposal.by, 403, "OPPONENT_ONLY", "Your opponent must accept your proposal.");
      if (accept) {
        const changed = proposal.settings.seconds !== (t.turnClock ?? DEFAULT_TURN_CLOCK).seconds;
        t.turnClock = proposal.settings;
        if (changed) this.startTurnClock(t, t.game);
      }
      delete t.clockProposal;
      this.touch(t);
      tx.set("tables", id, t);
    });
    return this.table(actor, id);
  }
  private pingDecision(t: TableDoc, sender: Player) {
    const recipient = other(sender);
    if (t.status !== "playing" || !t.game || !t.seats[recipient] ||
        turnDecisionKey(t.game, sender, t.acknowledged)) return null;
    return turnDecisionKey(t.game, recipient, t.acknowledged);
  }
  async ping(actor: string, id: string, input: MutationRequest) {
    return this.store.transact(async tx => {
      const t = await this.access.getTable(tx, actor, id);
      const seat = seatOf(t, actor);
      requireThat(seat, 403, "SEAT_REQUIRED", "Only seated players can send a reminder.");
      const key = requestId(input.requestId);
      if (this.dedupe(t, actor, input, { type: "ping" })) return { nextAllowedAt: t.processed[key].nextPingAt! };
      const decision = this.pingDecision(t, seat);
      requireThat(decision, 409, "TURN_CHANGED", "Your opponent is no longer waiting to play.");
      const to = other(seat);
      await this.access.active(tx, t.seats[to]!);
      requireThat(!(await this.access.blocked(tx, actor, t.seats[to]!)), 403, "PING_UNAVAILABLE", "Reminders are unavailable.");
      const sentAt = this.now();
      requireThat(!t.nextPingAt?.[seat] || t.nextPingAt[seat]! <= sentAt, 429, "PING_COOLDOWN", "Please wait a minute between reminders.");
      const nextAllowedAt = new Date(Date.parse(sentAt) + 60_000).toISOString();
      t.lastPing = { id: key, from: seat, to, sentAt, gameNo: t.gameNo, decision };
      t.nextPingAt = { ...t.nextPingAt, [seat]: nextAllowedAt };
      t.processed[key].nextPingAt = nextAllowedAt;
      // A reminder must not invalidate a simultaneous card play or reset the turn clock.
      tx.set("tables", t.id, t);
      return { nextAllowedAt };
    });
  }
  private dedupe(t: TableDoc, actor: string, input: MutationRequest, operation: unknown, legacyOperation?: unknown): boolean {
    const id = requestId(input.requestId),
      fingerprint = hash(JSON.stringify(operation)),
      previous = t.processed[id];
    if (previous) {
      requireThat(
        previous.actorId === actor && (previous.fingerprint === fingerprint ||
          (legacyOperation !== undefined && previous.fingerprint === hash(JSON.stringify(legacyOperation)))),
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
    if (t.status !== "playing" || t.game?.winner) {
      delete t.turnDeadlines;
      delete t.clockProposal;
    }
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
    table.autoGo = true;
    table.game = freshGame(table, { you: memberName(host), opp: memberName(guest) });
    this.startTurnClock(table);
  }
  private startTurnClock(t: TableDoc, previous: TableDoc["game"] = null) {
    t.turnDeadlines = nextTurnDeadlines(previous, t.game, undefined, t.turnClock?.seconds ?? 0, Date.parse(this.now()), [], t.acknowledged);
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
      // Both seats can tap Ready from the same snapshot. Only the partner's readiness
      // mutation may have intervened; an old hand's consent can never start a new deal.
      const concurrentReady = input.action.type === "continue" && input.revision === t.readyFromRevision &&
        t.revision === input.revision + 1 && t.acknowledged.includes(other(seat));
      if (this.dedupe(t, actor, concurrentReady ? { ...input, revision: t.revision } : input, input.action)) return;
      requireThat(t.status === "playing" && t.game, 409, "NOT_PLAYING", "This game is not active.");
      await this.access.rate(tx, actor, "move", 120);
      const g = t.game,
        a = input.action as TableAction;
      const priorAcknowledged = [...t.acknowledged];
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
      else if (a.type === "declare-count" || a.type === "claim-muggins") {
        requireThat(
          Number.isSafeInteger(a.points) && a.points >= 0 && a.points <= 29,
          400,
          "INVALID_MOVE",
          "Enter a whole number from 0 to 29.",
        );
        next = gameReducer(g, { type: a.type, player: seat, points: a.points });
      } else if (a.type === "continue") {
        requireThat(
          g.phase === "show" && g.show?.index === 2 && !g.pendingCount && !t.acknowledged.includes(seat),
          409,
          "INVALID_MOVE",
          "There is no hand waiting for your review.",
        );
        t.acknowledged.push(seat);
        if (t.acknowledged.length === 2) {
          next = gameReducer(g, { type: "next-hand", deck: createTableDeck(t, g) });
          t.acknowledged = [];
          delete t.readyFromRevision;
        } else t.readyFromRevision = t.revision;
      } else throw new ApiFailure(400, "INVALID_MOVE", "Unknown game action.");
      requireThat(
        next !== g || a.type === "continue",
        409,
        "INVALID_MOVE",
        "That move is not legal at this point.",
      );
      if (!t.tournamentId && !t.rules && (t.matchType ?? "casual") === "casual" &&
          (a.type === "discard" || a.type === "play" || a.type === "go")) {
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
      await observeSeat(tx, t, seat, Date.parse(this.now()));
      await this.finishMove(tx, t, next, priorAcknowledged);
    });
    return this.table(actor, id);
  }
  private async finishMove(tx: Transaction, table: TableDoc, next: GameState, priorAcknowledged: Player[]) {
    if (next.phase === "cut")
      next = gameReducer(next, { type: "cut", index: randomInt(next.deck.length) });
    if (next.phase === "pegging" && next.peg.done && !next.pendingCount)
      next = gameReducer(next, { type: "start-show" });
    const settled = settleShowForReview(next);
    if (settled !== next) {
      table.acknowledged = [];
      delete table.readyFromRevision;
      next = settled;
    }
    for (const shown of table.game ? newlyCountedHands(table.game, next) : []) {
      const owner = await this.access.member(tx, table.seats[shown.owner]!);
      const progress = creditHand(await memberCareer(tx, owner), shown.hand);
      recordMatchHand(next, shown.owner, shown.hand);
      if (progress.careerXp !== owner.careerXp || progress.bestHand !== owner.bestHand)
        tx.set("members", owner.id, { ...owner, ...progress });
    }
    table.turnDeadlines = nextTurnDeadlines(table.game, next, table.turnDeadlines,
      table.turnClock?.seconds ?? 0, Date.parse(this.now()), priorAcknowledged, table.acknowledged);
    table.autoGo = true;
    table.game = next;
    table.game.autoGo = true;
    this.touch(table);
    if (next.winner) {
      table.status = "finished";
      table.endReason = "completed";
      await this.settle(tx, table);
    }
    tx.set("tables", table.id, table);
  }
  async leave(actor: string, id: string, input: MutationRequest) {
    await this.store.transact(async (tx) => {
      const t = await this.access.getTable(tx, actor, id),
        seat = seatOf(t, actor);
      requireThat(seat, 403, "NOT_SEATED", "You are not seated at this table.");
      if (this.dedupe(t, actor, input, { type: "leave" })) return;
      if (t.status === "waiting") t.status = "closed";
      if (t.seats.you === actor && (t.status === "closed" || t.status === "playing")) {
        for (const recipient of t.invitedMemberIds) {
          const invitation = await tx.get<InviteDoc>("invites", t.id + "_" + recipient);
          if (invitation?.status === "pending") tx.set("invites", invitation.id, { ...invitation, status: "expired" });
        }
      }
      if (t.status === "playing" && t.game) await this.finishEarly(tx, t, seat, "forfeit");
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
        t.game = freshGame(t, { you: memberName(a), opp: memberName(b) });
        t.gameNo++;
        t.status = "playing";
        t.endReason = null;
        t.rematchRequested = [];
        t.acknowledged = [];
        delete t.readyFromRevision;
        this.startTurnClock(t);
      }
      this.touch(t);
      tx.set("tables", id, t);
    });
    return this.table(actor, id);
  }
  private async finishEarly(tx: Transaction, table: TableDoc, losingSeat: Player, reason: "forfeit" | "disconnect") {
    const game = table.game!;
    if (game.pendingCount) {
      game.pendingCount = null;
      game.show = null;
    }
    game.phase = "game-over";
    game.winner = other(losingSeat);
    table.status = "finished";
    table.endReason = reason;
    await this.settle(tx, table);
  }
  async resolveAbsence(actor: string, id: string, input: { requestId: string; absent: Player; deadline: number }) {
    const { absent, deadline } = input;
    requireThat(seats.includes(absent) && Number.isSafeInteger(deadline),
      400, "INVALID_INPUT", "Refresh the match to check the reconnect period.");
    await this.store.transact(async tx => {
      await this.access.active(tx, actor);
      const table = await tx.get<TableDoc>("tables", validateId(id));
      if (!table?.tournamentId) throw notFound();
      const event = await this.access.getTournament(tx, actor, table.tournamentId);
      requireThat(actor === event.hostId || actor === table.seats[other(absent)],
        403, "NOT_AUTHORIZED", "Only the waiting opponent or tournament host can resolve this seat.");
      if (this.dedupe(table, actor, { requestId: input.requestId }, { type: "resolve-absence", absent, deadline })) return;
      const record = await tx.get<TablePresence>("tablePresence", id);
      const recovery = seatRecovery(record, table.gameNo, true, Date.parse(this.now()));
      requireThat(event.status === "running" && table.status === "playing" && table.game &&
        recovery?.canResolve && recovery.absent === absent && recovery.deadline === deadline,
        409, "SEAT_RECOVERED", "The seat changed or the reconnect period is still open.");
      await this.finishEarly(tx, table, absent, "disconnect");
      this.touch(table);
      tx.set("tables", table.id, table);
    });
    return { resolved: true };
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
      const progress = await memberCareer(tx, member);
      member.careerXp = progress.careerXp + (t.endReason === "completed" ? GAME_XP : 0);
      member.bestHand = progress.bestHand;
      member.stats = {
        played: member.stats.played + 1,
        won: member.stats.won + (won ? 1 : 0),
        lost: member.stats.lost + (won ? 0 : 1),
        skunks: member.stats.skunks + (skunk ? 1 : 0),
      };
      const id = `${t.id}_${t.gameNo}_${memberId}`;
      const record: RecordDoc = {
        casualForReview: !t.rules && !t.tournamentId && (t.matchType ?? "casual") === "casual",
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
    tx.delete("tablePresence", t.id);
    if (t.tournamentId) await this.tournaments.advance(tx, t);
  }

  async invite(actor: string, tableId: string, otherId: string, sendId?: string): Promise<TableInvite> {
    validateId(otherId);
    const invite = await this.store.transact(async (tx) => {
      const t = await this.access.getTable(tx, actor, tableId);
      if (sendId !== undefined && this.dedupe(t, actor, { requestId: sendId }, { type: "invite", otherId })) {
        const original = await tx.get<InviteDoc>("invites", tableId + "_" + otherId);
        requireThat(original && (await currentInviteId(tx, actor, otherId)) === original.id,
          409, "INVITE_REPLACED", "A newer invitation replaced this one.");
        return original;
      }
      return this.writeTableInvite(tx, actor, t, otherId);
    });
    return this.publicInvite(invite);
  }

  private async writeTableInvite(tx: Transaction, actor: string, table: TableDoc, otherId: string): Promise<InviteDoc> {
    requireThat(table.hostId === actor && table.status !== "closed" && !table.tournamentId,
      403, "FORBIDDEN", "Only this table’s host can invite members.");
    await this.access.active(tx, otherId);
    requireThat(actor !== otherId && !table.memberIds.includes(otherId), 400, "INVALID_INPUT", "That member is already at the table.");
    requireThat(!(await this.access.blocked(tx, actor, otherId)), 403, "UNAVAILABLE", "This member is unavailable.");
    requireThat(table.status === "waiting" || (table.status === "playing" && table.spectators),
      409, "NO_SEAT", "This table has no seats available.");
    const id = table.id + "_" + otherId;
    const previousId = await currentInviteId(tx, actor, otherId);
    const previous = previousId ? await tx.get<InviteDoc>("invites", previousId) : null;
    const now = this.now();
    if (previous?.id === id && previous.status === "pending" && previous.expiresAt > now) {
      tx.set("tables", table.id, table); // Retain this caller's request receipt.
      return previous;
    }
    await this.access.rate(tx, actor, "invite", 30);
    if (previous && previous.id !== id && previous.status !== "accepted") {
      if (previous.status === "pending") tx.set("invites", previous.id, { ...previous, status: "expired" });
      const old = await tx.get<TableDoc>("tables", previous.tableId);
      if (old) {
        const invited = old.invitedMemberIds.filter(memberId => memberId !== otherId);
        const close = old.directInviteeId === otherId && old.status === "waiting" && !invited.length;
        if (close || invited.length !== old.invitedMemberIds.length) {
          old.invitedMemberIds = invited;
          if (close) old.status = "closed";
          this.touch(old);
          tx.set("tables", old.id, old);
        }
      }
    }
    const invite: InviteDoc = { id, offerId: randomUUID(), tableId: table.id, fromId: actor, toId: otherId,
      status: "pending", createdAt: now, expiresAt: new Date(Date.parse(now) + 86400000).toISOString() };
    table.invitedMemberIds = [...new Set([...table.invitedMemberIds, otherId])];
    requireThat(table.invitedMemberIds.length <= 50, 409, "INVITE_LIMIT", "This table has too many invitations.");
    this.touch(table);
    tx.set("tables", table.id, table);
    tx.set("invites", id, invite);
    setCurrentInvite(tx, invite);
    return invite;
  }
  async respondInvite(actor: string, id: string, accept: boolean, offerId?: string): Promise<TableSnapshot | null> {
    const tableId = await this.store.transact(async (tx) => {
      await this.access.active(tx, actor);
      const i = await tx.get<InviteDoc>("invites", validateId(id));
      if (!i) throw notFound();
      requireThat(i.toId === actor, 403, "FORBIDDEN", "Only the recipient can respond.");
      if ((offerId !== undefined && offerId !== (i.offerId ?? i.createdAt)) || (await currentInviteId(tx, i.fromId, actor)) !== i.id) {
        requireThat(!accept, 409, "INVITE_REPLACED", "This invitation was replaced. Open the newest one in your inbox.");
        return i.tableId;
      }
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
          (t.status === "playing" && t.spectators) || !!seatOf(t, actor),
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
      requireThat(t.status !== "playing" || (!t.tournamentId && !t.rules) || !!seatOf(t, actor),
        403, "SPECTATOR_CHAT_READ_ONLY", "You can read tournament chat while the match is in play.");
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
        ...await this.matchRecord(r, reader, true),
        // Older clients display the points inline. Full card histories load only on demand.
        ...(r.scorecard && { scorecard: r.scorecard.map(({ number, dealer, you, opp }) => ({ number, dealer, you, opp })) }),
      }))),
      nextCursor: records.length > page.length ? page[page.length - 1].id : null,
    };
  }
  async matchDetail(actor: string, id: string): Promise<MatchRecord> {
    if (!/^[\w-]{1,250}$/.test(id)) throw notFound();
    const reader = requestReader(this.store);
    const member = await this.access.active(reader, actor);
    const record = await reader.get<RecordDoc>("matchRecords", id);
    if (!record || record.memberId !== actor) throw notFound();
    if (member.membership.tier === "free") {
      // Use the archive's same time/ID order when multiple games ended in one millisecond.
      const recent = await reader.list<RecordDoc>("matchRecords", {
        filters: [
          { field: "memberId", op: "==", value: actor },
          { field: "completedAt", op: ">=", value: record.completedAt },
        ],
        orderBy: "completedAt",
        direction: "desc",
        limit: MATCH_HISTORY_PAGE_SIZE,
      });
      requireThat(recent.some(r => r.id === id), 403, "CLUB_HISTORY_REQUIRED", "Earlier games are included with Club membership.");
    }
    const detail: MatchRecord = {
      ...await this.matchRecord(record, reader),
      ...(record.scorecard && { scorecard: record.scorecard }),
    };
    const hasCards = record.scorecard?.some(row => row.cards);
    const canRequestReview = member.membership.tier === "pro" && record.scorecard?.some(row => row.cards?.dealt?.length === 6 && row.cards.discarded?.length === 2);
    const table = !hasCards || canRequestReview ? await reader.get<TableDoc>("tables", record.tableId) : null;
    if (canRequestReview && casualDiscardRecord(record, table)) detail.canReviewDiscards = true;
    if (!hasCards) {
      const cards = retainedHand(record, table);
      if (cards) detail.retainedHand = cards;
    }
    return detail;
  }
  private async matchRecord(r: RecordDoc, reader: Reader, ownPreview = false): Promise<MatchRecord> {
    const preview = ownPreview ? matchPreviewCards(r.scorecard) : [];
    return {
      ...(preview.length ? { previewCards: preview } : {}),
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
