import { randomUUID } from "node:crypto";
import { scoreOf } from "../src/game/engine";
import { canScheduleTournament, type MembershipPlanTier } from "../shared/membership-plans";
import type {
  Member,
  Tournament,
  CreateTournamentInput,
  TournamentScheduleInput,
} from "../shared/protocol";
import type { ClubAccess } from "./access";
import { bool, requestId, requireThat, text } from "./errors";
import { hash } from "./ids";
import type { TableDoc, TournamentDoc } from "./model";
import { requestReader, type Reader, type Store, type Transaction } from "./store";
import { visibleRecent } from "./discovery";
import { freshGame, makeTable, matchType, secureShuffle, visibility } from "./table-setup";

function startTime(value: unknown): string | null {
  if (value === null) return null;
  requireThat(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString() === value,
    400,
    "INVALID_START_TIME",
    "Choose a valid date and time.",
  );
  return value;
}

function requireFutureStart(value: string, tier: MembershipPlanTier, now: string) {
  requireThat(
    canScheduleTournament(tier),
    403,
    "ORGANIZER_MEMBERSHIP_REQUIRED",
    "Scheduled starts are included with Club membership.",
  );
  requireThat(value > now, 400, "INVALID_START_TIME", "Choose a start time in the future.");
}

export class ClubTournaments {
  constructor(
    private readonly store: Store,
    private readonly access: ClubAccess,
    private readonly now: () => string,
  ) {}

  async get(
    actor: string,
    id: string,
    reader: Reader = requestReader(this.store),
  ): Promise<Tournament> {
    return this.projectTournament(
      reader,
      actor,
      await this.access.getTournament(reader, actor, id),
    );
  }
  private async projectTournament(
    reader: Reader,
    actor: string,
    t: TournamentDoc,
  ): Promise<Tournament> {
    const member = async (id: string) =>
      this.access.publicMember(await this.access.member(reader, id));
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
      scheduledStartAt: t.scheduledStartAt ?? null,
      scheduleRevision: t.scheduleRevision ?? 0,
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
      canStart:
        t.hostId === actor &&
        t.status === "registering" &&
        t.entrantIds.length === t.size &&
        (!t.scheduledStartAt || t.scheduledStartAt <= this.now()),
    };
  }
  async list(actor: string) {
    const reader = requestReader(this.store);
    await this.access.active(reader, actor);
    const tournaments = await visibleRecent<TournamentDoc>(reader, "tournaments", [], 200, (t) =>
      this.access.canViewTournament(reader, t, actor),
    );
    const result: Tournament[] = [];
    for (const tournament of tournaments)
      result.push(await this.projectTournament(reader, actor, tournament));
    return result;
  }
  async create(actor: string, input: CreateTournamentInput) {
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
    const scheduledStartAt = startTime(input.scheduledStartAt ?? null);
    const creationRequest = input.requestId === undefined ? null : requestId(input.requestId);
    const id = creationRequest
        ? `tr_${hash(`tournament:${actor}:${creationRequest}`).slice(0, 40)}`
        : `tr_${randomUUID()}`,
      at = this.now();
    await this.store.transact(async (tx) => {
      const host = await this.access.active(tx, actor);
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
        scheduledStartAt,
        scheduleRevision: 0,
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
            ...(scheduledStartAt ? { scheduledStartAt } : {}),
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
      if (scheduledStartAt) requireFutureStart(scheduledStartAt, host.membership.tier, this.now());
      await this.access.rate(tx, actor, "tournament", 3);
      tx.set("tournaments", id, t);
    });
    return this.get(actor, id);
  }
  async setSchedule(actor: string, id: string, input: TournamentScheduleInput) {
    const next = startTime(input.scheduledStartAt);
    const expected = input.scheduleRevision;
    requireThat(
      Number.isSafeInteger(expected) && expected >= 0,
      400,
      "INVALID_INPUT",
      "Supply the current schedule revision.",
    );
    await this.store.transact(async (tx) => {
      const t = await this.access.getTournament(tx, actor, id);
      requireThat(t.hostId === actor, 403, "FORBIDDEN", "Only the host can change the start time.");
      const revision = t.scheduleRevision ?? 0;
      const current = t.scheduledStartAt ?? null;
      if (next === current && (revision === expected || revision === expected + 1)) return;
      requireThat(
        t.status === "registering",
        409,
        "REGISTRATION_CLOSED",
        "Start times can only change during registration.",
      );
      requireThat(
        revision === expected,
        409,
        "SCHEDULE_CONFLICT",
        "The schedule changed. Reopen the editor to use the latest time.",
      );
      const now = this.now();
      if (next) {
        const host = await this.access.member(tx, actor);
        requireFutureStart(next, host.membership.tier, now);
      }
      t.scheduledStartAt = next;
      t.scheduleRevision = revision + 1;
      t.revision++;
      t.updatedAt = now;
      tx.set("tournaments", id, t);
    });
    return this.get(actor, id);
  }
  async setRegistration(actor: string, id: string, register: boolean) {
    await this.store.transact(async (tx) => {
      const t = await this.access.getTournament(tx, actor, id);
      requireThat(
        t.status === "registering",
        409,
        "REGISTRATION_CLOSED",
        "Registration has closed.",
      );
      requireThat(
        register || t.hostId !== actor,
        409,
        "HOST_SEAT_REQUIRED",
        "The host holds a seat. Cancel the tournament to close registration.",
      );
      if (register === t.entrantIds.includes(actor)) return;
      if (register) {
        requireThat(
          !(await this.access.blocked(tx, actor, t.hostId)),
          403,
          "UNAVAILABLE",
          "This tournament is unavailable.",
        );
        requireThat(
          t.entrantIds.length < t.size,
          409,
          "TOURNAMENT_FULL",
          "This tournament is full.",
        );
        t.entrantIds.push(actor);
      } else t.entrantIds = t.entrantIds.filter((x) => x !== actor);
      t.revision++;
      t.updatedAt = this.now();
      tx.set("tournaments", id, t);
    });
    return this.get(actor, id);
  }
  async invite(actor: string, id: string, memberId: string) {
    await this.store.transact(async (tx) => {
      const t = await this.access.getTournament(tx, actor, id);
      requireThat(
        t.hostId === actor && t.status === "registering",
        403,
        "FORBIDDEN",
        "Only the host can invite during registration.",
      );
      await this.access.active(tx, memberId);
      requireThat(
        !(await this.access.blocked(tx, actor, memberId)),
        403,
        "UNAVAILABLE",
        "This member is unavailable.",
      );
      await this.access.rate(tx, actor, "invite", 30);
      t.invitedMemberIds = [...new Set([...t.invitedMemberIds, memberId])];
      requireThat(t.invitedMemberIds.length <= 50, 409, "INVITE_LIMIT", "Too many invitations.");
      t.revision++;
      t.updatedAt = this.now();
      tx.set("tournaments", id, t);
    });
    return this.get(actor, id);
  }
  private async createRound(tx: Transaction, t: TournamentDoc, ids: string[]) {
    const round = [];
    for (let i = 0; i < ids.length; i += 2) {
      const [a, b] = await Promise.all([
          this.access.active(tx, ids[i]),
          this.access.active(tx, ids[i + 1]),
        ]),
        tableId = `t_${randomUUID()}`;
      const table = makeTable(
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
  async start(actor: string, id: string) {
    await this.store.transact(async (tx) => {
      const t = await this.access.getTournament(tx, actor, id);
      requireThat(t.hostId === actor, 403, "FORBIDDEN", "Only the host can start.");
      if (t.status === "running" || t.status === "complete") return;
      requireThat(
        t.status === "registering",
        409,
        "REGISTRATION_CLOSED",
        "This tournament was cancelled.",
      );
      requireThat(t.entrantIds.length === t.size, 409, "NOT_FULL", "Wait for every seat to fill.");
      requireThat(
        !t.scheduledStartAt || t.scheduledStartAt <= this.now(),
        409,
        "TOO_EARLY",
        "Wait until the scheduled start time.",
      );
      t.rounds = [{ matches: await this.createRound(tx, t, secureShuffle(t.entrantIds)) }];
      t.status = "running";
      t.revision++;
      t.updatedAt = this.now();
      tx.set("tournaments", id, t);
    });
    return this.get(actor, id);
  }
  async cancel(actor: string, id: string) {
    await this.store.transact(async (tx) => {
      const event = await this.access.getTournament(tx, actor, id);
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
    return this.get(actor, id);
  }
  async advance(tx: Transaction, table: TableDoc) {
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
