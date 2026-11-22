import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";
import { GameService } from "../../server/service";
import { registerPrivacyConformance } from "./privacy-conformance";
import type { Store } from "../../server/store";
import type { CreateTableInput, CreateTournamentInput, TableSnapshot } from "../../shared/protocol";
import type {
  CoachAnalysisDoc,
  InviteDoc,
  MemberDoc,
  TableDoc,
  TournamentDoc,
} from "../../server/model";
import { chooseDiscard, choosePlay } from "../../src/game/ai";
import { runMaintenance } from "../../server/maintenance";
import { OperatorService } from "../../server/operator-service";
import { advisePosition } from "../../src/game/coach";

const rid = () => randomUUID();
const isCode = (code: string) => (error: any) => error?.code === code;
export function registerConformance(
  label: string,
  storeFactory: (t: TestContext) => Promise<Store>,
) {
  registerPrivacyConformance(label, storeFactory);
  async function fixture(t: TestContext, count = 4) {
    const store = await storeFactory(t);
    let time = Date.parse("2026-11-20T18:00:00Z");
    const service = new GameService(store, () => new Date(time).toISOString());
    const ids = [];
    for (let i = 0; i < count; i++)
      ids.push(await service.provision({ subject: `auth0|${i}-${rid()}`, name: `Player ${i}` }));
    return {
      store,
      service,
      ids,
      advance: (ms = 2000) => {
        time += ms;
      },
    };
  }
  async function activeTable(
    f: Awaited<ReturnType<typeof fixture>>,
    target: 61 | 121 = 61,
    privacy: "public" | "private" = "public",
  ) {
    const [a, b] = f.ids,
      t = await f.service.createTable(a, {
        name: "Conformance table",
        target,
        visibility: privacy,
        spectators: true,
      });
    if (privacy === "private") {
      const invitation = await f.service.invite(a, t.id, b);
      await f.service.respondInvite(b, invitation.id, true);
    } else await f.service.join(b, t.id, { requestId: rid(), revision: t.revision });
    return t.id;
  }

  async function testTier(
    f: Awaited<ReturnType<typeof fixture>>,
    actor: string,
    tier: MemberDoc["membership"]["tier"],
  ) {
    await f.store.transact(async (tx) => {
      const member = (await tx.get<MemberDoc>("members", actor))!;
      tx.set("members", actor, { ...member, membership: { ...member.membership, tier } });
    });
  }

  test(`${label}: match archives and club styles follow the signed-in member's current tier`, async (t) => {
    const f = await fixture(t, 2),
      [a, b] = f.ids;
    await assert.rejects(
      f.service.updateMe(a, { settings: { felt: "spruce" } }),
      isCode("CLUB_STYLE_REQUIRED"),
    );
    await testTier(f, a, "club");
    assert.equal(
      (await f.service.updateMe(a, { settings: { felt: "spruce" } })).settings.felt,
      "spruce",
    );
    const completedAt = "2026-11-21T10:00:00.000Z";
    await f.store.transact(async (tx) => {
      for (let i = 0; i < 102; i++) {
        const id = `record-${String(i).padStart(3, "0")}`;
        tx.set("matchRecords", id, {
          id,
          memberId: a,
          opponentId: b,
          tableId: "table",
          gameNo: i + 1,
          you: 61,
          them: 45,
          won: true,
          skunk: false,
          reason: "completed",
          completedAt,
        });
      }
    });
    const first = await f.service.history(a);
    const second = await f.service.history(a, first.nextCursor);
    const last = await f.service.history(a, second.nextCursor);
    assert.equal(first.history.length, 50);
    assert.equal(second.history.length, 50);
    assert.equal(last.history.length, 2);
    assert.equal(last.nextCursor, null);
    assert.equal(
      new Set([...first.history, ...second.history, ...last.history].map((r) => r.id)).size,
      102,
    );
    await testTier(f, b, "pro");
    await assert.rejects(f.service.history(b, first.nextCursor), isCode("INVALID_CURSOR"));
    await testTier(f, a, "free");
    assert.equal((await f.service.me(a)).settings.felt, "green");
    assert.equal((await f.service.history(a)).nextCursor, null);
    await assert.rejects(f.service.history(a, first.nextCursor), isCode("CLUB_HISTORY_REQUIRED"));
  });

  test(`${label}: coaching checks membership, seating, tournament exclusion and turn before charging`, async (t) => {
    const f = await fixture(t, 3),
      [a, b, spectator] = f.ids;
    const id = await activeTable(f),
      table = await f.service.table(a, id);
    await assert.rejects(
      f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision }),
      isCode("COACH_MEMBERSHIP_REQUIRED"),
    );
    await f.service.updateMe(a, { membership: { tier: "pro" } });
    assert.equal(
      (await f.service.me(a)).membership.tier,
      "free",
      "clients cannot grant coaching to themselves",
    );
    await testTier(f, a, "plus");
    await testTier(f, spectator, "pro");
    await assert.rejects(
      f.service.coaching.advise(spectator, id, { requestId: rid(), revision: table.revision }),
      isCode("COACH_PLAYER_ONLY"),
    );
    await assert.rejects(
      f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision - 1 }),
      isCode("STALE_REVISION"),
    );
    await f.store.transact(async (tx) => {
      const doc = (await tx.get<TableDoc>("tables", id))!;
      tx.set("tables", id, { ...doc, tournamentId: "tournament-coach-exclusion" });
    });
    await assert.rejects(
      f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision }),
      isCode("COACH_TOURNAMENT_DISABLED"),
    );
    await f.store.transact(async (tx) => {
      const doc = (await tx.get<TableDoc>("tables", id))!;
      tx.set("tables", id, { ...doc, tournamentId: null, matchType: "rated" });
    });
    await assert.rejects(
      f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision }),
      isCode("COACH_CASUAL_ONLY"),
    );
    await f.store.transact(async (tx) => {
      const doc = (await tx.get<TableDoc>("tables", id))!;
      tx.set("tables", id, { ...doc, matchType: "casual" });
    });
    await f.service.action(a, id, {
      requestId: rid(),
      revision: table.revision,
      action: { type: "discard", cardIds: table.game!.ownHand.slice(0, 2).map((card) => card.id) },
    });
    const after = await f.service.table(a, id);
    await assert.rejects(
      f.service.coaching.advise(a, id, { requestId: rid(), revision: after.revision }),
      isCode("COACH_NO_ACTION"),
    );
    assert.equal((await f.service.coaching.usage(a)).used, 0);
    const opponent = await f.service.table(b, id);
    await f.service.action(b, id, {
      requestId: rid(),
      revision: opponent.revision,
      action: {
        type: "discard",
        cardIds: opponent.game!.ownHand.slice(0, 2).map((card) => card.id),
      },
    });
    const pegging = await f.service.table(a, id);
    const notTurn = pegging.game!.turn === pegging.seat ? b : a;
    await testTier(f, notTurn, "plus");
    await assert.rejects(
      f.service.coaching.advise(notTurn, id, { requestId: rid(), revision: pegging.revision }),
      isCode("COACH_NO_ACTION"),
    );
  });

  test(`${label}: coach quotas are atomic, retries idempotent, and allowances reset by UTC month`, async (t) => {
    const f = await fixture(t, 2),
      [a] = f.ids,
      id = await activeTable(f);
    await testTier(f, a, "plus");
    const table = await f.service.table(a, id),
      input = { requestId: rid(), revision: table.revision };
    const results = await Promise.all([
      f.service.coaching.advise(a, id, input),
      f.service.coaching.advise(a, id, input),
      f.service.coaching.advise(a, id, input),
    ]);
    assert(results.every((result) => result.usage.used === 1));
    assert.equal((await f.service.coaching.usage(a)).remaining, 19);
    await assert.rejects(
      f.service.coaching.advise(a, id, { ...input, revision: table.revision + 1 }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    await f.store.transact(async (tx) => {
      tx.set("coachUsage", `${a}_2026-11`, {
        id: `${a}_2026-11`,
        memberId: a,
        month: "2026-11",
        used: 19,
      });
    });
    const race = await Promise.allSettled([
      f.service.coaching.advise(a, id, { ...input, requestId: rid() }),
      f.service.coaching.advise(a, id, { ...input, requestId: rid() }),
    ]);
    assert.equal(race.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(
      (race.find((result) => result.status === "rejected") as PromiseRejectedResult).reason.code,
      "COACH_LIMIT_REACHED",
    );
    assert.equal((await f.service.coaching.usage(a)).used, 20);
    assert.equal(
      (await f.service.coaching.advise(a, id, input)).usage.used,
      20,
      "a retry at the limit does not spend again",
    );
    await testTier(f, a, "pro");
    assert.equal((await f.service.coaching.usage(a)).remaining, 80);
    f.advance(31 * 86400000);
    const reset = await f.service.coaching.usage(a);
    assert.equal(reset.month, "2026-12");
    assert.equal(reset.remaining, 100);
    assert.equal(reset.resetsAt, "2027-01-01T00:00:00.000Z");
    assert.equal(
      (await f.service.coaching.advise(a, id, input)).usage.used,
      0,
      "an old response replay in a new month remains free",
    );
  });

  test(`${label}: coach output is derived only from the player's authorized cards and never changes the game`, async (t) => {
    const f = await fixture(t, 2),
      [a] = f.ids,
      id = await activeTable(f);
    await testTier(f, a, "plus");
    const snapshot = await f.service.table(a, id),
      before = await f.store.get<TableDoc>("tables", id);
    const input = { requestId: rid(), revision: snapshot.revision };
    const result = await f.service.coaching.advise(a, id, input);
    assert.deepEqual(
      result.advice,
      advisePosition({
        phase: "discard",
        ownHand: snapshot.game!.ownHand,
        ownCrib: snapshot.game!.dealer === snapshot.seat,
        count: 0,
        sequence: [],
        previous: [],
        starter: null,
      }),
    );
    assert.deepEqual(await f.store.get<TableDoc>("tables", id), before);
    assert(!JSON.stringify(result).includes('"hands"'));
    assert(!JSON.stringify(result).includes('"deck"'));
    assert(!JSON.stringify(result).includes('"authSubject"'));
    assert.equal(result.revision, snapshot.revision);
    assert(
      result.advice.cardIds.every((value) =>
        snapshot.game!.ownHand.some((card) => card.id === value),
      ),
    );
    const exported = await f.service.exportData(a);
    assert.equal(exported.coaching.usage[0].used, 1);
    assert.deepEqual(exported.coaching.analyses[0].response, result);
    assert.equal((await f.service.exportData(f.ids[1])).coaching.analyses.length, 0);
    await f.store.transact(async (tx) =>
      tx.set("tables", id, { ...before!, tournamentId: "now-a-tournament" }),
    );
    await assert.rejects(
      f.service.coaching.advise(a, id, input),
      isCode("COACH_TOURNAMENT_DISABLED"),
      "cached advice cannot bypass a tournament prohibition",
    );
    await f.store.transact(async (tx) =>
      tx.set("tables", id, { ...before!, seats: { you: null, opp: f.ids[1] } }),
    );
    await assert.rejects(
      f.service.coaching.advise(a, id, input),
      isCode("COACH_PLAYER_ONLY"),
      "cached advice is not returned after losing a seat",
    );
  });

  test(`${label}: private Pro notebook supports notes, bookmarks and stable bounded pages without spending quota`, async (t) => {
    const f = await fixture(t, 3),
      [a, b, outsider] = f.ids,
      id = await activeTable(f);
    await assert.rejects(f.service.coaching.notebook(a), isCode("NOTEBOOK_MEMBERSHIP_REQUIRED"));
    await testTier(f, a, "plus");
    const table = await f.service.table(a, id);
    await f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision });
    await assert.rejects(f.service.coaching.notebook(a), isCode("NOTEBOOK_MEMBERSHIP_REQUIRED"));
    await testTier(f, a, "pro");
    await testTier(f, b, "pro");
    await testTier(f, outsider, "pro");
    for (let index = 0; index < 4; index++)
      await f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision });
    await f.service.coaching.advise(b, id, { requestId: rid(), revision: table.revision });
    const usage = await f.service.coaching.usage(a);
    const first = await f.service.coaching.notebook(a, { limit: "2" });
    const second = await f.service.coaching.notebook(a, { limit: "2", cursor: first.nextCursor });
    const third = await f.service.coaching.notebook(a, { limit: "2", cursor: second.nextCursor });
    const all = [...first.entries, ...second.entries, ...third.entries];
    assert.equal(all.length, 5);
    assert.equal(
      new Set(all.map((e) => e.id)).size,
      5,
      "equal timestamps never skip or duplicate entries",
    );
    assert.equal(third.nextCursor, null);
    assert(all.every((e) => e.gameNo === table.gameNo && e.tableId === id));
    assert(all.every((e) => e.ownHand.length === 6 && e.chosenAction === null && !e.completed));
    assert.deepEqual((await f.service.coaching.notebook(outsider)).entries, []);
    await assert.rejects(
      f.service.coaching.updateNote(b, all[0].id, { note: "Someone else's note" }),
      isCode("NOT_FOUND"),
    );
    const saved = await f.service.coaching.updateNote(a, all[0].id, {
      note: "  Save a five for later.  ",
      bookmarked: true,
    });
    assert.equal(saved.note, "Save a five for later.");
    assert.equal(saved.bookmarked, true);
    assert.deepEqual(
      (await f.service.coaching.notebook(a, { bookmarked: "true" })).entries.map((e) => e.id),
      [saved.id],
    );
    await assert.rejects(
      f.service.coaching.notebook(a, { bookmarked: "true", cursor: first.nextCursor }),
      isCode("INVALID_CURSOR"),
    );
    await assert.rejects(
      f.service.coaching.notebook(b, { cursor: first.nextCursor }),
      isCode("INVALID_CURSOR"),
    );
    await assert.rejects(
      f.service.coaching.notebook(a, { cursor: "garbage" }),
      isCode("INVALID_CURSOR"),
    );
    await assert.rejects(f.service.coaching.notebook(a, { limit: "41" }), isCode("INVALID_INPUT"));
    await assert.rejects(
      f.service.coaching.updateNote(a, saved.id, { note: "x".repeat(1001) }),
      isCode("INVALID_INPUT"),
    );
    await assert.rejects(
      f.service.coaching.updateNote(a, saved.id, { bookmarked: "true" }),
      isCode("INVALID_INPUT"),
    );
    await f.service.coaching.updateNote(a, saved.id, { bookmarked: false });
    assert.equal((await f.service.coaching.notebook(a, { bookmarked: "true" })).entries.length, 0);
    assert.deepEqual(await f.service.coaching.usage(a), usage);
    const exported = await f.service.exportData(a);
    assert(exported.coaching.analyses.some((e) => e.note === saved.note));
    assert.equal(exported.coaching.analyses.length, 5);
    await f.store.transact(async (tx) => {
      const member = (await tx.get<MemberDoc>("members", a))!;
      tx.set("members", a, {
        ...member,
        membership: { ...member.membership, status: "suspended" },
      });
    });
    await assert.rejects(f.service.coaching.notebook(a), isCode("MEMBERSHIP_INACTIVE"));
  });

  test(`${label}: saved casual review records accepted own decisions across opponent revisions and rematches`, async (t) => {
    const f = await fixture(t, 3),
      [a, b, spectator] = f.ids,
      id = await activeTable(f);
    await testTier(f, a, "pro");
    await testTier(f, spectator, "pro");
    const table = await f.service.table(a, id);
    const advice = await f.service.coaching.advise(a, id, {
      requestId: rid(),
      revision: table.revision,
    });
    await assert.rejects(
      f.service.coaching.gameReview(a, id, table.gameNo),
      isCode("REVIEW_UNAVAILABLE"),
    );
    await assert.rejects(
      f.service.action(a, id, {
        requestId: rid(),
        revision: table.revision,
        action: { type: "discard", cardIds: ["not-a-card", "invalid"] },
      }),
      isCode("INVALID_MOVE"),
    );
    assert.equal((await f.service.coaching.notebook(a)).entries[0].chosenAction, null);
    const opponent = await f.service.table(b, id);
    await f.service.action(b, id, {
      requestId: rid(),
      revision: opponent.revision,
      action: { type: "discard", cardIds: opponent.game!.ownHand.slice(0, 2).map((c) => c.id) },
    });
    const revised = await f.service.table(a, id);
    const input = {
      requestId: rid(),
      revision: revised.revision,
      action: { type: "discard" as const, cardIds: [...advice.advice.cardIds].reverse() },
    };
    await f.service.action(a, id, input);
    await f.service.action(a, id, input);
    const entry = (await f.service.coaching.notebook(a)).entries[0];
    assert.deepEqual(entry.chosenAction, input.action);
    assert.equal(entry.followedRecommendation, true);
    assert.deepEqual(entry.ownHand, table.game!.ownHand);
    const latest = await f.service.table(b, id);
    await f.service.leave(b, id, { requestId: rid(), revision: latest.revision });
    const review = await f.service.coaching.gameReview(a, id, table.gameNo);
    assert.equal(review.coverage, "coached-decisions-only");
    assert.equal(review.summaryScope, "page");
    assert.deepEqual(review.summary, {
      analysedDecisions: 1,
      recordedChoices: 1,
      followedRecommendations: 1,
    });
    assert.equal(review.entries[0].completed, true);
    assert.equal(review.reason, "forfeit");
    assert.equal(review.won, true);
    assert(!JSON.stringify(review).includes('"deck"'));
    assert(!JSON.stringify(review).includes('"hands"'));
    assert(!JSON.stringify(review).includes('"authSubject"'));
    await assert.rejects(
      f.service.coaching.gameReview(spectator, id, table.gameNo),
      isCode("REVIEW_UNAVAILABLE"),
    );
    for (const actor of [a, b]) {
      const finished = await f.service.table(actor, id);
      await f.service.rematch(actor, id, { requestId: rid(), revision: finished.revision });
    }
    assert.equal((await f.service.table(a, id)).gameNo, table.gameNo + 1);
    assert.deepEqual(
      (await f.service.coaching.gameReview(a, id, table.gameNo)).summary,
      review.summary,
    );
    await assert.rejects(
      f.service.coaching.gameReview(a, id, table.gameNo + 1),
      isCode("REVIEW_UNAVAILABLE"),
    );
    assert.deepEqual(
      (await f.service.exportData(a)).coaching.analyses[0].chosenAction,
      input.action,
    );
  });

  test(`${label}: notebook handles legacy advice honestly and cannot expose cached tournament or rated advice`, async (t) => {
    const f = await fixture(t, 2),
      [a, b] = f.ids,
      id = await activeTable(f);
    await testTier(f, a, "pro");
    const table = await f.service.table(a, id);
    await f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision });
    const entry = (await f.service.coaching.notebook(a)).entries[0];
    await f.store.transact(async (tx) => {
      const doc = (await tx.get<CoachAnalysisDoc>("coachAnalyses", entry.id))!;
      const { position, gameNo, decisionId, tableName, note, bookmarked, ...legacy } = doc;
      tx.set("coachAnalyses", doc.id, legacy);
    });
    const legacy = (await f.service.coaching.notebook(a)).entries[0];
    assert.deepEqual(legacy.ownHand, []);
    assert.equal(legacy.gameNo, null);
    assert.equal(legacy.chosenAction, null);
    assert.equal(legacy.followedRecommendation, null);
    assert.equal(legacy.completed, false);
    await f.service.leave(b, id, { requestId: rid(), revision: table.revision });
    for (const change of [
      { tournamentId: "never-coach-tournaments" },
      { tournamentId: null, matchType: "rated" as const },
    ]) {
      await f.store.transact(async (tx) => {
        const doc = (await tx.get<TableDoc>("tables", id))!;
        tx.set("tables", id, { ...doc, ...change });
      });
      assert.equal((await f.service.coaching.notebook(a)).entries.length, 0);
      await assert.rejects(
        f.service.coaching.updateNote(a, entry.id, { note: "No bypass" }),
        isCode("NOT_FOUND"),
      );
      await assert.rejects(
        f.service.coaching.gameReview(a, id, table.gameNo),
        isCode("COACH_CASUAL_ONLY"),
      );
    }
  });

  test(`${label}: fresh memberships, settings and unique handles are server-controlled`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids;
    const me = await f.service.me(a);
    assert.deepEqual(me.stats, { played: 0, won: 0, lost: 0, skunks: 0 });
    assert.equal(me.membership.tier, "free");
    assert.equal(me.membership.role, "member");
    await f.service.updateMe(a, {
      handle: "test_handle",
      displayName: "Alice",
      membership: { role: "admin" },
      settings: { felt: "blue" },
    });
    assert.equal((await f.service.me(a)).membership.role, "member");
    assert.equal((await f.service.me(a)).settings.felt, "blue");
    await assert.rejects(f.service.updateMe(b, { handle: "test_handle" }), isCode("HANDLE_TAKEN"));
    const members = await f.service.searchMembers(b, "test_");
    assert.equal(members[0].id, a);
    assert(!JSON.stringify(members).includes("authSubject"));
    const subject = `auth0|future-${rid()}`;
    const reserved = `player_${f.service.memberId(subject).slice(2, 14)}`;
    await f.service.updateMe(b, { handle: reserved });
    const next = await f.service.provision({ subject });
    assert.notEqual((await f.service.me(next)).member.handle, reserved);
    assert.equal((await f.service.me(b)).member.handle, reserved);
    assert.equal((await f.service.searchMembers(a, reserved))[0].id, b);
  });

  test(`${label}: guided hints default on, upgrade older members and persist explicit choices`, async (t) => {
    const f = await fixture(t, 1),
      [id] = f.ids;
    assert.equal((await f.service.me(id)).settings.hints, true);
    await f.service.updateMe(id, { settings: { hints: false, sound: false, felt: "blue" } });
    assert.equal((await f.service.me(id)).settings.hints, false);
    assert.equal((await f.store.get<MemberDoc>("members", id))!.settings.hints, false);
    for (const hints of ["false", 0, null, {}]) {
      await assert.rejects(
        f.service.updateMe(id, { settings: { hints } }),
        isCode("INVALID_INPUT"),
      );
      assert.equal((await f.service.me(id)).settings.hints, false);
    }
    await f.store.transact(async (tx) => {
      const member = (await tx.get<MemberDoc>("members", id))!;
      const { hints: _oldHints, ...legacySettings } = member.settings;
      tx.set("members", id, { ...member, settings: legacySettings });
    });
    const restored = await f.service.me(id);
    assert.equal(restored.settings.hints, true);
    assert.equal(restored.settings.sound, false);
    assert.equal(restored.settings.felt, "blue");
    await f.service.updateMe(id, { settings: { hints: false } });
    assert.equal((await f.store.get<MemberDoc>("members", id))!.settings.hints, false);
  });

  test(`${label}: table creation retries are normalized, concurrent, actor-scoped and charged once`, async (t) => {
    const f = await fixture(t, 2),
      [host, guest] = f.ids;
    const input: CreateTableInput = {
      requestId: rid(),
      name: "  One evening  ",
      target: 61,
      visibility: "public",
      spectators: true,
    };
    const created = await Promise.all([
      f.service.createTable(host, input),
      f.service.createTable(host, { ...input, name: "One evening" }),
      f.service.createTable(host, input),
    ]);
    assert.equal(new Set(created.map((value) => value.id)).size, 1);
    assert.equal((await f.store.list("tables")).length, 1);
    assert.equal(created[0].name, "One evening");
    assert(!Object.hasOwn(created[0], "creationFingerprint"));
    await assert.rejects(
      f.service.createTable(host, { ...input, target: 121 }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    const rate = (await f.store.list<{ id: string; count: number }>("rateLimits")).find((value) =>
      value.id.startsWith(`${host}_create_`),
    );
    assert.equal(rate!.count, 1);
    await f.service.join(guest, created[0].id, { requestId: rid() });
    const resumed = await f.service.createTable(host, input);
    assert.equal(resumed.id, created[0].id);
    assert.equal(resumed.status, "playing");
    assert.equal(resumed.game!.ownHand.length, 6);
    const otherActor = await f.service.createTable(guest, input);
    assert.notEqual(otherActor.id, created[0].id);
    const { requestId: _key, ...legacy } = input;
    const firstLegacy = await f.service.createTable(host, legacy);
    const secondLegacy = await f.service.createTable(host, legacy);
    assert.notEqual(
      firstLegacy.id,
      secondLegacy.id,
      "clients without a key retain legacy creation behavior",
    );
  });

  test(`${label}: member profiles project real results without exposing private games, blocks or hidden presence`, async (t) => {
    const f = await fixture(t),
      [a, b, viewer] = f.ids;
    const tableId = await activeTable(f);
    const initial = await f.service.memberProfile(viewer, a);
    assert.equal(initial.watchTableId, tableId);
    assert.equal(initial.relationship, "none");
    assert.deepEqual(initial.skill, {
      value: null,
      status: "unrated",
      ratedGames: 0,
      calculation: "not-active",
    });
    assert.equal(initial.sportsmanship.status, "not-active");
    assert.equal(initial.sportsmanship.verifiedOpponents, 0);
    assert.equal(initial.membership.tier, "free");
    for (const field of ["authSubject", "settings", "blockedMemberIds", "role"])
      assert(!JSON.stringify(initial).includes(`"${field}"`));
    const request = await f.service.requestFriend(viewer, a);
    assert.equal((await f.service.memberProfile(viewer, a)).relationship, "outgoing");
    assert.equal((await f.service.memberProfile(a, viewer)).relationship, "incoming");
    await f.service.respondFriend(a, request.id, true);
    assert.equal((await f.service.memberProfile(viewer, a)).relationship, "friend");
    await f.service.updateMe(a, { settings: { showOnline: false } });
    const hidden = await f.service.memberProfile(viewer, a);
    assert.equal(hidden.watchTableId, null);
    assert.equal(hidden.member.online, false);
    assert.equal(hidden.member.lastSeenAt, "");
    await f.service.updateMe(a, { settings: { showOnline: true } });
    await f.service.block(viewer, b, true);
    await assert.rejects(f.service.table(viewer, tableId), isCode("NOT_FOUND"));
    assert.equal(
      (await f.service.tables(viewer, "public")).some((table) => table.id === tableId),
      false,
    );
    assert.equal((await f.service.table(a, tableId)).id, tableId);
    assert.equal(
      (await f.service.memberProfile(viewer, a)).watchTableId,
      null,
      "watch must not reveal a blocked opponent",
    );
    await f.service.block(viewer, b, false);
    await f.service.leave(b, tableId, { requestId: rid() });
    const publicResult = await f.service.memberProfile(viewer, a);
    assert.deepEqual(publicResult.stats, { played: 1, won: 1, lost: 0, skunks: 0 });
    assert.equal(publicResult.recentMatches.length, 1);
    assert.equal(publicResult.recentMatches[0].opponent.id, b);
    assert.equal(publicResult.recentMatches[0].matchType, "casual");
    assert.equal(publicResult.watchTableId, null);
    const privateId = await activeTable(f, 61, "private");
    assert.equal((await f.service.memberProfile(viewer, a)).watchTableId, null);
    await f.service.leave(b, privateId, { requestId: rid() });
    const publicProfile = await f.service.memberProfile(viewer, a);
    assert.equal(
      publicProfile.stats.played,
      2,
      "completed human results remain the aggregate record",
    );
    assert.equal(
      publicProfile.recentMatches.length,
      1,
      "private match detail is viewer-restricted",
    );
    assert(!JSON.stringify(publicProfile).includes(privateId));
    const own = await f.service.memberProfile(a, a);
    assert.equal(own.relationship, "self");
    assert.equal(own.recentMatches.length, 2);
    assert.equal(own.ratedStats.played, 0);
    await f.service.block(viewer, a, true);
    await assert.rejects(f.service.memberProfile(viewer, a), isCode("NOT_FOUND"));
    await f.service.block(viewer, a, false);
    await f.service.block(a, viewer, true);
    await assert.rejects(f.service.memberProfile(viewer, a), isCode("NOT_FOUND"));
    await f.store.transact(async (tx) => {
      const member = (await tx.get<MemberDoc>("members", b))!;
      tx.set("members", b, {
        ...member,
        membership: { ...member.membership, status: "suspended" },
      });
    });
    await assert.rejects(f.service.memberProfile(viewer, b), isCode("NOT_FOUND"));
  });

  test(`${label}: match classification defaults legacy play to casual and rejects unavailable rated play`, async (t) => {
    const f = await fixture(t),
      [a] = f.ids;
    const input: CreateTableInput = {
      name: "Casual table",
      target: 61,
      visibility: "public",
      spectators: true,
    };
    for (const value of [null, "ranked", 1, {}]) {
      await assert.rejects(
        f.service.createTable(a, { ...input, matchType: value } as any),
        isCode("INVALID_INPUT"),
      );
    }
    await assert.rejects(
      f.service.createTable(a, { ...input, matchType: "rated" }),
      isCode("RATING_NOT_ACTIVE"),
    );
    await assert.rejects(
      f.service.tournaments.create(a, { ...input, size: 4, matchType: "rated" }),
      isCode("RATING_NOT_ACTIVE"),
    );
    assert.equal((await f.store.list("tables")).length, 0);
    assert.equal((await f.store.list("tournaments")).length, 0);
    const table = await f.service.createTable(a, { ...input, requestId: rid() });
    assert.equal(table.matchType, "casual");
    await f.store.transact(async (tx) => {
      const stored = (await tx.get<TableDoc>("tables", table.id))!;
      const { matchType: _legacy, ...legacy } = stored;
      tx.set("tables", table.id, legacy);
    });
    assert.equal((await f.service.table(a, table.id)).matchType, "casual");
    const event = await f.service.tournaments.create(a, { ...input, size: 4 });
    assert.equal(event.matchType, "casual");
    assert.equal(
      (await f.service.memberProfile(a, a)).tournamentStats.played,
      0,
      "registration is not a tournament played",
    );
  });

  test(`${label}: tournament creation retries retain identity and final state without charging twice`, async (t) => {
    const f = await fixture(t, 2),
      [host, other] = f.ids;
    const input: CreateTournamentInput = {
      requestId: rid(),
      name: "  One club cup  ",
      target: 61,
      visibility: "private",
      spectators: true,
      size: 4,
    };
    const created = await Promise.all([
      f.service.tournaments.create(host, input),
      f.service.tournaments.create(host, { ...input, name: "One club cup", entryFee: 0 }),
    ]);
    assert.equal(created[0].id, created[1].id);
    assert.equal((await f.store.list("tournaments")).length, 1);
    assert(!Object.hasOwn(created[0], "creationFingerprint"));
    await assert.rejects(
      f.service.tournaments.create(host, { ...input, size: 8 }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    const rate = (await f.store.list<{ id: string; count: number }>("rateLimits")).find((value) =>
      value.id.startsWith(`${host}_tournament_`),
    );
    assert.equal(rate!.count, 1);
    await f.service.tournaments.cancel(host, created[0].id);
    const replay = await f.service.tournaments.create(host, input);
    assert.equal(replay.id, created[0].id);
    assert.equal(replay.status, "cancelled", "a retry must not recreate a cancelled registration");
    assert.notEqual((await f.service.tournaments.create(other, input)).id, created[0].id);
    const { requestId: _key, ...legacy } = input;
    assert.notEqual(
      (await f.service.tournaments.create(host, legacy)).id,
      (await f.service.tournaments.create(host, legacy)).id,
    );
  });

  test(`${label}: scheduled tournaments honor membership, time, host edits and retried requests`, async (t) => {
    const f = await fixture(t),
      [host, ...guests] = f.ids;
    const initial = "2026-11-20T18:15:00.000Z",
      later = "2026-11-20T18:30:00.000Z";
    const input = {
      name: "Evening club cup",
      size: 4,
      target: 61,
      spectators: true,
      visibility: "public",
      requestId: rid(),
      scheduledStartAt: initial,
    } as const;
    await assert.rejects(
      f.service.tournaments.create(host, input),
      isCode("ORGANIZER_MEMBERSHIP_REQUIRED"),
    );
    await testTier(f, host, "club");
    for (const time of ["invalid", "2026-02-31T20:00:00.000Z", "2026-11-20T17:00:00.000Z"])
      await assert.rejects(
        f.service.tournaments.create(host, { ...input, scheduledStartAt: time }),
        isCode("INVALID_START_TIME"),
      );
    const event = await f.service.tournaments.create(host, input);
    assert.equal(event.scheduledStartAt, initial);
    await assert.rejects(
      f.service.tournaments.setRegistration(host, event.id, false),
      isCode("HOST_SEAT_REQUIRED"),
    );
    await assert.rejects(
      f.service.tournaments.create(host, { ...input, scheduledStartAt: later }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    const change = { scheduledStartAt: later, scheduleRevision: 0 };
    await assert.rejects(
      f.service.tournaments.setSchedule(guests[0], event.id, change),
      isCode("FORBIDDEN"),
    );
    for (const guest of guests) await f.service.tournaments.setRegistration(guest, event.id, true);
    const changed = await f.service.tournaments.setSchedule(host, event.id, change);
    assert.equal(changed.scheduleRevision, 1);
    assert.equal(changed.canStart, false);
    assert.equal(
      (await f.service.tournaments.setSchedule(host, event.id, change)).revision,
      changed.revision,
    );
    await assert.rejects(
      f.service.tournaments.setSchedule(host, event.id, { ...change, scheduledStartAt: null }),
      isCode("SCHEDULE_CONFLICT"),
    );
    await assert.rejects(f.service.tournaments.start(host, event.id), isCode("TOO_EARLY"));
    f.advance(30 * 60_000);
    const due = await f.service.tournaments.get(host, event.id);
    assert.equal(due.status, "registering");
    assert.equal(due.canStart, true);
    await testTier(f, host, "free");
    assert.equal((await f.service.tournaments.create(host, input)).scheduledStartAt, later);
    assert.equal((await f.service.tournaments.start(host, event.id)).status, "running");
    await assert.rejects(
      f.service.tournaments.setSchedule(host, event.id, {
        scheduledStartAt: null,
        scheduleRevision: 1,
      }),
      isCode("REGISTRATION_CLOSED"),
    );
  });

  test(`${label}: on-demand tournaments and existing schedules survive a host plan change`, async (t) => {
    const f = await fixture(t, 1),
      [host] = f.ids;
    const event = await f.service.tournaments.create(host, {
      name: "Club gathering",
      size: 4,
      target: 121,
      spectators: true,
      visibility: "public",
    });
    const time = "2026-11-20T20:00:00.000Z";
    assert.equal(event.scheduledStartAt, null);
    for (const [i, tier] of (["club", "plus", "pro"] as const).entries()) {
      await testTier(f, host, tier);
      const change = await f.service.tournaments.setSchedule(host, event.id, {
        scheduledStartAt: time,
        scheduleRevision: i * 2,
      });
      await testTier(f, host, "free");
      await assert.rejects(
        f.service.tournaments.setSchedule(host, event.id, {
          scheduledStartAt: "2026-11-20T21:00:00.000Z",
          scheduleRevision: change.scheduleRevision!,
        }),
        isCode("ORGANIZER_MEMBERSHIP_REQUIRED"),
      );
      assert.equal(
        (
          await f.service.tournaments.setSchedule(host, event.id, {
            scheduledStartAt: null,
            scheduleRevision: change.scheduleRevision!,
          })
        ).scheduledStartAt,
        null,
      );
    }
    await f.service.tournaments.cancel(host, event.id);
    await assert.rejects(
      f.service.tournaments.setSchedule(host, event.id, {
        scheduledStartAt: time,
        scheduleRevision: 6,
      }),
      isCode("REGISTRATION_CLOSED"),
    );
  });

  test(`${label}: discovery finds older visible tables and tournaments beyond full hidden pages`, async (t) => {
    const f = await fixture(t, 2);
    const [viewer, host] = f.ids;
    const options = {
      name: "Discovery",
      visibility: "public",
      target: 61,
      spectators: true,
    } as const;
    const table = await f.service.createTable(viewer, options);
    const event = await f.service.tournaments.create(host, { ...options, size: 4 });
    const tableDoc = (await f.store.get<TableDoc>("tables", table.id))!;
    const tournamentDoc = (await f.store.get<TournamentDoc>("tournaments", event.id))!;
    // Equal timestamps exercise the document-id tiebreaker across two full pages.
    const updatedAt = "2026-11-21T18:00:00.000Z";
    await f.store.transact(async (tx) => {
      for (let i = 0; i < 201; i++) {
        const id = `newer-${i}`;
        tx.set("tables", id, { ...tableDoc, id, updatedAt, tournamentId: event.id });
        tx.set("tournaments", id, { ...tournamentDoc, id, updatedAt, visibility: "private" });
      }
    });
    for (const view of ["public", "mine"])
      assert.deepEqual(
        (await f.service.tables(viewer, view)).map((t) => t.id),
        [table.id],
      );
    assert.deepEqual(
      (await f.service.tournaments.list(viewer)).map((t) => t.id),
      [event.id],
    );
  });

  test(`${label}: private tables, invitations and hidden hands are protected`, async (t) => {
    const f = await fixture(t),
      [a, b, stranger] = f.ids,
      id = await activeTable(f, 61, "private");
    await assert.rejects(f.service.table(stranger, id), isCode("NOT_FOUND"));
    await assert.rejects(f.service.messages(stranger, id), isCode("NOT_FOUND"));
    const pa = await f.service.table(a, id),
      pb = await f.service.table(b, id);
    assert.equal(pa.seat, "you");
    assert.equal(pb.seat, "opp");
    assert.equal(pa.game!.ownHand.length, 6);
    for (const card of pb.game!.ownHand)
      assert(!JSON.stringify(pa).includes(`"id":"${card.id}"`), "opponent card not projected");
    for (const field of ["deck", "hands", "crib", "remaining", "steps"])
      assert(!Object.hasOwn(pa.game!, field), `${field} is private`);
    const publicTable = await f.service.createTable(a, {
      name: "Watch table",
      target: 61,
      visibility: "public",
      spectators: true,
    });
    await f.service.join(b, publicTable.id, { requestId: rid() });
    const watcher = await f.service.table(stranger, publicTable.id);
    assert.equal(watcher.seat, null);
    assert.deepEqual(watcher.game!.ownHand, []);
    assert(!watcher.availableActions.includes("play"));
    await assert.rejects(
      f.service.action(stranger, publicTable.id, {
        requestId: rid(),
        revision: watcher.revision,
        action: { type: "discard", cardIds: ["1S", "2S"] },
      }),
      isCode("NOT_SEATED"),
    );
  });

  test(`${label}: concurrent joins cannot take the same seat; stale and repeated actions are safe`, async (t) => {
    const f = await fixture(t),
      [a, b, c] = f.ids,
      table = await f.service.createTable(a, {
        name: "Last seat",
        target: 61,
        visibility: "public",
        spectators: true,
      });
    const joins = await Promise.allSettled(
      [b, c].map((member) =>
        f.service.join(member, table.id, { requestId: rid(), revision: table.revision }),
      ),
    );
    assert.equal(joins.filter((r) => r.status === "fulfilled").length, 1);
    const joined = await f.service.table(a, table.id),
      cards = joined.game!.ownHand.slice(0, 2).map((card) => card.id);
    const request = {
      requestId: rid(),
      revision: joined.revision,
      action: { type: "discard" as const, cardIds: cards },
    };
    const first = await f.service.action(a, table.id, request),
      second = await f.service.action(a, table.id, request);
    assert.equal(second.revision, first.revision);
    assert.equal(second.game!.ownHand.length, 4);
    await assert.rejects(
      f.service.action(a, table.id, { ...request, action: { type: "go" } }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    await assert.rejects(
      f.service.action(a, table.id, { ...request, requestId: rid() }),
      isCode("REVISION_CONFLICT"),
    );
    await assert.rejects(
      f.service.action(a, table.id, {
        requestId: rid(),
        revision: second.revision,
        action: { type: "go" },
      }),
      isCode("INVALID_MOVE"),
    );
  });

  test(`${label}: two independent players complete a 61-point game, reconnect, count once and rematch`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids,
      id = await activeTable(f);
    let latest: TableSnapshot = await f.service.table(a, id),
      steps = 0;
    while (latest.status === "playing" && steps++ < 1200) {
      for (const actor of [a, b]) {
        f.advance();
        const view = await f.service.table(actor, id),
          g = view.game!;
        let action: any;
        if (view.availableActions.includes("discard"))
          action = {
            type: "discard",
            cardIds: chooseDiscard(g.ownHand, g.dealer === view.seat).map((c) => c.id),
          };
        else if (view.availableActions.includes("play"))
          action = {
            type: "play",
            cardId: choosePlay(
              g.ownHand,
              g.sequence.map((p) => p.card),
              g.count,
            )!.id,
          };
        else if (view.availableActions.includes("go")) action = { type: "go" };
        else if (view.availableActions.includes("continue")) action = { type: "continue" };
        if (action)
          await f.service.action(actor, id, { requestId: rid(), revision: view.revision, action });
      }
      latest = await f.service.table(a, id);
      if (steps === 3) {
        const reconnect = new GameService(f.store);
        const resumed = await reconnect.table(a, id);
        assert.deepEqual(resumed.game!.ownHand, latest.game!.ownHand);
        assert.deepEqual(resumed.scores, latest.scores);
      }
    }
    assert(steps < 1200);
    assert.equal(latest.status, "finished");
    assert.equal(Math.max(latest.scores.you, latest.scores.opp), 61);
    assert.equal((await f.service.me(a)).stats.played, 1);
    assert.equal((await f.service.me(b)).stats.played, 1);
    const records = await Promise.all(
      [a, b].map(async (actor) => {
        const { history } = await f.service.history(actor);
        assert.equal(history.length, 1);
        const record = history[0];
        assert.ok(record.scorecard?.length);
        for (const [column, score] of [
          ["you", record.you],
          ["opp", record.them],
        ] as const) {
          const total: number = record.scorecard.reduce(
            (sum, hand) =>
              sum + Object.values(hand[column]).reduce((points, entry) => points + entry, 0),
            0,
          );
          assert.equal(total, score);
        }
        return record;
      }),
    );
    assert.deepEqual(
      records[0].scorecard!.map((hand) => hand.you),
      records[1].scorecard!.map((hand) => hand.opp),
    );
    assert.equal(
      JSON.stringify(await f.service.memberProfile(a, b)).includes('"scorecard"'),
      false,
    );
    const req = { requestId: rid(), revision: latest.revision };
    const waiting = await f.service.rematch(a, id, req);
    assert.equal(waiting.status, "finished");
    await f.service.rematch(a, id, req);
    const next = await f.service.rematch(b, id, { requestId: rid(), revision: waiting.revision });
    assert.equal(next.status, "playing");
    assert.equal(next.gameNo, 2);
    assert.equal((await f.service.me(a)).stats.played, 1);
  });

  test(`${label}: show acknowledgement cannot skip another player's count or reveal future crib`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids,
      id = await activeTable(f);
    // Reach show through legal network-visible moves; no secret game mutation is needed.
    for (let i = 0; i < 100; i++) {
      let found = false;
      for (const actor of [a, b]) {
        f.advance();
        const v = await f.service.table(actor, id),
          g = v.game!;
        if (g.phase === "show") {
          found = true;
          break;
        }
        let action: any;
        if (v.availableActions.includes("discard"))
          action = { type: "discard", cardIds: g.ownHand.slice(0, 2).map((c) => c.id) };
        if (v.availableActions.includes("play"))
          action = { type: "play", cardId: v.legalCardIds[0] };
        if (v.availableActions.includes("go")) action = { type: "go" };
        if (action)
          await f.service.action(actor, id, { requestId: rid(), revision: v.revision, action });
      }
      if (found) break;
    }
    const before = await f.service.table(a, id);
    assert.equal(before.game!.phase, "show");
    assert.equal(before.game!.show!.index, 0);
    assert(!Object.hasOwn(before.game!.show!, "steps"));
    const one = await f.service.action(a, id, {
      requestId: rid(),
      revision: before.revision,
      action: { type: "continue" },
    });
    assert.equal(one.game!.show!.index, 0);
    await assert.rejects(
      f.service.action(a, id, {
        requestId: rid(),
        revision: one.revision,
        action: { type: "continue" },
      }),
      isCode("INVALID_MOVE"),
    );
    const both = await f.service.action(b, id, {
      requestId: rid(),
      revision: one.revision,
      action: { type: "continue" },
    });
    assert.equal(both.game!.show!.index, 1);
  });

  test(`${label}: real friend requests, blocked chat, invitations and report isolation`, async (t) => {
    const f = await fixture(t),
      [a, b, c] = f.ids,
      request = await f.service.requestFriend(a, b);
    await assert.rejects(f.service.respondFriend(c, request.id, true), isCode("FORBIDDEN"));
    await f.service.respondFriend(b, request.id, true);
    assert.equal((await f.service.social(a)).friends[0].id, b);
    const privateTable = await f.service.createTable(a, {
        name: "Invite only",
        target: 61,
        visibility: "private",
        spectators: false,
      }),
      invite = await f.service.invite(a, privateTable.id, b);
    assert.equal((await f.service.social(b)).invites[0].id, invite.id);
    const joined = await f.service.respondInvite(b, invite.id, true);
    assert.equal((await f.service.respondInvite(b, invite.id, true))?.revision, joined?.revision);
    f.advance(2 * 86400000);
    assert.equal((await f.service.respondInvite(b, invite.id, true))?.revision, joined?.revision);
    assert.equal(joined!.seat, "opp");
    const message = { requestId: rid(), text: "Hello from another account" };
    await f.service.sendMessage(a, privateTable.id, message);
    await f.service.sendMessage(a, privateTable.id, message);
    assert.equal((await f.service.messages(b, privateTable.id)).length, 1);
    await assert.rejects(
      f.service.sendMessage(c, privateTable.id, { requestId: rid(), text: "intrusion" }),
      isCode("NOT_FOUND"),
    );
    const report = await f.service.report(b, {
      memberId: a,
      tableId: privateTable.id,
      reason: "Test report context",
    });
    assert(report.id);
    await f.service.block(b, a, true);
    assert.equal((await f.service.social(a)).friends.length, 0);
    assert.equal((await f.service.me(b)).blockedMembers![0].id, a);
    await assert.rejects(
      f.service.sendMessage(a, privateTable.id, { requestId: rid(), text: "blocked" }),
      isCode("UNAVAILABLE"),
    );
    await f.service.leave(b, privateTable.id, { requestId: rid() });
    assert.equal((await f.service.table(a, privateTable.id)).endReason, "forfeit");
    assert.equal((await f.service.me(a)).stats.played, 1);
  });

  test(`${label}: unavailable table invitations disappear and recipients can still decline safely`, async (t) => {
    const f = await fixture(t, 3),
      [host, guest, other] = f.ids;
    const closed = await f.service.createTable(host, {
      name: "Cancelled evening",
      target: 61,
      visibility: "private",
      spectators: false,
    });
    const closedInvite = await f.service.invite(host, closed.id, guest);
    await f.service.leave(host, closed.id, { requestId: rid() });
    assert.equal((await f.service.social(guest)).invites.length, 0);
    await assert.rejects(
      f.service.respondInvite(guest, closedInvite.id, true),
      isCode("NOT_FOUND"),
    );
    await assert.rejects(
      f.service.respondInvite(other, closedInvite.id, false),
      isCode("FORBIDDEN"),
    );
    assert.equal(await f.service.respondInvite(guest, closedInvite.id, false), null);
    assert.equal(await f.service.respondInvite(guest, closedInvite.id, false), null);
    assert.equal((await f.store.get<InviteDoc>("invites", closedInvite.id))!.status, "declined");
    assert.equal((await f.service.table(host, closed.id)).status, "closed");

    const full = await f.service.createTable(host, {
      name: "Last seat taken",
      target: 61,
      visibility: "public",
      spectators: false,
    });
    const fullInvite = await f.service.invite(host, full.id, guest);
    await f.service.join(other, full.id, { requestId: rid() });
    assert.equal((await f.service.social(guest)).invites.length, 0);
    await assert.rejects(f.service.respondInvite(guest, fullInvite.id, true), isCode("NOT_FOUND"));
    assert.equal(await f.service.respondInvite(guest, fullInvite.id, false), null);
    const stillPlaying = await f.service.table(other, full.id);
    assert.equal(stillPlaying.status, "playing");
    assert.equal(stillPlaying.players.opp!.id, other);
    assert.equal(stillPlaying.gameNo, 1);

    const available = await f.service.createTable(host, {
      name: "A seat remains",
      target: 61,
      visibility: "private",
      spectators: false,
    });
    const availableInvite = await f.service.invite(host, available.id, guest);
    assert.equal((await f.service.social(guest)).invites[0].id, availableInvite.id);
    assert.equal((await f.service.respondInvite(guest, availableInvite.id, true))!.seat, "opp");
  });

  test(`${label}: tournament invitations are discoverable and cancelled registration stays final`, async (t) => {
    const f = await fixture(t),
      [host, joined, invited, stranger] = f.ids;
    const event = await f.service.tournaments.create(host, {
      name: "An evening cup",
      visibility: "private",
      size: 4,
      target: 61,
      spectators: true,
    });
    await f.service.tournaments.invite(host, event.id, joined);
    await f.service.tournaments.invite(host, event.id, invited);
    const inbox = (await f.service.social(invited)).tournamentInvites;
    assert.deepEqual(
      inbox.map((value) => value.id),
      [event.id],
    );
    assert.equal(inbox[0].name, event.name);
    assert.equal(inbox[0].status, "registering");
    assert.deepEqual(inbox[0].rounds, []);
    assert.equal((await f.service.social(stranger)).tournamentInvites.length, 0);
    await f.service.tournaments.setRegistration(joined, event.id, true);
    assert.equal((await f.service.social(joined)).tournamentInvites.length, 0);
    await assert.rejects(f.service.tournaments.cancel(joined, event.id), isCode("FORBIDDEN"));
    await f.service.block(invited, host, true);
    await assert.rejects(f.service.tournaments.get(invited, event.id), isCode("NOT_FOUND"));
    assert.equal(
      (await f.service.tournaments.list(invited)).some((t) => t.id === event.id),
      false,
    );
    assert.equal((await f.service.social(invited)).tournamentInvites.length, 0);
    await f.service.block(invited, host, false);
    assert.equal((await f.service.social(invited)).tournamentInvites.length, 1);
    const cancelled = await f.service.tournaments.cancel(host, event.id);
    assert.equal(cancelled.status, "cancelled");
    assert.equal(cancelled.canStart, false);
    assert.equal(cancelled.canRegister, false);
    assert.deepEqual(
      cancelled.entrants.map((value) => value.id),
      [host, joined],
    );
    assert.equal((await f.service.tournaments.get(joined, event.id)).status, "cancelled");
    assert.equal((await f.service.tournaments.get(invited, event.id)).status, "cancelled");
    assert.equal((await f.service.social(invited)).tournamentInvites.length, 0);
    assert.equal((await f.service.tournaments.cancel(host, event.id)).revision, cancelled.revision);
    await assert.rejects(
      f.service.tournaments.start(host, event.id),
      isCode("REGISTRATION_CLOSED"),
    );
    await assert.rejects(
      f.service.tournaments.setRegistration(invited, event.id, true),
      isCode("REGISTRATION_CLOSED"),
    );
    await assert.rejects(
      f.service.tournaments.invite(host, event.id, stranger),
      isCode("FORBIDDEN"),
    );
  });

  test(`${label}: tournament start and cancellation cannot both win`, async (t) => {
    const f = await fixture(t),
      [host, ...guests] = f.ids;
    const event = await f.service.tournaments.create(host, {
      name: "One final decision",
      visibility: "public",
      size: 4,
      target: 61,
      spectators: true,
    });
    for (const guest of guests) await f.service.tournaments.setRegistration(guest, event.id, true);
    const results = await Promise.allSettled([
      f.service.tournaments.start(host, event.id),
      f.service.tournaments.cancel(host, event.id),
    ]);
    assert.equal(results.filter((value) => value.status === "fulfilled").length, 1);
    const final = await f.service.tournaments.get(host, event.id);
    assert.ok(final.status === "running" || final.status === "cancelled");
    assert.equal(final.rounds.length, final.status === "running" ? 1 : 0);
    assert.equal(
      (await f.store.list<TableDoc>("tables")).length,
      final.status === "running" ? 2 : 0,
    );
  });

  test(`${label}: free tournament permissions, paid-entry rejection and transactional bracket advancement`, async (t) => {
    const f = await fixture(t, 5),
      [a, b, c, d, stranger] = f.ids;
    await assert.rejects(
      f.service.tournaments.create(a, {
        name: "No paid entries",
        visibility: "public",
        size: 4,
        target: 61,
        spectators: true,
        entryFee: 10,
      } as any),
      isCode("PAID_ENTRY_UNAVAILABLE"),
    );
    const tournament = await f.service.tournaments.create(a, {
      name: "Free club cup",
      visibility: "private",
      size: 4,
      target: 61,
      spectators: true,
    });
    await assert.rejects(f.service.tournaments.get(stranger, tournament.id), isCode("NOT_FOUND"));
    for (const player of [b, c, d]) {
      await f.service.tournaments.invite(a, tournament.id, player);
      await f.service.tournaments.setRegistration(player, tournament.id, true);
    }
    await assert.rejects(f.service.tournaments.start(b, tournament.id), isCode("FORBIDDEN"));
    const started = await f.service.tournaments.start(a, tournament.id);
    assert.equal(started.rounds[0].length, 2);
    assert.equal(started.entryFee, 0);
    assert.equal(started.matchType, "casual");
    assert.equal(
      (
        await f.service.table(
          a,
          started.rounds[0].find((m) => m.players.some((p) => p.id === a))!.tableId,
        )
      ).matchType,
      "casual",
    );
    assert.equal((await f.service.memberProfile(a, a)).tournamentStats.played, 1);
    assert.equal(
      (await f.service.memberProfile(stranger, a)).tournamentStats.played,
      0,
      "private achievements do not reveal hidden events",
    );
    await assert.rejects(
      f.service.tournaments.cancel(a, tournament.id),
      isCode("TOURNAMENT_STARTED"),
    );
    await f.service.tournaments.start(a, tournament.id);
    assert.equal((await f.service.tournaments.get(a, tournament.id)).rounds[0].length, 2);
    await Promise.all(
      started.rounds[0].map((match) =>
        f.service.leave(match.players[0].id, match.tableId, { requestId: rid() }),
      ),
    );
    const final = await f.service.tournaments.get(a, tournament.id);
    assert.equal(final.rounds.length, 2);
    assert.equal(final.rounds[1].length, 1);
    const match = final.rounds[1][0];
    await f.service.leave(match.players[0].id, match.tableId, { requestId: rid() });
    const done = await f.service.tournaments.get(a, tournament.id);
    assert.equal(done.status, "complete");
    await assert.rejects(
      f.service.tournaments.cancel(a, tournament.id),
      isCode("TOURNAMENT_STARTED"),
    );
    assert.equal(done.champion!.id, match.players[1].id);
    const championProfile = await f.service.memberProfile(done.champion!.id, done.champion!.id);
    assert.deepEqual(championProfile.tournamentStats, { played: 1, won: 1 });
    await assert.rejects(
      f.service.rematch(match.players[1].id, match.tableId, { requestId: rid() }),
      isCode("REMATCH_UNAVAILABLE"),
    );
  });

  test(`${label}: maintenance expires invitations and stale waiting tables without damaging games`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids,
      table = await f.service.createTable(a, {
        name: "Waiting",
        target: 61,
        visibility: "private",
        spectators: true,
      });
    await f.service.invite(a, table.id, b);
    const playing = await activeTable(f);
    f.advance(2 * 86400000);
    await assert.rejects(f.service.table(b, table.id), isCode("NOT_FOUND"));
    await assert.rejects(f.service.join(b, table.id, { requestId: rid() }), isCode("NOT_FOUND"));
    await assert.rejects(f.service.messages(b, table.id), isCode("NOT_FOUND"));
    const result = await runMaintenance(f.store, "2026-11-23T18:00:00Z");
    assert.equal(result.expiredInvites, 1);
    assert.equal(result.closedTables, 1);
    assert(result.removedRateBuckets > 0);
    assert.equal((await f.store.list("rateLimits")).length, 0);
    assert.equal((await f.service.table(a, playing)).status, "playing");
    assert.equal((await f.service.social(b)).invites.length, 0);
  });

  test(`${label}: historical documents cannot hide current social requests or bypass active table limits`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids;
    const table = await f.service.createTable(a, {
      name: "Current invitation",
      target: 61,
      visibility: "private",
      spectators: true,
    });
    const template = (await f.store.get<TableDoc>("tables", table.id))!;
    // More than the listing cap of historical rows precede the live rows by both ID and insertion order.
    await f.store.transact(async (tx) => {
      for (let i = 0; i < 205; i++) {
        const id = `archive_${String(i).padStart(3, "0")}`;
        tx.set("friendships", id, {
          id,
          memberIds: [a, b],
          fromId: a,
          toId: b,
          status: "declined",
          createdAt: template.createdAt,
          updatedAt: template.updatedAt,
        });
        tx.set("invites", id, {
          id,
          tableId: table.id,
          fromId: a,
          toId: b,
          status: "expired",
          createdAt: template.createdAt,
          expiresAt: template.createdAt,
        });
      }
    });
    await f.store.transact(async (tx) => {
      for (let i = 0; i < 105; i++)
        tx.set("tables", `archive_${i}`, { ...template, id: `archive_${i}`, status: "closed" });
      for (let i = 0; i < 9; i++)
        tx.set("tables", `waiting_${i}`, { ...template, id: `waiting_${i}` });
    });
    const friend = await f.service.requestFriend(a, b),
      invite = await f.service.invite(a, table.id, b);
    const social = await f.service.social(b);
    assert.equal(social.incoming.length, 1);
    assert.equal(social.incoming[0].id, friend.id);
    assert.equal(social.invites.length, 1);
    assert.equal(social.invites[0].id, invite.id);
    f.advance(61000);
    await assert.rejects(
      f.service.createTable(a, {
        name: "Too many",
        target: 61,
        visibility: "public",
        spectators: true,
      }),
      isCode("TABLE_LIMIT"),
    );
  });

  test(`${label}: trusted moderation and complete self-export preserve identity and private game boundaries`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids,
      tableId = await activeTable(f);
    const ownReport = await f.service.report(a, {
      memberId: b,
      tableId,
      reason: "Member submitted report",
    });
    const otherReport = await f.service.report(b, {
      memberId: a,
      tableId,
      reason: "Other private report",
    });
    await f.service.sendMessage(b, tableId, { requestId: rid(), text: "Other member message" });
    await f.store.transact(async (tx) => {
      for (let i = 0; i < 205; i++) {
        const id = `message_${String(i).padStart(3, "0")}`;
        tx.set("messages", id, {
          id,
          tableId,
          fromId: a,
          text: `Owned message ${i}`,
          createdAt: "2026-11-20T18:00:00Z",
        });
      }
    });
    const operator = new OperatorService(f.store, "Test operator");
    assert.equal((await operator.reports()).reports.length, 2);
    await operator.reviewReport(otherReport.id, "reviewed", "Private operator review note");
    assert.equal((await operator.reports()).reports.length, 1);
    await operator.membership(a, "suspended", "Test suspension");
    await assert.rejects(f.service.me(a), isCode("MEMBERSHIP_INACTIVE"));
    await assert.rejects(
      f.service.updateMe(a, { membership: { status: "active", role: "admin" } }),
      isCode("MEMBERSHIP_INACTIVE"),
    );
    const exported = await f.service.exportData(a);
    assert.equal(exported.account.id, a);
    assert.equal(exported.account.membership.role, "member");
    assert.equal(exported.sentMessages.length, 205);
    assert.deepEqual(exported.tableIds, [tableId]);
    assert.equal(exported.submittedReports.length, 1);
    assert.equal(exported.submittedReports[0].id, ownReport.id);
    const serialized = JSON.stringify(exported);
    for (const secret of [
      "Other member message",
      "Other private report",
      "Private operator review note",
      '"deck"',
      '"hands"',
      '"crib"',
    ])
      assert(!serialized.includes(secret));
    await operator.membership(a, "active", "Restore after test");
    assert.equal((await f.service.me(a)).membership.role, "member");
    assert.equal((await f.store.list("operatorAudit")).length, 3);
  });
}
