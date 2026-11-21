import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";
import { GameService } from "../../server/service";
import type { Store } from "../../server/store";
import type { TableSnapshot } from "../../shared/protocol";
import type { TableDoc } from "../../server/model";
import { chooseDiscard, choosePlay } from "../../src/game/ai";
import { runMaintenance } from "../../server/maintenance";
import { OperatorService } from "../../server/operator-service";

const rid = () => randomUUID();
const isCode = (code: string) => (error: any) => error?.code === code;
export function registerConformance(
  label: string,
  storeFactory: (t: TestContext) => Promise<Store>,
) {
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
    assert.equal((await f.service.history(a)).length, 1);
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

  test(`${label}: free tournament permissions, paid-entry rejection and transactional bracket advancement`, async (t) => {
    const f = await fixture(t, 5),
      [a, b, c, d, stranger] = f.ids;
    await assert.rejects(
      f.service.createTournament(a, {
        name: "No paid entries",
        visibility: "public",
        size: 4,
        target: 61,
        spectators: true,
        entryFee: 10,
      } as any),
      isCode("PAID_ENTRY_UNAVAILABLE"),
    );
    const tournament = await f.service.createTournament(a, {
      name: "Free club cup",
      visibility: "private",
      size: 4,
      target: 61,
      spectators: true,
    });
    await assert.rejects(f.service.tournament(stranger, tournament.id), isCode("NOT_FOUND"));
    for (const player of [b, c, d]) {
      await f.service.tournamentInvite(a, tournament.id, player);
      await f.service.tournamentRegistration(player, tournament.id, true);
    }
    await assert.rejects(f.service.startTournament(b, tournament.id), isCode("FORBIDDEN"));
    const started = await f.service.startTournament(a, tournament.id);
    assert.equal(started.rounds[0].length, 2);
    assert.equal(started.entryFee, 0);
    await f.service.startTournament(a, tournament.id);
    assert.equal((await f.service.tournament(a, tournament.id)).rounds[0].length, 2);
    await Promise.all(
      started.rounds[0].map((match) =>
        f.service.leave(match.players[0].id, match.tableId, { requestId: rid() }),
      ),
    );
    const final = await f.service.tournament(a, tournament.id);
    assert.equal(final.rounds.length, 2);
    assert.equal(final.rounds[1].length, 1);
    const match = final.rounds[1][0];
    await f.service.leave(match.players[0].id, match.tableId, { requestId: rid() });
    const done = await f.service.tournament(a, tournament.id);
    assert.equal(done.status, "complete");
    assert.equal(done.champion!.id, match.players[1].id);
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
