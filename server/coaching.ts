import { advisePosition, type CoachPosition } from "../src/game/coach";
import { dailyDeal, reviewDiscard, validDiscard } from "../src/game/discard-review";
import type { GameState, Player } from "../src/game/engine";
import { MONTHLY_COACH_ALLOWANCE } from "../shared/membership-plans";
import type {
  CoachRequest,
  CoachResponse,
  CoachUsage,
  CoachNotebook,
  CoachNotebookEntry,
  CoachGameReview,
} from "../shared/protocol";
import type { ClubAccess } from "./access";
import { bool, notFound, requestId, requireThat, text, validateId } from "./errors";
import { hash } from "./ids";
import type {
  CoachAnalysisDoc,
  CoachUsageDoc,
  CoachDecisionDoc,
  RecordDoc,
  TableDoc,
  MemberDoc,
} from "./model";
import type { Filter, Reader, Store } from "./store";
import { seatOf } from "./table-setup";

// This deliberately excludes the opponent hand, deck and unshown crib.
export function coachPosition(game: GameState, seat: Player): CoachPosition {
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
export function coachDecisionId(actor: string, table: TableDoc, position: CoachPosition) {
  return `${actor}_${hash(JSON.stringify({ tableId: table.id, gameNo: table.gameNo, hand: table.game!.hand, position }))}`;
}

export function casualDiscardRecord(record: RecordDoc, table: TableDoc | undefined | null) {
  if (record.casualForReview === false || (record.matchType ?? "casual") !== "casual") return false;
  if (table && (table.rules || table.tournamentId || (table.matchType ?? "casual") !== "casual")) return false;
  return record.casualForReview === true || table?.gameNo === record.gameNo;
}

export class ClubCoaching {
  constructor(
    private readonly store: Store,
    private readonly access: ClubAccess,
    private readonly now: () => string,
  ) {}

  async dailyStatus(actor: string) {
    const member = await this.access.active(this.store, actor);
    const day = this.now().slice(0, 10);
    return { day, cardIds: member.dailyDiscard?.day === day ? member.dailyDiscard.cardIds : null };
  }

  async submitDaily(actor: string, input: { day?: unknown; cardIds?: unknown }) {
    return this.store.transact(async tx => {
      const member = await this.access.active(tx, actor);
      const day = this.now().slice(0, 10);
      requireThat(input.day === day, 409, "DAILY_CHANGED", "A new daily hand is ready. Reopen Daily discard.");
      requireThat(validDiscard(dailyDeal(day).cards, input.cardIds), 400, "INVALID_INPUT", "Choose two of today's six cards.");
      if (member.dailyDiscard?.day === day) return member.dailyDiscard;
      const answer = { day, cardIds: [...input.cardIds].sort() };
      tx.set<MemberDoc>("members", actor, { ...member, dailyDiscard: answer });
      return answer;
    });
  }

  async discardReview(actor: string, recordId: string, handNumber: unknown) {
    if (!/^[\w-]{1,250}$/.test(recordId)) throw notFound();
    const number = Number(handNumber);
    requireThat(Number.isSafeInteger(number) && number >= 1, 400, "INVALID_INPUT", "Choose a saved hand.");
    const position = await this.store.transact(async tx => {
      await this.requireNotebook(tx, actor);
      const record = await tx.get<RecordDoc>("matchRecords", recordId);
      if (!record || record.memberId !== actor) throw notFound();
      const table = await tx.get<TableDoc>("tables", record.tableId);
      requireThat(casualDiscardRecord(record, table), 403, "COACH_CASUAL_ONLY", "Discard review is available for completed casual games.");
      const row = record.scorecard?.find(hand => hand.number === number);
      const dealt = row?.cards?.dealt;
      const discard = row?.cards?.discarded?.map(card => card.id);
      requireThat(row && dealt?.length === 6 && validDiscard(dealt, discard), 404, "REVIEW_UNAVAILABLE", "This hand has no saved discard.");
      await this.access.rate(tx, actor, "discard-review", 30);
      return { dealt, discard, ownCrib: row.dealer === "you" };
    });
    return reviewDiscard(position.dealt, position.discard, position.ownCrib);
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

  async usage(actor: string): Promise<CoachUsage> {
    const member = await this.access.active(this.store, actor),
      at = this.now();
    const ledger = await this.store.get<CoachUsageDoc>("coachUsage", `${actor}_${at.slice(0, 7)}`);
    return this.usageFor(member, ledger?.used ?? 0, at);
  }

  async advise(actor: string, id: string, input: CoachRequest): Promise<CoachResponse> {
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
      const member = await this.access.active(tx, actor);
      const table = await this.access.getTable(tx, actor, id);
      const seat = seatOf(table, actor);
      requireThat(
        seat,
        403,
        "COACH_PLAYER_ONLY",
        "The coach is available only to a player seated at this table.",
      );
      requireThat(
        !table.tournamentId && !table.rules,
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
      await this.access.rate(tx, actor, "coach", 12);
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
    const member = await this.access.active(reader, actor);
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
    if (table && (table.tournamentId || table.rules || (table.matchType ?? "casual") !== "casual")) return null;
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

  async notebook(
    actor: string,
    input: { cursor?: unknown; limit?: unknown; bookmarked?: unknown } = {},
  ): Promise<CoachNotebook> {
    await this.requireNotebook(this.store, actor);
    return this.notebookPage(actor, input);
  }

  async updateNote(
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
      await this.access.rate(tx, actor, "notebook", 30);
      const saved = {
        ...doc,
        note: note ?? doc.note ?? "",
        bookmarked: bookmarked ?? doc.bookmarked ?? false,
      };
      tx.set("coachAnalyses", id, saved);
      return { ...entry, note: saved.note, bookmarked: saved.bookmarked };
    });
  }

  async gameReview(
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
      !table?.tournamentId && !table?.rules &&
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
}
