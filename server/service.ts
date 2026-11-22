import { createHash, randomInt, randomUUID } from "node:crypto";
import { newDeck } from "../src/game/cards";
import { advisePosition, type CoachPosition } from "../src/game/coach";
import { MONTHLY_COACH_ALLOWANCE } from "../shared/membership-plans";
import {
  cardValueFits,
  gameReducer,
  other,
  scoreOf,
  type GameState,
  type Player,
} from "../src/game/engine";
import type {
  ActionRequest,
  ChatMessage,
  CoachRequest,
  CoachResponse,
  CoachUsage,
  CoachChoice,
  CoachNotebook,
  CoachNotebookEntry,
  CoachGameReview,
  CreateTableInput,
  CreateTournamentInput,
  FriendRequest,
  MatchRecord,
  MatchType,
  Me,
  Member,
  MemberProfile,
  MemberSettings,
  MutationRequest,
  SocialSnapshot,
  TableAction,
  TableInvite,
  TableSnapshot,
  TableSummary,
  Tournament,
  Visibility,
} from "../shared/protocol";
import type { Identity } from "./auth";
import { ApiFailure, notFound, requestId, requireThat, text } from "./errors";
import type {
  FriendshipDoc,
  CoachAnalysisDoc,
  CoachUsageDoc,
  CoachDecisionDoc,
  InviteDoc,
  MemberDoc,
  MessageDoc,
  RecordDoc,
  TableDoc,
  TournamentDoc,
} from "./model";
import type { Filter, Reader, Store, Transaction } from "./store";
import { exportMemberData } from "./data-export";

const seats: Player[] = ["you", "opp"];
const defaults: MemberSettings = {
  felt: "green",
  hints: true,
  sound: true,
  haptics: true,
  voice: false,
  allowWatch: true,
  showOnline: true,
};
const pairId = (a: string, b: string) => [a, b].sort().join("_");
const hash = (input: string) => createHash("sha256").update(input).digest("hex");
const seatOf = (table: TableDoc, id: string) => seats.find((s) => table.seats[s] === id) ?? null;
const secureShuffle = <T>(items: T[]) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};
function freshGame(names: Record<Player, string>, target: number): GameState {
  const cuts = secureShuffle(newDeck()),
    you = cuts[0],
    opp = cuts.find((c) => c.rank !== you.rank)!;
  // new-game only reads the previous event counter; all actual shuffle/cut inputs come from node:crypto.
  return gameReducer({ nextEventId: 0 } as GameState, {
    type: "new-game",
    names,
    target,
    cut: { you, opp },
    deck: secureShuffle(newDeck()),
  });
}
const validateId = (id: string) => {
  requireThat(
    typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id),
    400,
    "INVALID_ID",
    "Invalid identifier.",
  );
  return id;
};
const bool = (v: unknown, label: string) => {
  requireThat(typeof v === "boolean", 400, "INVALID_INPUT", `${label} must be true or false.`);
  return v;
};
const visibility = (value: unknown): Visibility => {
  requireThat(
    ["public", "friends", "private"].includes(value as string),
    400,
    "INVALID_INPUT",
    "Choose public, friends or private.",
  );
  return value as Visibility;
};
const matchType = (value: unknown): MatchType => {
  requireThat(
    value === undefined || value === "casual" || value === "rated",
    400,
    "INVALID_INPUT",
    "Choose casual or rated play.",
  );
  requireThat(
    value !== "rated",
    400,
    "RATING_NOT_ACTIVE",
    "Rated play is not available yet. Choose a casual game.",
  );
  return "casual";
};
const unratedSkill = () =>
  ({ value: null, status: "unrated", ratedGames: 0, calculation: "not-active" }) as const;
const emptyStats = () => ({ played: 0, won: 0, lost: 0, skunks: 0 });
// This deliberately excludes the opponent hand, deck and unshown crib.
function coachPosition(game: GameState, seat: Player): CoachPosition {
  const discard = game.phase === "discard";
  return {
    phase: discard ? "discard" : "pegging",
    ownHand: discard ? game.hands[seat] : game.peg.remaining[seat],
    ownCrib: game.dealer === seat,
    count: discard ? 0 : game.peg.count,
    sequence: discard ? [] : game.peg.sequence.map((play) => play.card),
    previous: discard ? [] : game.peg.previous.map((play) => play.card),
    starter: discard ? null : game.starter,
  };
}
function coachDecisionId(actor: string, table: TableDoc, position: CoachPosition) {
  return `${actor}_${hash(JSON.stringify({ tableId: table.id, gameNo: table.gameNo, hand: table.game!.hand, position }))}`;
}

export class GameService {
  constructor(
    readonly store: Store,
    private now = () => new Date().toISOString(),
    private admins: string[] = [],
  ) {}
  memberId(subject: string) {
    return `m_${hash(subject).slice(0, 28)}`;
  }
  private publicMember(m: MemberDoc): Member {
    return {
      id: m.id,
      displayName: m.displayName,
      handle: m.handle,
      bio: m.bio,
      joinedAt: m.joinedAt,
      lastSeenAt: m.settings.showOnline ? m.lastSeenAt : "",
      online: m.settings.showOnline && Date.parse(this.now()) - Date.parse(m.lastSeenAt) < 90000,
      membershipTier: m.membership.tier,
      skill: unratedSkill(),
    };
  }
  private async member(reader: Reader, id: string): Promise<MemberDoc> {
    const m = await reader.get<MemberDoc>("members", validateId(id));
    if (!m) throw notFound();
    // Existing memberships gain new preferences without changing their saved choices.
    return { ...m, settings: { ...defaults, ...m.settings } };
  }
  private async active(reader: Reader, id: string) {
    const m = await this.member(reader, id);
    requireThat(
      m.membership.status === "active",
      403,
      "MEMBERSHIP_INACTIVE",
      "This membership is not active.",
    );
    return m;
  }
  private async blocked(reader: Reader, a: string, b: string) {
    const [ma, mb] = await Promise.all([this.member(reader, a), this.member(reader, b)]);
    return ma.blockedMemberIds.includes(b) || mb.blockedMemberIds.includes(a);
  }
  private async friends(reader: Reader, a: string, b: string) {
    return (await reader.get<FriendshipDoc>("friendships", pairId(a, b)))?.status === "accepted";
  }
  private async rate(tx: Transaction, actor: string, category: string, limit: number) {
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

  async provision(identity: Identity): Promise<string> {
    const id = this.memberId(identity.subject),
      at = this.now();
    await this.store.transact(async (tx) => {
      const existing = await tx.get<MemberDoc>("members", id);
      if (existing) {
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
        settings: { ...defaults },
        stats: { played: 0, won: 0, lost: 0, skunks: 0 },
        blockedMemberIds: [],
      };
      tx.set("members", id, member);
      tx.set("handles", handle, { memberId: id });
    });
    return id;
  }
  async me(id: string): Promise<Me> {
    const m = await this.active(this.store, id);
    const blockedMembers = await Promise.all(
      m.blockedMemberIds.map(async (blockedId) =>
        this.publicMember(await this.member(this.store, blockedId)),
      ),
    );
    return {
      member: this.publicMember(m),
      membership: m.membership,
      settings: m.settings,
      stats: m.stats,
      blockedMemberIds: m.blockedMemberIds,
      blockedMembers,
    };
  }

  private usageFor(member: MemberDoc, used: number, at: string): CoachUsage {
    const date = new Date(at),
      limit = MONTHLY_COACH_ALLOWANCE[member.membership.tier] ?? 0;
    return {
      tier: member.membership.tier,
      month: at.slice(0, 7),
      used,
      limit,
      remaining: Math.max(0, limit - used),
      resetsAt: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString(),
    };
  }

  async coachUsage(actor: string): Promise<CoachUsage> {
    const member = await this.active(this.store, actor),
      at = this.now();
    const ledger = await this.store.get<CoachUsageDoc>("coachUsage", `${actor}_${at.slice(0, 7)}`);
    return this.usageFor(member, ledger?.used ?? 0, at);
  }

  async coach(actor: string, id: string, input: CoachRequest): Promise<CoachResponse> {
    const key = requestId(input.requestId);
    requireThat(
      Number.isInteger(input.revision) && input.revision >= 0,
      400,
      "INVALID_INPUT",
      "Supply the current table revision.",
    );
    const fingerprint = hash(JSON.stringify({ tableId: validateId(id), revision: input.revision }));
    const analysisId = `${actor}_${hash(key)}`;
    return this.store.transact(async (tx) => {
      const member = await this.active(tx, actor);
      const table = await this.getTable(tx, actor, id);
      const seat = seatOf(table, actor);
      requireThat(
        seat,
        403,
        "COACH_PLAYER_ONLY",
        "The coach is available only to a player seated at this table.",
      );
      requireThat(
        !table.tournamentId,
        403,
        "COACH_TOURNAMENT_DISABLED",
        "AI coaching is unavailable in every tournament game.",
      );
      requireThat(
        (table.matchType ?? "casual") === "casual",
        403,
        "COACH_CASUAL_ONLY",
        "AI coaching is available only in casual games.",
      );
      const at = this.now(),
        usageId = `${actor}_${at.slice(0, 7)}`;
      const ledger = await tx.get<CoachUsageDoc>("coachUsage", usageId);
      const usage = this.usageFor(member, ledger?.used ?? 0, at);
      requireThat(
        usage.limit > 0,
        403,
        "COACH_MEMBERSHIP_REQUIRED",
        "AI coaching is included with Club Plus and Club Pro.",
      );
      const previous = await tx.get<CoachAnalysisDoc>("coachAnalyses", analysisId);
      if (previous) {
        requireThat(
          previous.actorId === actor && previous.fingerprint === fingerprint,
          409,
          "IDEMPOTENCY_CONFLICT",
          "This request key was already used for another position.",
        );
        return { ...previous.response, usage };
      }
      requireThat(
        table.revision === input.revision,
        409,
        "STALE_REVISION",
        "The table has changed. Review the current cards and ask again.",
      );
      const game = table.game;
      requireThat(
        table.status === "playing" && game,
        409,
        "COACH_NO_ACTION",
        "Start a game to ask the coach.",
      );
      const canDiscard = game.phase === "discard" && !game.discarded[seat];
      const canPeg =
        game.phase === "pegging" &&
        !game.peg.done &&
        game.peg.turn === seat &&
        game.peg.remaining[seat].length > 0;
      requireThat(
        canDiscard || canPeg,
        409,
        "COACH_NO_ACTION",
        "Ask the coach when it is time to discard or play your card.",
      );
      requireThat(
        usage.remaining > 0,
        429,
        "COACH_LIMIT_REACHED",
        `Your monthly coaching allowance is used. It resets on ${usage.resetsAt.slice(0, 10)} (UTC).`,
      );
      await this.rate(tx, actor, "coach", 12);
      // Construct the advisory input explicitly. Never pass GameState or an opponent's hand.
      const position = coachPosition(game, seat);
      const advice = advisePosition(position);
      const decisionId = coachDecisionId(actor, table, position);
      const decision = await tx.get<CoachDecisionDoc>("coachDecisions", decisionId);
      if (!decision)
        tx.set<CoachDecisionDoc>("coachDecisions", decisionId, {
          id: decisionId,
          actorId: actor,
          tableId: table.id,
          gameNo: table.gameNo,
          action: null,
          recordedAt: null,
        });
      const response: CoachResponse = {
        tableId: table.id,
        revision: table.revision,
        advice,
        usage: this.usageFor(member, usage.used + 1, at),
      };
      tx.set<CoachUsageDoc>("coachUsage", usageId, {
        id: usageId,
        memberId: actor,
        month: usage.month,
        used: usage.used + 1,
      });
      tx.set<CoachAnalysisDoc>("coachAnalyses", analysisId, {
        id: analysisId,
        actorId: actor,
        fingerprint,
        response,
        createdAt: at,
        tableName: table.name,
        gameNo: table.gameNo,
        position,
        decisionId,
        note: "",
        bookmarked: false,
      });
      return response;
    });
  }
  private async requireNotebook(reader: Reader, actor: string) {
    const member = await this.active(reader, actor);
    requireThat(
      member.membership.tier === "pro",
      403,
      "NOTEBOOK_MEMBERSHIP_REQUIRED",
      "The coaching notebook and saved-game review are included with Club Pro.",
    );
  }

  private async notebookEntry(
    reader: Reader,
    actor: string,
    doc: CoachAnalysisDoc,
  ): Promise<CoachNotebookEntry | null> {
    if (doc.actorId !== actor) return null;
    const table = await reader.get<TableDoc>("tables", doc.response.tableId);
    // Defense in depth: a cached record can never turn a tournament/rated table into advice.
    if (table && (table.tournamentId || (table.matchType ?? "casual") !== "casual")) return null;
    const [decision, record] = await Promise.all([
      doc.decisionId ? reader.get<CoachDecisionDoc>("coachDecisions", doc.decisionId) : null,
      doc.gameNo
        ? reader.get<RecordDoc>("matchRecords", `${doc.response.tableId}_${doc.gameNo}_${actor}`)
        : null,
    ]);
    const choice =
      decision?.actorId === actor &&
      decision.tableId === doc.response.tableId &&
      decision.gameNo === doc.gameNo
        ? decision.action
        : null;
    const chosenCards =
      choice?.type === "discard" ? choice.cardIds : choice?.type === "play" ? [choice.cardId] : [];
    const followedRecommendation = choice
      ? choice.type === doc.response.advice.action &&
        [...chosenCards].sort().join(",") === [...doc.response.advice.cardIds].sort().join(",")
      : null;
    return {
      id: doc.id,
      tableId: doc.response.tableId,
      tableName: doc.tableName ?? table?.name ?? "Saved table",
      gameNo: doc.gameNo ?? null,
      createdAt: doc.createdAt,
      advice: doc.response.advice,
      ownHand: doc.position?.ownHand ?? [],
      phase:
        doc.position?.phase ?? (doc.response.advice.action === "discard" ? "discard" : "pegging"),
      ownCrib: doc.position?.ownCrib ?? null,
      count: doc.position?.count ?? null,
      note: doc.note ?? "",
      bookmarked: doc.bookmarked ?? false,
      chosenAction: choice,
      followedRecommendation,
      completed: Boolean(
        record && record.memberId === actor && (record.matchType ?? "casual") === "casual",
      ),
    };
  }

  private async notebookPage(
    actor: string,
    input: { cursor?: unknown; limit?: unknown; bookmarked?: unknown },
    game?: { tableId: string; gameNo: number },
  ): Promise<CoachNotebook> {
    const limit = input.limit === undefined ? 20 : Number(input.limit);
    requireThat(
      Number.isInteger(limit) && limit >= 1 && limit <= 40,
      400,
      "INVALID_INPUT",
      "Choose a page size from 1 to 40.",
    );
    requireThat(
      input.bookmarked === undefined || input.bookmarked === "true" || input.bookmarked === "false",
      400,
      "INVALID_INPUT",
      "Bookmarked must be true or false.",
    );
    const scope = `${actor}:${input.bookmarked === "true"}:${game?.tableId ?? ""}:${game?.gameNo ?? ""}`;
    let afterSort: { value: string; id: string } | undefined;
    if (input.cursor !== undefined) {
      requireThat(
        typeof input.cursor === "string" && /^[A-Za-z0-9_-]{1,500}$/.test(input.cursor),
        400,
        "INVALID_CURSOR",
        "This notebook page is unavailable. Return to the first page.",
      );
      let cursor: any;
      try {
        cursor = JSON.parse(Buffer.from(input.cursor, "base64url").toString("utf8"));
      } catch {
        /* validated below */
      }
      requireThat(
        cursor &&
          cursor.scope === scope &&
          typeof cursor.id === "string" &&
          new RegExp(`^${actor}_[a-f0-9]{64}$`).test(cursor.id) &&
          typeof cursor.at === "string" &&
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(cursor.at) &&
          Number.isFinite(Date.parse(cursor.at)),
        400,
        "INVALID_CURSOR",
        "This notebook page is unavailable. Return to the first page.",
      );
      afterSort = { value: cursor.at, id: cursor.id };
    }
    const filters: Filter[] = [{ field: "actorId", op: "==", value: actor }];
    if (input.bookmarked === "true") filters.push({ field: "bookmarked", op: "==", value: true });
    if (game)
      filters.push(
        { field: "response.tableId", op: "==", value: game.tableId },
        { field: "gameNo", op: "==", value: game.gameNo },
      );
    const docs = await this.store.list<CoachAnalysisDoc>("coachAnalyses", {
      filters,
      orderBy: "createdAt",
      direction: "desc",
      limit: limit + 1,
      ...(afterSort ? { afterSort } : {}),
    });
    const page = docs.slice(0, limit);
    const entries = (
      await Promise.all(page.map((doc) => this.notebookEntry(this.store, actor, doc)))
    ).filter((entry): entry is CoachNotebookEntry => Boolean(entry));
    const last = page.at(-1);
    return {
      entries,
      nextCursor:
        docs.length > limit && last
          ? Buffer.from(JSON.stringify({ scope, at: last.createdAt, id: last.id })).toString(
              "base64url",
            )
          : null,
    };
  }

  async coachNotebook(
    actor: string,
    input: { cursor?: unknown; limit?: unknown; bookmarked?: unknown } = {},
  ): Promise<CoachNotebook> {
    await this.requireNotebook(this.store, actor);
    return this.notebookPage(actor, input);
  }

  async updateCoachNote(
    actor: string,
    id: string,
    input: Record<string, unknown>,
  ): Promise<CoachNotebookEntry> {
    validateId(id);
    requireThat(
      input.note !== undefined || input.bookmarked !== undefined,
      400,
      "INVALID_INPUT",
      "Supply a note or bookmark change.",
    );
    const note = input.note === undefined ? undefined : text(input.note, "Note", 0, 1000);
    const bookmarked =
      input.bookmarked === undefined ? undefined : bool(input.bookmarked, "Bookmarked");
    return this.store.transact(async (tx) => {
      await this.requireNotebook(tx, actor);
      const doc = await tx.get<CoachAnalysisDoc>("coachAnalyses", id);
      if (!doc || doc.actorId !== actor) throw notFound();
      const entry = await this.notebookEntry(tx, actor, doc);
      if (!entry) throw notFound();
      await this.rate(tx, actor, "notebook", 30);
      const saved = {
        ...doc,
        note: note ?? doc.note ?? "",
        bookmarked: bookmarked ?? doc.bookmarked ?? false,
      };
      tx.set("coachAnalyses", id, saved);
      return { ...entry, note: saved.note, bookmarked: saved.bookmarked };
    });
  }

  async coachGameReview(
    actor: string,
    tableId: string,
    rawGameNo: unknown,
    input: { cursor?: unknown; limit?: unknown } = {},
  ): Promise<CoachGameReview> {
    await this.requireNotebook(this.store, actor);
    validateId(tableId);
    const gameNo = Number(rawGameNo);
    requireThat(
      Number.isSafeInteger(gameNo) && gameNo > 0,
      400,
      "INVALID_INPUT",
      "Choose a completed game.",
    );
    const record = await this.store.get<RecordDoc>("matchRecords", `${tableId}_${gameNo}_${actor}`);
    const table = await this.store.get<TableDoc>("tables", tableId);
    requireThat(
      record && record.memberId === actor,
      404,
      "REVIEW_UNAVAILABLE",
      "Review is available after you finish this game.",
    );
    requireThat(
      !table?.tournamentId &&
        (record.matchType ?? "casual") === "casual" &&
        (!table || (table.matchType ?? "casual") === "casual"),
      403,
      "COACH_CASUAL_ONLY",
      "Saved-game coaching reviews are available only for casual, non-tournament games.",
    );
    const page = await this.notebookPage(actor, input, { tableId, gameNo });
    return {
      tableId,
      gameNo,
      completedAt: record.completedAt,
      you: record.you,
      them: record.them,
      won: record.won,
      reason: record.reason,
      ...page,
      summary: {
        analysedDecisions: page.entries.length,
        recordedChoices: page.entries.filter((e) => e.chosenAction).length,
        followedRecommendations: page.entries.filter((e) => e.followedRecommendation === true)
          .length,
      },
      coverage: "coached-decisions-only",
      summaryScope: "page",
    };
  }
  async exportData(id: string) {
    await this.store.transact(async (tx) => {
      await this.member(tx, id);
      await this.rate(tx, id, "export", 2);
    });
    return exportMemberData(this.store, id, this.now());
  }
  async updateMe(id: string, input: Record<string, unknown>): Promise<Me> {
    await this.store.transact(async (tx) => {
      const m = await this.active(tx, id);
      await this.rate(tx, id, "profile", 20);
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
          requireThat(
            ["green", "red", "blue"].includes(settings.felt as string),
            400,
            "INVALID_INPUT",
            "Unknown felt.",
          );
          m.settings.felt = settings.felt as MemberSettings["felt"];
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
    const me = await this.active(this.store, actor),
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
      .map((m) => this.publicMember(m));
  }
  async memberProfile(actor: string, id: string): Promise<MemberProfile> {
    await this.active(this.store, actor);
    const target = await this.member(this.store, id);
    if (
      target.membership.status !== "active" ||
      (actor !== id && (await this.blocked(this.store, actor, id)))
    )
      throw notFound();
    const relation =
      actor === id ? null : await this.store.get<FriendshipDoc>("friendships", pairId(actor, id));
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
    const records = await this.store.list<RecordDoc>("matchRecords", {
      filters: [{ field: "memberId", op: "==", value: id }],
      orderBy: "completedAt",
      direction: "desc",
      limit: 50,
    });
    const recentMatches: MatchRecord[] = [];
    for (const record of records) {
      const table = await this.store.get<TableDoc>("tables", record.tableId);
      if (!table || !(await this.canView(this.store, table, actor))) continue;
      if (actor !== id && (await this.blocked(this.store, actor, record.opponentId))) continue;
      recentMatches.push(await this.matchRecord(record));
      if (recentMatches.length === 10) break;
    }
    const tournamentStats = { played: 0, won: 0 };
    let afterId: string | undefined;
    for (;;) {
      const page = await this.store.list<TournamentDoc>("tournaments", {
        filters: [{ field: "entrantIds", op: "array-contains", value: id }],
        limit: 200,
        ...(afterId ? { afterId } : {}),
      });
      for (const event of page) {
        if (
          (event.status === "running" || event.status === "complete") &&
          (await this.canViewTournament(this.store, event, actor))
        ) {
          tournamentStats.played++;
          if (event.championId === id && event.status === "complete") tournamentStats.won++;
        }
      }
      if (page.length < 200) break;
      afterId = page.at(-1)!.id;
    }
    const member = this.publicMember(target);
    let watchTableId: string | null = null;
    if (member.online && actor !== id) {
      const activeTables = await this.store.list<TableDoc>("tables", {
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
          (await this.canView(this.store, table, actor))
        ) {
          // A visible host does not make a blocked opponent's presence public.
          const hiddenParticipant = await Promise.all(
            table.memberIds.map((memberId) => this.blocked(this.store, actor, memberId)),
          );
          if (!hiddenParticipant.some(Boolean)) {
            watchTableId = table.id;
            break;
          }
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
  private async publicRequest(r: FriendshipDoc): Promise<FriendRequest> {
    const [from, to] = await Promise.all([
      this.member(this.store, r.fromId),
      this.member(this.store, r.toId),
    ]);
    return {
      id: r.id,
      from: this.publicMember(from),
      to: this.publicMember(to),
      status: r.status,
      createdAt: r.createdAt,
    };
  }
  private async publicInvite(i: InviteDoc): Promise<TableInvite> {
    const [from, to, table] = await Promise.all([
      this.member(this.store, i.fromId),
      this.member(this.store, i.toId),
      this.store.get<TableDoc>("tables", i.tableId),
    ]);
    return {
      id: i.id,
      tableId: i.tableId,
      tableName: table?.name ?? "Closed table",
      from: this.publicMember(from),
      to: this.publicMember(to),
      status: i.status,
      createdAt: i.createdAt,
      expiresAt: i.expiresAt,
    };
  }
  async social(actor: string): Promise<SocialSnapshot> {
    await this.active(this.store, actor);
    const relations = (
      await Promise.all(
        ["accepted", "pending"].map((status) =>
          this.store.list<FriendshipDoc>("friendships", {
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
      if (await this.blocked(this.store, actor, otherId)) continue;
      if (relation.status === "accepted")
        friends.push(this.publicMember(await this.member(this.store, otherId)));
      else if (relation.status === "pending")
        (relation.toId === actor ? incoming : outgoing).push(await this.publicRequest(relation));
    }
    const invites: TableInvite[] = [];
    for (const invite of await this.store.list<InviteDoc>("invites", {
      filters: [
        { field: "toId", op: "==", value: actor },
        { field: "status", op: "==", value: "pending" },
        { field: "expiresAt", op: ">=", value: this.now() },
      ],
      orderBy: "expiresAt",
      limit: 200,
    })) {
      const table = await this.store.get<TableDoc>("tables", invite.tableId);
      if (
        invite.status === "pending" &&
        invite.expiresAt > this.now() &&
        table &&
        table.status !== "closed" &&
        !table.memberIds.includes(actor) &&
        ((table.status === "waiting" && !table.seats.opp) || table.spectators) &&
        !(await this.blocked(this.store, actor, invite.fromId)) &&
        (await this.canView(this.store, table, actor))
      )
        invites.push(await this.publicInvite(invite));
    }
    const tournamentInvites: Tournament[] = [];
    for (const event of await this.store.list<TournamentDoc>("tournaments", {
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
        !(await this.blocked(this.store, actor, event.hostId))
      )
        tournamentInvites.push(await this.tournament(actor, event.id));
    }
    return { friends, incoming, outgoing, invites, tournamentInvites };
  }
  async requestFriend(actor: string, otherId: string): Promise<FriendRequest> {
    requireThat(actor !== otherId, 400, "INVALID_INPUT", "You cannot add yourself.");
    const id = pairId(actor, validateId(otherId)),
      at = this.now();
    const relation = await this.store.transact(async (tx) => {
      await this.active(tx, actor);
      await this.active(tx, otherId);
      await this.rate(tx, actor, "friend", 20);
      requireThat(
        !(await this.blocked(tx, actor, otherId)),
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
      await this.active(tx, actor);
      const r = await tx.get<FriendshipDoc>("friendships", validateId(id));
      if (!r) throw notFound();
      requireThat(r.toId === actor, 403, "FORBIDDEN", "Only the recipient can respond.");
      requireThat(
        !(await this.blocked(tx, r.fromId, actor)),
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
      await this.active(tx, actor);
      tx.delete("friendships", pairId(actor, validateId(otherId)));
    });
  }
  async block(actor: string, otherId: string, blocked: boolean) {
    requireThat(actor !== otherId, 400, "INVALID_INPUT", "You cannot block yourself.");
    await this.store.transact(async (tx) => {
      const me = await this.active(tx, actor);
      await this.member(tx, otherId);
      me.blockedMemberIds = blocked
        ? [...new Set([...me.blockedMemberIds, otherId])]
        : me.blockedMemberIds.filter((id) => id !== otherId);
      requireThat(me.blockedMemberIds.length <= 200, 400, "LIMIT_REACHED", "Block list is full.");
      tx.set("members", actor, me);
      if (blocked) tx.delete("friendships", pairId(actor, otherId));
    });
    return this.me(actor);
  }

  private async canView(reader: Reader, table: TableDoc, actor: string): Promise<boolean> {
    if (table.memberIds.includes(actor) || table.hostId === actor) return true;
    if (await this.blocked(reader, actor, table.hostId)) return false;
    if (table.tournamentId) {
      const t = await reader.get<TournamentDoc>("tournaments", table.tournamentId);
      return Boolean(t && table.spectators && (await this.canViewTournament(reader, t, actor)));
    }
    if (table.status === "closed" || (!table.spectators && table.status !== "waiting"))
      return false;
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
        (invitation.status === "pending" && invitation.expiresAt > this.now())),
    );
  }
  private async getTable(reader: Reader, actor: string, id: string) {
    await this.active(reader, actor);
    const table = await reader.get<TableDoc>("tables", validateId(id));
    if (!table || !(await this.canView(reader, table, actor))) throw notFound();
    return table;
  }
  private async summary(table: TableDoc): Promise<TableSummary> {
    const you = table.seats.you
      ? this.publicMember(await this.member(this.store, table.seats.you))
      : null;
    const opp = table.seats.opp
      ? this.publicMember(await this.member(this.store, table.seats.opp))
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
    const t = await this.getTable(this.store, actor, id),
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
      if (t.status === "finished" && !t.tournamentId && !t.rematchRequested.includes(seat))
        availableActions.push("rematch");
    } else if (t.status === "waiting" && !t.seats.opp) availableActions.push("join");
    const ownHand =
      !seat || !game ? [] : game.phase === "pegging" ? game.peg.remaining[seat] : game.hands[seat];
    return {
      ...(await this.summary(t)),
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
    await this.active(this.store, actor);
    const query =
      view === "mine"
        ? {
            filters: [{ field: "memberIds", op: "array-contains" as const, value: actor }],
            orderBy: "updatedAt",
            direction: "desc" as const,
            limit: 100,
          }
        : { orderBy: "updatedAt", direction: "desc" as const, limit: 200 };
    const result: TableSummary[] = [];
    for (const t of await this.store.list<TableDoc>("tables", query))
      if (t.status !== "closed" && !t.tournamentId && (await this.canView(this.store, t, actor)))
        result.push(await this.summary(t));
    return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 100);
  }
  private makeTable(id: string, host: MemberDoc, input: CreateTableInput, at: string): TableDoc {
    requireThat(
      input.target === 61 || input.target === 121,
      400,
      "INVALID_INPUT",
      "Game length must be 61 or 121.",
    );
    return {
      id,
      name: text(input.name, "Table name", 1, 28),
      hostId: host.id,
      visibility: visibility(input.visibility),
      target: input.target,
      spectators: bool(input.spectators, "Spectators"),
      matchType: matchType(input.matchType),
      status: "waiting",
      seats: { you: host.id, opp: null },
      memberIds: [host.id],
      invitedMemberIds: [],
      game: null,
      revision: 1,
      gameNo: 0,
      settledGameNo: 0,
      acknowledged: [],
      rematchRequested: [],
      endReason: null,
      createdAt: at,
      updatedAt: at,
      processed: {},
      tournamentId: null,
    };
  }
  async createTable(actor: string, input: CreateTableInput) {
    const creationRequest = input.requestId === undefined ? null : requestId(input.requestId);
    const id = creationRequest
      ? `t_${hash(`table:${actor}:${creationRequest}`).slice(0, 40)}`
      : `t_${randomUUID()}`;
    await this.store.transact(async (tx) => {
      const me = await this.active(tx, actor);
      const table = this.makeTable(id, me, input, this.now());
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
      await this.rate(tx, actor, "create", 10);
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
  async join(actor: string, id: string, input: MutationRequest) {
    await this.store.transact(async (tx) => {
      const t = await this.getTable(tx, actor, id);
      if (this.dedupe(t, actor, input, { type: "join" })) return;
      if (seatOf(t, actor)) return;
      requireThat(
        t.status === "waiting" && !t.seats.opp && !t.tournamentId,
        409,
        "SEAT_TAKEN",
        "That seat is no longer available.",
      );
      requireThat(
        !(await this.blocked(tx, actor, t.hostId)),
        403,
        "UNAVAILABLE",
        "This table is unavailable.",
      );
      const [host, guest] = await Promise.all([this.active(tx, t.hostId), this.active(tx, actor)]);
      t.seats.opp = actor;
      t.memberIds.push(actor);
      t.status = "playing";
      t.gameNo = 1;
      t.game = freshGame({ you: host.displayName, opp: guest.displayName }, t.target);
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
      const t = await this.getTable(tx, actor, id),
        seat = seatOf(t, actor);
      requireThat(seat, 403, "NOT_SEATED", "Only seated players can play.");
      if (this.dedupe(t, actor, input, input.action)) return;
      requireThat(t.status === "playing" && t.game, 409, "NOT_PLAYING", "This game is not active.");
      await this.rate(tx, actor, "move", 120);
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
      const t = await this.getTable(tx, actor, id),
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
      const t = await this.getTable(tx, actor, id),
        seat = seatOf(t, actor);
      requireThat(seat, 403, "NOT_SEATED", "You are not seated at this table.");
      if (this.dedupe(t, actor, input, { type: "rematch" })) return;
      requireThat(
        t.status === "finished" && !t.tournamentId,
        409,
        "REMATCH_UNAVAILABLE",
        "A rematch is not available here.",
      );
      requireThat(
        !(await this.blocked(tx, t.seats.you!, t.seats.opp!)),
        403,
        "UNAVAILABLE",
        "This member is unavailable.",
      );
      t.rematchRequested = [...new Set([...t.rematchRequested, seat])];
      if (t.rematchRequested.length === 2) {
        const [a, b] = await Promise.all([
          this.active(tx, t.seats.you!),
          this.active(tx, t.seats.opp!),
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
        member = await this.member(tx, memberId);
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
    if (t.tournamentId) await this.advanceTournament(tx, t);
  }

  async invite(actor: string, tableId: string, otherId: string): Promise<TableInvite> {
    const id = `${validateId(tableId)}_${validateId(otherId)}`;
    const invite = await this.store.transact(async (tx) => {
      const t = await this.getTable(tx, actor, tableId);
      requireThat(
        t.hostId === actor && t.status !== "closed" && !t.tournamentId,
        403,
        "FORBIDDEN",
        "Only this table’s host can invite members.",
      );
      await this.active(tx, otherId);
      requireThat(
        actor !== otherId && !t.memberIds.includes(otherId),
        400,
        "INVALID_INPUT",
        "That member is already at the table.",
      );
      requireThat(
        !(await this.blocked(tx, actor, otherId)),
        403,
        "UNAVAILABLE",
        "This member is unavailable.",
      );
      await this.rate(tx, actor, "invite", 30);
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
      await this.active(tx, actor);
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
      requireThat(
        i.status === "pending" || (i.status === "accepted" && accept),
        409,
        "INVITE_EXPIRED",
        "This invitation was already answered.",
      );
      requireThat(i.expiresAt > this.now(), 409, "INVITE_EXPIRED", "This invitation has expired.");
      const t = await this.getTable(tx, actor, i.tableId);
      if (accept) {
        requireThat(
          !(await this.blocked(tx, actor, t.hostId)),
          403,
          "UNAVAILABLE",
          "This table is unavailable.",
        );
        if (t.status === "waiting" && !t.seats.opp) {
          const [host, guest] = await Promise.all([
            this.active(tx, t.hostId),
            this.active(tx, actor),
          ]);
          t.seats.opp = actor;
          t.memberIds.push(actor);
          t.gameNo = 1;
          t.status = "playing";
          t.game = freshGame({ you: host.displayName, opp: guest.displayName }, t.target);
        } else
          requireThat(
            t.spectators || !!seatOf(t, actor),
            409,
            "SEAT_TAKEN",
            "The seat is no longer available.",
          );
      }
      this.touch(t);
      tx.set("tables", t.id, t);
      tx.set("invites", id, { ...i, status: accept ? "accepted" : "declined" });
      return t.id;
    });
    return accept ? this.table(actor, tableId) : null;
  }
  async messages(actor: string, tableId: string): Promise<ChatMessage[]> {
    await this.getTable(this.store, actor, tableId);
    const docs = await this.store.list<MessageDoc>("messages", {
      filters: [{ field: "tableId", op: "==", value: tableId }],
      orderBy: "createdAt",
      direction: "desc",
      limit: 100,
    });
    const result: ChatMessage[] = [];
    for (const m of docs.reverse())
      if (!(await this.blocked(this.store, actor, m.fromId)))
        result.push({
          id: m.id,
          tableId: m.tableId,
          text: m.text,
          createdAt: m.createdAt,
          from: this.publicMember(await this.member(this.store, m.fromId)),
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
      const t = await this.getTable(tx, actor, tableId);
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
          !(await this.blocked(tx, actor, player)),
          403,
          "UNAVAILABLE",
          "Chat is unavailable with a blocked member.",
        );
      await this.rate(tx, actor, "chat", 30);
      const m: MessageDoc = { id, tableId, fromId: actor, text: body, createdAt: this.now() };
      tx.set("messages", id, m);
      return m;
    });
    return {
      id: message.id,
      tableId,
      text: message.text,
      createdAt: message.createdAt,
      from: this.publicMember(await this.member(this.store, actor)),
    };
  }
  async history(actor: string): Promise<MatchRecord[]> {
    await this.active(this.store, actor);
    const records = await this.store.list<RecordDoc>("matchRecords", {
      filters: [{ field: "memberId", op: "==", value: actor }],
      orderBy: "completedAt",
      direction: "desc",
      limit: 50,
    });
    return Promise.all(records.map((r) => this.matchRecord(r)));
  }
  private async matchRecord(r: RecordDoc): Promise<MatchRecord> {
    return {
      id: r.id,
      tableId: r.tableId,
      gameNo: r.gameNo,
      opponent: this.publicMember(await this.member(this.store, r.opponentId)),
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
      await this.active(tx, actor);
      await this.member(tx, input.memberId);
      requireThat(actor !== input.memberId, 400, "INVALID_INPUT", "Choose another member.");
      if (input.tableId) await this.getTable(tx, actor, input.tableId);
      await this.rate(tx, actor, "report", 5);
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

  private async canViewTournament(reader: Reader, t: TournamentDoc, actor: string) {
    if (t.hostId === actor || t.entrantIds.includes(actor) || t.invitedMemberIds.includes(actor))
      return true;
    if (await this.blocked(reader, actor, t.hostId)) return false;
    return (
      t.visibility === "public" ||
      (t.visibility === "friends" && (await this.friends(reader, actor, t.hostId)))
    );
  }
  private async getTournament(reader: Reader, actor: string, id: string) {
    await this.active(reader, actor);
    const t = await reader.get<TournamentDoc>("tournaments", validateId(id));
    if (!t || !(await this.canViewTournament(reader, t, actor))) throw notFound();
    return t;
  }
  async tournament(actor: string, id: string): Promise<Tournament> {
    const t = await this.getTournament(this.store, actor, id),
      members = new Map<string, Member>();
    const member = async (id: string) => {
      if (!members.has(id)) members.set(id, this.publicMember(await this.member(this.store, id)));
      return members.get(id)!;
    };
    const entrants = await Promise.all(t.entrantIds.map(member)),
      rounds = await Promise.all(
        t.rounds.map((round) =>
          Promise.all(
            round.matches.map(async (m) => ({
              id: m.id,
              tableId: m.tableId,
              players: [await member(m.playerIds[0]), await member(m.playerIds[1])] as [
                Member,
                Member,
              ],
              winnerId: m.winnerId,
              scores: m.scores,
            })),
          ),
        ),
      );
    return {
      id: t.id,
      name: t.name,
      hostId: t.hostId,
      visibility: t.visibility,
      size: t.size,
      target: t.target,
      spectators: t.spectators,
      matchType: t.matchType ?? "casual",
      entryFee: 0,
      status: t.status,
      entrants,
      invitedMemberIds: t.invitedMemberIds,
      rounds,
      champion: t.championId ? await member(t.championId) : null,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      revision: t.revision,
      canRegister:
        t.status === "registering" && t.entrantIds.length < t.size && !t.entrantIds.includes(actor),
      canStart: t.hostId === actor && t.status === "registering" && t.entrantIds.length === t.size,
    };
  }
  async tournaments(actor: string) {
    await this.active(this.store, actor);
    const list = await this.store.list<TournamentDoc>("tournaments", {
      orderBy: "updatedAt",
      direction: "desc",
      limit: 200,
    });
    const result: Tournament[] = [];
    for (const t of list)
      if (await this.canViewTournament(this.store, t, actor))
        result.push(await this.tournament(actor, t.id));
    return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async createTournament(actor: string, input: CreateTournamentInput) {
    requireThat(
      input.entryFee === undefined || input.entryFee === 0,
      400,
      "PAID_ENTRY_UNAVAILABLE",
      "Paid tournaments are not available. Entry must be free.",
    );
    requireThat(
      input.size === 4 || input.size === 8,
      400,
      "INVALID_INPUT",
      "Choose four or eight players.",
    );
    requireThat(
      input.target === 61 || input.target === 121,
      400,
      "INVALID_INPUT",
      "Choose 61 or 121 points.",
    );
    const creationRequest = input.requestId === undefined ? null : requestId(input.requestId);
    const id = creationRequest
        ? `tr_${hash(`tournament:${actor}:${creationRequest}`).slice(0, 40)}`
        : `tr_${randomUUID()}`,
      at = this.now();
    await this.store.transact(async (tx) => {
      await this.active(tx, actor);
      const t: TournamentDoc = {
        id,
        name: text(input.name, "Tournament name", 3, 40),
        hostId: actor,
        visibility: visibility(input.visibility),
        size: input.size,
        target: input.target,
        spectators: bool(input.spectators, "Spectators"),
        matchType: matchType(input.matchType),
        entryFee: 0,
        status: "registering",
        entrantIds: [actor],
        invitedMemberIds: [],
        rounds: [],
        championId: null,
        createdAt: at,
        updatedAt: at,
        revision: 1,
      };
      if (creationRequest) {
        const fingerprint = hash(
          JSON.stringify({
            name: t.name,
            size: t.size,
            target: t.target,
            visibility: t.visibility,
            spectators: t.spectators,
            entryFee: 0,
          }),
        );
        const existing = await tx.get<TournamentDoc>("tournaments", id);
        if (existing) {
          requireThat(
            existing.hostId === actor && existing.creationFingerprint === fingerprint,
            409,
            "IDEMPOTENCY_CONFLICT",
            "That creation request has already been used with different tournament options.",
          );
          return;
        }
        t.creationFingerprint = fingerprint;
      }
      await this.rate(tx, actor, "tournament", 3);
      tx.set("tournaments", id, t);
    });
    return this.tournament(actor, id);
  }
  async tournamentRegistration(actor: string, id: string, register: boolean) {
    await this.store.transact(async (tx) => {
      const t = await this.getTournament(tx, actor, id);
      requireThat(
        t.status === "registering",
        409,
        "REGISTRATION_CLOSED",
        "Registration has closed.",
      );
      if (register) {
        requireThat(
          !(await this.blocked(tx, actor, t.hostId)),
          403,
          "UNAVAILABLE",
          "This tournament is unavailable.",
        );
        if (!t.entrantIds.includes(actor)) {
          requireThat(
            t.entrantIds.length < t.size,
            409,
            "TOURNAMENT_FULL",
            "This tournament is full.",
          );
          t.entrantIds.push(actor);
        }
      } else t.entrantIds = t.entrantIds.filter((x) => x !== actor);
      t.revision++;
      t.updatedAt = this.now();
      tx.set("tournaments", id, t);
    });
    return this.tournament(actor, id);
  }
  async tournamentInvite(actor: string, id: string, memberId: string) {
    await this.store.transact(async (tx) => {
      const t = await this.getTournament(tx, actor, id);
      requireThat(
        t.hostId === actor && t.status === "registering",
        403,
        "FORBIDDEN",
        "Only the host can invite during registration.",
      );
      await this.active(tx, memberId);
      requireThat(
        !(await this.blocked(tx, actor, memberId)),
        403,
        "UNAVAILABLE",
        "This member is unavailable.",
      );
      await this.rate(tx, actor, "invite", 30);
      t.invitedMemberIds = [...new Set([...t.invitedMemberIds, memberId])];
      requireThat(t.invitedMemberIds.length <= 50, 409, "INVITE_LIMIT", "Too many invitations.");
      t.revision++;
      t.updatedAt = this.now();
      tx.set("tournaments", id, t);
    });
    return this.tournament(actor, id);
  }
  private async createRound(tx: Transaction, t: TournamentDoc, ids: string[]) {
    const round = [];
    for (let i = 0; i < ids.length; i += 2) {
      const [a, b] = await Promise.all([this.active(tx, ids[i]), this.active(tx, ids[i + 1])]),
        tableId = `t_${randomUUID()}`;
      const table = this.makeTable(
        tableId,
        a,
        {
          name: `${t.name.slice(0, 20)} · R${t.rounds.length + 1}`,
          target: t.target,
          visibility: "private",
          spectators: t.spectators,
          matchType: t.matchType ?? "casual",
        },
        this.now(),
      );
      table.tournamentId = t.id;
      table.seats.opp = b.id;
      table.memberIds = [a.id, b.id];
      table.status = "playing";
      table.gameNo = 1;
      table.game = freshGame({ you: a.displayName, opp: b.displayName }, t.target);
      tx.set("tables", tableId, table);
      round.push({
        id: `${t.id}_${t.rounds.length}_${i / 2}`,
        tableId,
        playerIds: [a.id, b.id] as [string, string],
        winnerId: null,
        scores: null,
      });
    }
    return round;
  }
  async startTournament(actor: string, id: string) {
    await this.store.transact(async (tx) => {
      const t = await this.getTournament(tx, actor, id);
      requireThat(t.hostId === actor, 403, "FORBIDDEN", "Only the host can start.");
      if (t.status === "running" || t.status === "complete") return;
      requireThat(
        t.status === "registering",
        409,
        "REGISTRATION_CLOSED",
        "This tournament was cancelled.",
      );
      requireThat(t.entrantIds.length === t.size, 409, "NOT_FULL", "Wait for every seat to fill.");
      t.rounds = [{ matches: await this.createRound(tx, t, secureShuffle(t.entrantIds)) }];
      t.status = "running";
      t.revision++;
      t.updatedAt = this.now();
      tx.set("tournaments", id, t);
    });
    return this.tournament(actor, id);
  }
  async cancelTournament(actor: string, id: string) {
    await this.store.transact(async (tx) => {
      const event = await this.getTournament(tx, actor, id);
      requireThat(
        event.hostId === actor,
        403,
        "FORBIDDEN",
        "Only the host can cancel registration.",
      );
      if (event.status === "cancelled") return;
      requireThat(
        event.status === "registering",
        409,
        "TOURNAMENT_STARTED",
        "A tournament can only be cancelled before it starts.",
      );
      event.status = "cancelled";
      event.revision++;
      event.updatedAt = this.now();
      // Retain entrants and invitations so everyone affected can read the final state.
      tx.set("tournaments", id, event);
    });
    return this.tournament(actor, id);
  }
  private async advanceTournament(tx: Transaction, table: TableDoc) {
    const t = await tx.get<TournamentDoc>("tournaments", table.tournamentId!);
    if (!t || t.status !== "running" || !table.game?.winner) return;
    const round = t.rounds[t.rounds.length - 1].matches,
      match = round.find((m) => m.tableId === table.id);
    if (!match || match.winnerId) return;
    match.winnerId = table.seats[table.game.winner]!;
    match.scores = [scoreOf(table.game, "you"), scoreOf(table.game, "opp")];
    if (round.every((m) => m.winnerId)) {
      const winners = round.map((m) => m.winnerId!);
      if (winners.length === 1) {
        t.status = "complete";
        t.championId = winners[0];
      } else t.rounds.push({ matches: await this.createRound(tx, t, winners) });
    }
    t.revision++;
    t.updatedAt = this.now();
    tx.set("tournaments", t.id, t);
  }
}
