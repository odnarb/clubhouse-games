import { randomUUID } from "node:crypto";
import { nextTournamentRound, openingTournamentPairs, tournamentMatchName, tournamentTableName } from "../shared/tournament-bracket";
import { memberName } from "./member-name";
import { seatRecovery, type TablePresence } from "./seat-presence";
import { scoreOf } from "../src/game/engine";
import { DEFAULT_TOURNAMENT_RULES, sameTournamentRules } from "../shared/table-rules";
import { canScheduleTournament, type MembershipPlanTier } from "../shared/membership-plans";
import type {
  Member,
  Tournament,
  CreateTournamentInput,
  TournamentScheduleInput,
  TournamentRulesInput,
} from "../shared/protocol";
import type { ClubAccess } from "./access";
import { bool, requestId, requireThat, text } from "./errors";
import { creationFingerprints, hash } from "./ids";
import type { TableDoc, TournamentDoc } from "./model";
import { requestReader, type Reader, type Store, type Transaction } from "./store";
import { visibleRecent } from "./discovery";
import { freshGame, makeTable, matchType, secureShuffle, tournamentRules, validateLegacyAutoGo, visibility } from "./table-setup";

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
  requireThat(Date.parse(value) % (5 * 60_000) === 0, 400, "INVALID_START_TIME",
    "Choose a start time in five-minute increments.");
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
              ...(t.hostId === actor && t.status === "running" && !m.winnerId && {
                recovery: seatRecovery(await reader.get<TablePresence>("tablePresence", m.tableId), 1, true, Date.parse(this.now())),
              }),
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
      elimination: t.elimination ?? "single",
      target: t.target,
      spectators: t.spectators,
      matchType: t.matchType ?? "casual",
      ...(t.rules && { rules: t.rules }),
      autoGo: true,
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
    validateLegacyAutoGo(input.autoGo);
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
    requireThat(input.elimination === undefined || input.elimination === "single" || input.elimination === "double",
      400, "INVALID_INPUT", "Choose single or double elimination.");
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
        elimination: input.elimination ?? "single",
        target: input.target,
        spectators: bool(input.spectators, "Spectators"),
        matchType: matchType(input.matchType),
        rules: input.rules === undefined ? DEFAULT_TOURNAMENT_RULES : tournamentRules(input.rules),
        autoGo: true,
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
        const existing = await tx.get<TournamentDoc>("tournaments", id);
        const options = {
          name: t.name,
          size: t.size,
          ...(t.elimination === "double" && { elimination: t.elimination }),
          target: t.target,
          visibility: t.visibility,
          spectators: t.spectators,
          entryFee: 0,
          ...(scheduledStartAt ? { scheduledStartAt } : {}),
        };
        const fingerprints = creationFingerprints({ ...options, rules: t.rules },
          input.rules === undefined ? options : undefined);
        if (existing) {
          requireThat(
            existing.hostId === actor && !!existing.creationFingerprint && fingerprints.includes(existing.creationFingerprint),
            409,
            "IDEMPOTENCY_CONFLICT",
            "That creation request has already been used with different tournament options.",
          );
          return;
        }
        t.creationFingerprint = fingerprints[0];
      }
      if (scheduledStartAt) requireFutureStart(scheduledStartAt, host.membership.tier, this.now());
      await this.access.rate(tx, actor, "tournament", 3);
      tx.set("tournaments", id, t);
    });
    return this.get(actor, id);
  }
  async setRules(actor: string, id: string, input: TournamentRulesInput) {
    validateLegacyAutoGo(input.autoGo);
    const rules = tournamentRules(input.rules);
    requireThat(Number.isSafeInteger(input.revision) && input.revision >= 1, 400, "INVALID_INPUT", "Supply the current tournament revision.");
    await this.store.transact(async (tx) => {
      const t = await this.access.getTournament(tx, actor, id);
      requireThat(t.hostId === actor, 403, "FORBIDDEN", "Only the host can change tournament rules.");
      const unchanged = sameTournamentRules(t.rules, rules);
      // A save response can be lost just before the host starts the event.
      if (unchanged && input.revision < t.revision) return;
      requireThat(t.status === "registering", 409, "RULES_LOCKED", "Rules can only change during registration.");
      requireThat(t.revision === input.revision, 409, "REVISION_CONFLICT", "The tournament changed. Reopen the rules to use the latest settings.");
      if (unchanged) return;
      t.rules = rules;
      t.autoGo = true;
      t.revision++;
      t.updatedAt = this.now();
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
  private async createRound(tx: Transaction, t: TournamentDoc, pairs: [string, string][]) {
    const round = [];
    for (const [i, [first, second]] of pairs.entries()) {
      const [a, b] = await Promise.all([
          this.access.active(tx, first),
          this.access.active(tx, second),
        ]),
        tableId = `t_${randomUUID()}`;
      const stageName = tournamentMatchName(t.size, t.elimination, t.rounds.length, i);
      const table = makeTable(
        tableId,
        a,
        {
          name: tournamentTableName(t.name, stageName),
          target: t.target,
          visibility: "private",
          spectators: t.spectators,
          matchType: t.matchType ?? "casual",
          ...(t.rules && { rules: t.rules }),
          autoGo: true,
        },
        this.now(),
      );
      table.tournamentId = t.id;
      table.seats.opp = b.id;
      table.memberIds = [a.id, b.id];
      table.status = "playing";
      table.gameNo = 1;
      table.game = freshGame(table, { you: memberName(a), opp: memberName(b) });
      tx.set("tables", tableId, table);
      round.push({
        id: `${t.id}_${t.rounds.length}_${i}`,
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
      const pairs = openingTournamentPairs(secureShuffle(t.entrantIds));
      t.rounds = [{ matches: await this.createRound(tx, t, pairs) }];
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
    const next = nextTournamentRound(t.size, t.elimination, t.entrantIds, t.rounds.map(r =>
      r.matches.map(m => ({ a: m.playerIds[0], b: m.playerIds[1], winner: m.winnerId }))));
    if (next.status === "complete") {
      t.status = "complete";
      t.championId = next.champion;
    } else if (next.status === "play") t.rounds.push({ matches: await this.createRound(tx, t, next.pairs) });
    t.revision++;
    t.updatedAt = this.now();
    tx.set("tournaments", t.id, t);
  }
}
