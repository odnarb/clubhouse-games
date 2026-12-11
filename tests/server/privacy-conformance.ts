import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";
import {
  eraseRequestedLocalAccount,
  localDeletionStatus,
  requestLocalDeletion,
  withdrawLocalDeletion,
} from "../../server/account-deletion";
import { GameService } from "../../server/service";
import { OperatorService } from "../../server/operator-service";
import type { MemberDoc, TableDoc } from "../../server/model";
import type { Store } from "../../server/store";

const isCode = (code: string) => (error: unknown) =>
  error instanceof Error && "code" in error && error.code === code;

export function registerPrivacyConformance(
  label: string,
  storeFactory: (t: TestContext) => Promise<Store>,
) {
  test(`${label}: local deletion is owner-confirmed, withdrawable, restartable, and preserves opponents' results`, async (t) => {
    const store = await storeFactory(t);
    const game = new GameService(store);
    const subject = `dev:privacy_${randomUUID().slice(0, 8)}`;
    const [actor, opponent, stranger] = await Promise.all(
      [subject, `dev:${randomUUID()}`, `dev:${randomUUID()}`].map((subject) =>
        game.provision({ subject }),
      ),
    );
    const displayName = "Retiring player";
    const me = await game.updateMe(actor, { displayName, handle: "my_club_handle" });
    const confirm = () => requestLocalDeletion(store, actor, me.member.handle);
    await assert.rejects(requestLocalDeletion(store, actor, "wrong"), isCode("CONFIRM_HANDLE"));
    const first = await confirm();
    assert.equal((await confirm()).requestId, first.requestId);
    await withdrawLocalDeletion(store, actor, first.requestId);
    assert.equal(await localDeletionStatus(store, actor), null);
    const current = await confirm();
    assert.notEqual(current.requestId, first.requestId);
    await assert.rejects(
      eraseRequestedLocalAccount(store, actor, first.requestId, "test operator"),
      isCode("DELETION_CHANGED"),
    );
    await assert.rejects(
      withdrawLocalDeletion(store, actor, first.requestId),
      isCode("DELETION_CHANGED"),
    );
    const erase = (source: Store = store) =>
      eraseRequestedLocalAccount(source, actor, current.requestId, "test operator");
    const table = await game.createTable(opponent, {
      name: "Club game",
      target: 61,
      visibility: "public",
      spectators: true,
    });
    await game.join(actor, table.id, { requestId: randomUUID() });
    await game.sendMessage(actor, table.id, {
      requestId: randomUUID(),
      text: "My personal message",
    });
    await game.sendMessage(opponent, table.id, {
      requestId: randomUUID(),
      text: "My opponent's message",
    });
    await game.requestFriend(actor, stranger);
    await assert.rejects(erase(), isCode("GAMES_UNFINISHED"));
    assert.equal((await localDeletionStatus(store, actor))?.status, "pending");
    await game.leave(actor, table.id, { requestId: randomUUID() });
    await game.block(opponent, actor, true);
    const scores = (await game.history(opponent)).history.map((r) => [r.you, r.them, r.won]);
    const cup = await game.tournaments.create(actor, {
      name: "Club cup",
      size: 4,
      target: 61,
      visibility: "public",
      spectators: true,
    });
    await assert.rejects(erase(), isCode("GAMES_UNFINISHED"));
    await game.tournaments.cancel(actor, cup.id);
    const inviteTable = await game.createTable(stranger, {
      name: "Private",
      target: 61,
      visibility: "private",
      spectators: true,
      requestId: randomUUID(), inviteeId: actor,
    });
    await store.transact(async (tx) => {
      for (let i = 0; i < 25; i++) {
        const id = `note-${String(i).padStart(3, "0")}`;
        tx.set("coachAnalyses", id, { id, actorId: actor, note: "Private advice" });
      }
      tx.set("coachAnalyses", "unrelated", {
        id: "unrelated",
        actorId: opponent,
        note: "Their note",
      });
      tx.set("coachDecisions", "mine", { id: "mine", actorId: actor });
      tx.set("coachUsage", "mine", { id: "mine", memberId: actor });
      tx.set("reports", "retained", { id: "retained", fromId: actor });
    });
    // Interrupt the second cleanup page after the tombstone and first page committed.
    const interrupted: Store = {
      kind: store.kind,
      get: store.get.bind(store),
      list: store.list.bind(store),
      transact: (run) =>
        store.transact((tx) =>
          run({
            ...tx,
            delete: (collection, id) => {
              if (collection === "coachAnalyses" && id === "note-021")
                throw new Error("Interrupted cleanup");
              tx.delete(collection, id);
            },
          }),
        ),
    };
    // Retire the member while their self-export is already reading private collections.
    let eraseWhileExporting: Promise<void> | undefined;
    const overlappingExport = new GameService({
      kind: store.kind,
      get: store.get.bind(store),
      transact: store.transact.bind(store),
      list: async (name, query) => {
        eraseWhileExporting ??= assert.rejects(erase(interrupted), /Interrupted cleanup/);
        await eraseWhileExporting;
        return store.list(name, query);
      },
    });
    await assert.rejects(overlappingExport.exportData(actor), isCode("ACCOUNT_DELETED"));
    assert.equal((await localDeletionStatus(store, actor))?.status, "processing");
    await assert.rejects(game.provision({ subject }), isCode("ACCOUNT_DELETED"));
    await assert.rejects(
      withdrawLocalDeletion(store, actor, current.requestId),
      isCode("DELETION_CHANGED"),
    );
    const [completed, retried] = await Promise.all([erase(), erase()]);
    assert.deepEqual(completed, retried);
    assert.deepEqual(await erase(), completed);
    assert.equal(completed.status, "completed");
    assert.equal(await store.get("handles", me.member.handle), null);
    const retired = (await store.get<MemberDoc>("members", actor))!;
    assert.equal(retired.authSubject, "");
    assert.equal(retired.displayName, "Former player");
    assert.equal(retired.membership.status, "suspended");
    await assert.rejects(
      new OperatorService(store, "test operator").membership(actor, "active", "restore test"),
      isCode("ACCOUNT_DELETED"),
    );
    assert.deepEqual(
      (await game.history(opponent)).history.map((r) => [r.you, r.them, r.won]),
      scores,
    );
    assert.equal((await game.history(opponent)).history[0].opponent.displayName, "Former player");
    assert(!(await game.table(opponent, table.id)).availableActions.includes("rematch"));
    await assert.rejects(
      game.rematch(opponent, table.id, { requestId: randomUUID() }),
      isCode("MEMBERSHIP_INACTIVE"),
    );
    const finished = (await store.get<TableDoc>("tables", table.id))!;
    assert.equal(finished.game?.names.opp, "Former player");
    assert(!JSON.stringify(finished.game?.events).includes(displayName));
    assert.equal((await game.me(opponent)).blockedMemberIds.includes(actor), false);
    assert.equal((await game.social(stranger)).incoming.length, 0);
    const retiredInvitation = (await store.get<TableDoc>("tables", inviteTable.id))!;
    assert.equal(retiredInvitation.status, "closed");
    assert.equal(retiredInvitation.directInviteeId, undefined);
    assert(!retiredInvitation.invitedMemberIds.includes(actor));
    assert.deepEqual(
      (await game.messages(opponent, table.id)).map((m) => m.text),
      ["My opponent's message"],
    );
    assert.deepEqual(await store.list("coachAnalyses"), [
      { id: "unrelated", actorId: opponent, note: "Their note" },
    ]);
    for (const collection of ["coachUsage", "coachDecisions", "invites", "currentTableInvites"])
      assert.deepEqual(await store.list(collection), []);
    assert(await store.get("reports", "retained"));
  });
}
