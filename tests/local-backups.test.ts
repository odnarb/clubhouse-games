import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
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

test("portable backup copy recovers into a fresh store with no source PC, preserving rollback on retry", async (t) => {
  const { store } = await fixture(t);
  const external = (await fixture(t)).root;
  const recovery = (await fixture(t)).store;
  const local = await recovery.snapshot((dir: string) => exportFixture(dir, "recovery-PC"));
  const saved = await store.snapshot((dir: string) => exportFixture(dir, "original-PC"));
  const first = await store.copyTo(saved.id, external);
  assert.deepEqual(await store.copyTo(saved.id, external), first);
  assert.deepEqual(await fs.readdir(external), [saved.id]);
  assert.equal(await fs.readFile(path.join(first.directory, "table121-backup.json"), "utf8"),
    await fs.readFile(path.join(await store.selected(), "table121-backup.json"), "utf8"));
  let checks = 0;
  const interrupted = async () => { if (++checks === 2) throw new Error("Stack is starting"); };
  await assert.rejects(recovery.restore(saved.id, interrupted, external), /Stack is starting/);
  assert.equal((await recovery.readOptional("backup-resume.json")).id, local.id);
  assert.deepEqual(await recovery.restore(saved.id, async () => {}, external), { id: saved.id, previous: local.id });
  assert.deepEqual(await recovery.restore(saved.id, async () => {}, external), { id: saved.id, alreadySelected: true });
  assert.equal((await recovery.readOptional("backup-restore.json")).previous.id, local.id);
  assert.equal(await fs.readFile(path.join(await recovery.selected(), "firestore_export", "all_namespaces", "all_kinds", "output-0"), "utf8"), "original-PC");
});

test("portable copy refuses conflicting, corrupted and linked snapshots and ignores interrupted transfers", async (t) => {
  const { store, root } = await fixture(t);
  const external = (await fixture(t)).root;
  const saved = await store.snapshot(exportFixture);
  for (const target of [root, path.join(root, "backups"), path.dirname(root), path.parse(root).root, ".."]) {
    await assert.rejects(store.copyTo(saved.id, target), /absolute path|outside the checkout/);
  }
  const alias = path.join((await fixture(t)).root, "backup-link");
  await fs.symlink(external, alias, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(store.copyTo(saved.id, alias), /symbolic links or junctions/);
  await assert.rejects(store.copyTo("../outside", external), /snapshot ID/);
  const partial = path.join(external, ".transfer-interrupted");
  await fs.mkdir(partial);
  await fs.writeFile(path.join(partial, "fragment"), "partial");
  await assert.rejects(store.restore(".transfer-interrupted", async () => {}, external), /snapshot ID/);
  const { directory } = await store.copyTo(saved.id, external);
  const manifest = path.join(directory, "table121-backup.json");
  const record = JSON.parse(await fs.readFile(manifest, "utf8"));
  await fs.writeFile(manifest, JSON.stringify({ ...record, reason: "different backup" }));
  await assert.rejects(store.copyTo(saved.id, external), /different content/);
  const recovery = (await fixture(t)).store;
  await fs.writeFile(path.join(directory, "firestore_export", "all_namespaces", "all_kinds", "output-0"), "corrupt");
  await assert.rejects(recovery.restore(saved.id, async () => {}, external), /checksums/);
  assert.equal(await recovery.selected(), null);
  assert.equal(await fs.readFile(path.join(partial, "fragment"), "utf8"), "partial");
});

test("PowerShell copy and import forward paths with spaces to the stopped-stack workflow", { skip: process.platform !== "win32" }, async (t) => {
  const checkout = (await fixture(t)).root;
  const drive = path.join((await fixture(t)).root, "My Table 121 backup");
  await fs.mkdir(drive);
  const scripts = path.join(checkout, "scripts", "dev");
  await fs.mkdir(scripts, { recursive: true });
  for (const name of ["backup-store.mjs", "backups.mjs", "backups.ps1"])
    await fs.copyFile(new URL("../scripts/dev/" + name, import.meta.url), path.join(scripts, name));
  // This test checkout has synthetic files only. Substitute its own stopped-stack sentinel
  // so validation never inspects or stops any services running elsewhere on the PC.
  await fs.writeFile(path.join(scripts, "backup-ownership.ps1"), [
    "param([string]$ProjectRoot, [string]$Mode)",
    "if ($Mode -ne 'stopped' -or -not (Test-Path -LiteralPath (Join-Path $ProjectRoot 'stopped'))) { throw 'Stack is running.' }",
  ].join("\n"));
  const local = new BackupStore(path.join(checkout, ".cache", "lan"), { checkoutRoot: checkout });
  const saved = await local.snapshot(exportFixture);
  const newer = await local.snapshot((dir: string) => exportFixture(dir, "newer"));
  const run = (...args: string[]) => execFileSync("powershell.exe", [
    "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(scripts, "backups.ps1"),
    "-NodeDirectory", path.dirname(process.execPath), ...args,
  ], { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  assert.equal(JSON.parse(run("-List")).selected, newer.id);
  assert.throws(() => run("-Copy", saved.id, "-ToDirectory", scripts), /outside the checkout/);
  assert.equal(JSON.parse(run("-Copy", saved.id, "-ToDirectory", drive)).id, saved.id);
  assert.throws(() => run("-Restore", saved.id, "-FromDirectory", drive), /Stack is running/);
  assert.equal((await local.readOptional("backup-resume.json")).id, newer.id);
  await fs.writeFile(path.join(checkout, "stopped"), "");
  assert.equal(JSON.parse(run("-Restore", saved.id, "-FromDirectory", drive)).previous, newer.id);
  assert.equal((await local.readOptional("backup-resume.json")).id, saved.id);
});
