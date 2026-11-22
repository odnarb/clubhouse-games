import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
// The backup CLI shares this native ESM module; it does not require the app build.
// @ts-ignore JavaScript operational module is exercised directly.
import { BackupStore, contained } from "../scripts/dev/backup-store.mjs";

async function fixture(t: any, retain = 3) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "table121-backup-test-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  let tick = 0;
  const store = new BackupStore(root, { retain, now: () => new Date(Date.UTC(2026, 10, 21, 1, 0, tick++)) });
  return { root, store };
}

async function exportFixture(directory: string, content = "saved-game") {
  await fs.mkdir(path.join(directory, "firestore_export", "all_namespaces", "all_kinds"), { recursive: true });
  await fs.writeFile(path.join(directory, "firebase-export-metadata.json"), JSON.stringify({ version: "test", firestore: { path: "firestore_export", metadata_file: "firestore_export/firestore_export.overall_export_metadata" } }));
  await fs.writeFile(path.join(directory, "firestore_export", "firestore_export.overall_export_metadata"), "metadata");
  await fs.writeFile(path.join(directory, "firestore_export", "all_namespaces", "all_kinds", "output-0"), content);
}

test("startup distinguishes a first install from an intact or damaged legacy Firestore export", async (t) => {
  const { root, store } = await fixture(t);
  assert.equal(await store.selected(), null);
  const legacy = path.join(root, "firestore-data");
  await fs.mkdir(legacy);
  await assert.rejects(store.selected(), { code: "ENOENT" });
  await exportFixture(legacy);
  assert.equal(await store.selected(), legacy);
  await fs.unlink(path.join(legacy, "firestore_export", "firestore_export.overall_export_metadata"));
  await assert.rejects(store.selected(), { code: "ENOENT" });
  const newer = await store.snapshot(exportFixture);
  assert.equal(await store.selected(), path.join(root, "backups", newer.id));
  await fs.writeFile(path.join(root, "backup-resume.json"), "null");
  await assert.rejects(store.selected(), /Invalid backup record/);
});

test("failure preparing a backup lock does not prevent the next attempt", async (t) => {
  const { root, store } = await fixture(t);
  const invalidClock = new BackupStore(root, { now: () => new Date(NaN) });
  await assert.rejects(invalidClock.locked(() => assert.fail("operation should not run")), RangeError);
  assert.equal(await store.locked(() => "ready"), "ready");
});

test("snapshots publish verified exports and failed exports preserve the last good selection", async (t) => {
  const { root, store } = await fixture(t);
  const first = await store.snapshot(exportFixture);
  assert.equal(await store.selected(), path.join(root, "backups", first.id));
  await assert.rejects(store.snapshot(async (directory: string) => {
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, "incomplete"), "partial");
    throw new Error("disk full");
  }), /disk full/);
  assert.equal((await store.readOptional("backup-resume.json")).id, first.id);
  assert.equal((await store.list()).length, 1);
  assert.match((await store.readOptional("backup-status.json")).lastError, /disk full/);
  assert.equal(await fs.stat(path.join(root, "backup.lock")).catch(() => null), null);
});

test("corrupted or incomplete exports cannot become a restored database", async (t) => {
  const { root, store } = await fixture(t);
  const first = await store.snapshot(exportFixture);
  await fs.writeFile(path.join(root, "backups", first.id, "firestore_export", "all_namespaces", "all_kinds", "output-0"), "changed");
  await assert.rejects(store.selected(), /checksums/);
  await assert.rejects(store.restore(first.id, async () => {}), /checksums/);
  await assert.rejects(store.snapshot(async (directory: string) => {
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, "firebase-export-metadata.json"), JSON.stringify({ firestore: { path: "../escape" } }));
  }), /complete Firestore/);
});

test("restore requires stopped services, preserves current export and keeps a rollback checkpoint", async (t) => {
  const { root, store } = await fixture(t);
  const first = await store.snapshot(exportFixture);
  const second = await store.snapshot((directory: string) => exportFixture(directory, "newer-game"));
  await assert.rejects(store.restore(first.id, async () => { throw new Error("services running"); }), /services running/);
  assert.equal((await store.readOptional("backup-resume.json")).id, second.id);
  const result = await store.restore(first.id, async () => {});
  assert.deepEqual(result, { id: first.id, previous: second.id });
  assert.equal((await store.readOptional("backup-restore.json")).previous.id, second.id);
  assert.equal(await store.selected(), path.join(root, "backups", first.id));
  assert.equal((await store.list()).length, 2);
});

test("retention keeps recent snapshots and the pre-restore rollback copy", async (t) => {
  const { store } = await fixture(t, 2);
  const first = await store.snapshot(exportFixture);
  const second = await store.snapshot(exportFixture);
  await store.restore(first.id, async () => {});
  await store.snapshot(exportFixture);
  await store.snapshot(exportFixture);
  const rows = await store.list();
  assert.equal(rows.length, 3);
  assert.ok(rows.some((row: any) => row.id === second.id));
  assert.ok(!rows.some((row: any) => row.id === first.id));
});

test("path traversal and directory junctions cannot redirect backup writes or restore", async (t) => {
  const { root, store } = await fixture(t);
  await assert.rejects(contained(root, path.join(root, "..", "escape")), /inside/);
  await assert.rejects(contained(root, root), /inside/);
  await assert.rejects(store.restore("../escape", async () => {}), /snapshot ID/);
  const external = await fs.mkdtemp(path.join(os.tmpdir(), "table121-backup-external-"));
  t.after(() => fs.rm(external, { recursive: true, force: true }));
  await fs.symlink(external, path.join(root, "backups"), process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(store.snapshot(exportFixture), /symbolic links or junctions/);
  assert.deepEqual(await fs.readdir(external), []);
});

test("a lost export response keeps the operation locked until stopped-service recovery", async (t) => {
  const { root, store } = await fixture(t);
  const first = await store.snapshot(exportFixture);
  await assert.rejects(store.snapshot(async (directory: string) => {
    await exportFixture(directory);
    throw Object.assign(new Error("lost response"), { uncertain: true });
  }), /lost response/);
  await assert.rejects(store.snapshot(exportFixture), /active or was interrupted/);
  assert.equal((await store.readOptional("backup-resume.json")).id, first.id);
  await assert.rejects(store.recoverLock(async () => { throw new Error("running"); }), /running/);
  assert.ok(await fs.stat(path.join(root, "backup.lock")));
  await assert.rejects(store.recoverLock(async () => {}), /process is still running/);
  // Simulate a helper that has exited after losing its response.
  await fs.writeFile(path.join(root, "backup.lock"), JSON.stringify({ pid: 2147483647 }));
  await store.recoverLock(async () => {});
  await store.snapshot(exportFixture);
  assert.equal((await store.list()).length, 2);
});

test("failure publishing a new resume pointer never replaces the previous selection", async (t) => {
  const { store } = await fixture(t);
  const first = await store.snapshot(exportFixture);
  const write = store.atomicJson.bind(store);
  store.atomicJson = async (name: string, value: unknown) => {
    if (name === "backup-resume.json") throw new Error("pointer write failed");
    return write(name, value);
  };
  await assert.rejects(store.snapshot(exportFixture), /pointer write failed/);
  assert.equal((await store.readOptional("backup-resume.json")).id, first.id);
  assert.ok((await store.selected()).endsWith(first.id));
});
