import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import * as fs from "node:fs/promises";
import path from "node:path";

const snapshotPattern = /^snapshot-\d{8}T\d{9}Z-[a-f0-9]{8}$/;
const json = async (file) => JSON.parse(await fs.readFile(file, "utf8"));
const exists = async (file) => { try { await fs.lstat(file); return true; } catch (error) { if (error.code === "ENOENT") return false; throw error; } };

export async function contained(root, target) {
  const base = path.resolve(root);
  const full = path.resolve(target);
  const relative = path.relative(base, full);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative))
    throw new Error("Backup path must remain inside its storage directory.");
  // Reject links/reparse points in every existing ancestor before any write, move or deletion.
  for (let current = full; ; current = path.dirname(current)) {
    if (await exists(current)) {
      if ((await fs.lstat(current)).isSymbolicLink()) throw new Error("Backup paths cannot contain symbolic links or junctions.");
    }
    if (current === path.dirname(current)) break;
  }
  return full;
}

async function fileHash(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

async function inventory(directory, relative = "") {
  const entries = [];
  for (const item of await fs.readdir(path.join(directory, relative), { withFileTypes: true })) {
    const name = relative ? `${relative}/${item.name}` : item.name;
    const full = await contained(directory, path.join(directory, name));
    if (item.isSymbolicLink()) throw new Error("An export contains a symbolic link.");
    if (item.isDirectory()) entries.push(...await inventory(directory, name));
    else if (item.isFile()) {
      if (name === "table121-backup.json") continue;
      const stat = await fs.stat(full);
      entries.push({ path: name, bytes: stat.size, sha256: await fileHash(full) });
    } else throw new Error("An export contains an unsupported file type.");
  }
  return entries.sort((a, b) => a.path.localeCompare(b.path));
}

export async function validateExport(directory, verifyChecksums = false) {
  const metadataPath = await contained(directory, path.join(directory, "firebase-export-metadata.json"));
  const metadata = await json(metadataPath);
  if (metadata.firestore?.path !== "firestore_export" || metadata.firestore?.metadata_file !== "firestore_export/firestore_export.overall_export_metadata")
    throw new Error("Snapshot is not a complete Firestore emulator export.");
  const overall = await contained(directory, path.join(directory, metadata.firestore.metadata_file));
  if (!(await fs.stat(overall)).isFile() || (await fs.stat(overall)).size === 0)
    throw new Error("Firestore export metadata is missing or empty.");
  const files = await inventory(directory);
  if (verifyChecksums) {
    const manifest = await json(await contained(directory, path.join(directory, "table121-backup.json")));
    if (manifest.version !== 1 || manifest.project !== "demo-table121" || JSON.stringify(manifest.files) !== JSON.stringify(files))
      throw new Error("Snapshot verification failed; its files differ from the saved checksums.");
    return manifest;
  }
  return files;
}

function snapshotId(id) {
  if (typeof id !== "string" || !snapshotPattern.test(id))
    throw new Error("Choose a valid snapshot ID, not a path.");
  return id;
}

async function verifiedSnapshot(parent, id) {
  const directory = await contained(parent, path.join(parent, snapshotId(id)));
  const manifest = await validateExport(directory, true);
  if (manifest.id !== id) throw new Error("Snapshot identity does not match its directory.");
  return { directory, manifest };
}

function overlaps(first, second) {
  return [path.relative(first, second), path.relative(second, first)].some(relative =>
    !path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`));
}

async function copyVerifiedSnapshot(sourceParent, destinationParent, id) {
  const source = await verifiedSnapshot(sourceParent, id);
  const destination = await contained(destinationParent, path.join(destinationParent, id));
  async function checkExisting() {
    if (!await exists(destination)) return false;
    const existing = await verifiedSnapshot(destinationParent, id);
    if (JSON.stringify(existing.manifest) !== JSON.stringify(source.manifest))
      throw new Error("An existing snapshot has this ID and different content.");
    return true;
  }
  if (await checkExisting()) return destination;
  const staging = await fs.mkdtemp(await contained(destinationParent, path.join(destinationParent, ".transfer-")));
  const stagedSnapshot = path.join(staging, id);
  try {
    await fs.cp(source.directory, stagedSnapshot, { recursive: true, force: false, errorOnExist: true });
    const copied = await validateExport(stagedSnapshot, true);
    if (JSON.stringify(copied) !== JSON.stringify(source.manifest)) throw new Error("Snapshot changed during copying.");
    if (!await checkExisting()) {
      // Staging is on the destination volume. Only a completed, verified copy receives the snapshot ID.
      await fs.rename(stagedSnapshot, destination);
    }
    return destination;
  } finally {
    if (await exists(staging)) {
      await inventory(staging);
      await fs.rm(await contained(destinationParent, staging), { recursive: true });
    }
  }
}

export class BackupStore {
  constructor(stateRoot, { retain = 12, now = () => new Date(), checkoutRoot = stateRoot } = {}) {
    if (!Number.isInteger(retain) || retain < 2 || retain > 100) throw new Error("Keep between 2 and 100 snapshots.");
    this.root = path.resolve(stateRoot);
    this.checkoutRoot = path.resolve(checkoutRoot);
    this.directory = path.join(this.root, "backups");
    this.retain = retain;
    this.now = now;
  }
  async initialize() {
    await contained(this.root, this.directory);
    await fs.mkdir(this.directory, { recursive: true });
  }
  async atomicJson(name, value) {
    const target = await contained(this.root, path.join(this.root, name));
    const temp = await contained(this.root, `${target}.${randomUUID()}.tmp`);
    try {
      const handle = await fs.open(temp, "wx");
      try { await handle.writeFile(JSON.stringify(value, null, 2) + "\n"); await handle.sync(); } finally { await handle.close(); }
      await fs.rename(temp, target);
    } finally { await fs.rm(temp, { force: true }); }
  }
  async readOptional(name) {
    const file = await contained(this.root, path.join(this.root, name));
    if (!await exists(file)) return null;
    const value = await json(file);
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error(`Invalid backup record: ${name}.`);
    return value;
  }
  async locked(operation) {
    await this.initialize();
    const lock = await contained(this.root, path.join(this.root, "backup.lock"));
    let handle;
    try { handle = await fs.open(lock, "wx"); }
    catch (error) { if (error.code === "EEXIST") throw new Error("A backup operation is active or was interrupted. Stop the stack, then run backups.ps1 -RecoverLock."); throw error; }
    let uncertain = false;
    try {
      await handle.writeFile(JSON.stringify({ pid: process.pid, startedAt: this.now().toISOString() }));
      return await operation();
    }
    catch (error) { uncertain = error?.uncertain === true; throw error; }
    finally { await handle.close(); if (!uncertain) await fs.rm(lock, { force: true }); }
  }
  async snapshot(exporter, { reason = "automatic" } = {}) {
    return this.locked(async () => {
      const createdAt = this.now().toISOString();
      const id = `snapshot-${createdAt.replace(/[-:.]/g, "")}-${randomUUID().slice(0, 8)}`;
      const staging = await contained(this.directory, path.join(this.directory, `.pending-${id}`));
      const destination = await contained(this.directory, path.join(this.directory, id));
      try {
        await exporter(staging);
        const files = await validateExport(staging);
        const manifest = { version: 1, project: "demo-table121", id, createdAt, reason, files };
        const manifestPath = await contained(staging, path.join(staging, "table121-backup.json"));
        const handle = await fs.open(manifestPath, "wx");
        try { await handle.writeFile(JSON.stringify(manifest, null, 2)); await handle.sync(); } finally { await handle.close(); }
        await fs.rename(staging, destination);
        await this.atomicJson("backup-resume.json", { version: 1, id, selectedAt: createdAt, reason });
        await this.atomicJson("backup-status.json", { version: 1, lastSuccess: createdAt, id, lastError: null });
        await this.prune();
        return manifest;
      } catch (error) {
        const previous = await this.readOptional("backup-status.json").catch(() => null);
        await this.atomicJson("backup-status.json", { ...previous, version: 1, lastAttempt: createdAt, lastError: error.message }).catch(() => {});
        // A timed-out export might still be writing. Keep its staging directory and lock for explicit recovery.
        if (!error?.uncertain && await exists(staging)) {
          await inventory(staging); // Reject nested junctions before recursive deletion.
          await fs.rm(await contained(this.directory, staging), { recursive: true, force: true });
        }
        throw error;
      }
    });
  }
  async list() {
    await this.initialize();
    const rows = [];
    for (const name of await fs.readdir(this.directory)) {
      if (!snapshotPattern.test(name)) continue;
      const directory = await contained(this.directory, path.join(this.directory, name));
      try {
        const manifest = await validateExport(directory, true);
        if (manifest.id !== name) throw new Error("Snapshot identity does not match its directory.");
        rows.push({ id: name, createdAt: manifest.createdAt, reason: manifest.reason, bytes: manifest.files.reduce((sum, file) => sum + file.bytes, 0), valid: true });
      } catch (error) { rows.push({ id: name, valid: false, error: error.message }); }
    }
    return rows.sort((a, b) => b.id.localeCompare(a.id));
  }
  async selected() {
    const selection = await this.readOptional("backup-resume.json");
    if (!selection) {
      const legacy = await contained(this.root, path.join(this.root, "firestore-data"));
      if (!await exists(legacy)) return null;
      // A damaged legacy export needs repair. Starting empty could publish an empty backup.
      await validateExport(legacy);
      return legacy;
    }
    if (selection.version !== 1 || !snapshotPattern.test(selection.id)) throw new Error("The backup selection is invalid.");
    const directory = await contained(this.directory, path.join(this.directory, selection.id));
    const manifest = await validateExport(directory, true);
    if (manifest.id !== selection.id) throw new Error("Selected snapshot identity does not match.");
    return directory;
  }
  async externalDirectory(input) {
    if (typeof input !== "string" || !path.isAbsolute(input) || input.split(/[\\/]/).includes("..") ||
        (process.platform === "win32" && !/^[a-z]:[\\/]/i.test(input)))
      throw new Error("Choose an absolute path to a private local or removable-drive folder.");
    const supplied = path.resolve(input);
    await contained(supplied, path.join(supplied, ".transfer-check"));
    if (!(await fs.stat(supplied)).isDirectory()) throw new Error("Choose an existing backup folder.");
    const directory = await fs.realpath(supplied);
    // Canonical paths also catch Windows short-name aliases for the checkout.
    if (directory === path.parse(directory).root || overlaps(directory, await fs.realpath(this.checkoutRoot)) ||
        (await exists(this.root) && overlaps(directory, await fs.realpath(this.root))))
      throw new Error("Choose a backup folder outside the checkout and its storage directory.");
    return directory;
  }
  async copyTo(id, external) {
    snapshotId(id);
    const target = await this.externalDirectory(external);
    return this.locked(async () => ({ id, directory: await copyVerifiedSnapshot(this.directory, target, id) }));
  }
  async restore(id, assertStopped, external) {
    snapshotId(id);
    await assertStopped();
    return this.locked(async () => {
      if (external !== undefined) {
        const source = await this.externalDirectory(external);
        await copyVerifiedSnapshot(source, this.directory, id);
      } else await verifiedSnapshot(this.directory, id);
      const previous = await this.readOptional("backup-resume.json");
      await assertStopped();
      if (previous?.id === id) return { id, alreadySelected: true };
      // Never overwrite export data. Keep the previous selection as a rollback checkpoint.
      await this.atomicJson("backup-restore.json", { version: 1, restoredAt: this.now().toISOString(), previous, selected: id });
      await this.atomicJson("backup-resume.json", { version: 1, id, selectedAt: this.now().toISOString(), reason: "restore" });
      return { id, previous: previous?.id ?? "legacy firestore-data" };
    });
  }
  async prune() {
    const selected = (await this.readOptional("backup-resume.json"))?.id;
    const rollback = (await this.readOptional("backup-restore.json"))?.previous?.id;
    const rows = await this.list();
    const valid = rows.filter((item) => item.valid);
    const keep = new Set([...valid.slice(0, this.retain).map((item) => item.id), selected, rollback]);
    for (const item of valid) if (!keep.has(item.id)) {
      const directory = await contained(this.directory, path.join(this.directory, item.id));
      await inventory(directory);
      await fs.rm(directory, { recursive: true });
    }
  }
  async recoverLock(assertStopped) {
    await assertStopped();
    const lock = await contained(this.root, path.join(this.root, "backup.lock"));
    if (await exists(lock)) {
      const owner = await json(lock);
      if (!Number.isInteger(owner.pid) || owner.pid <= 0) throw new Error("Backup lock owner is invalid; inspect the file before recovery.");
      try {
        process.kill(owner.pid, 0);
        throw new Error("The backup lock's process is still running. Wait for it to finish before recovery.");
      } catch (error) { if (error.code !== "ESRCH") throw error; }
    }
    await assertStopped();
    await fs.rm(lock, { force: true });
  }
}
