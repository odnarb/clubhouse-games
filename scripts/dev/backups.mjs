import * as fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { BackupStore, contained, validateExport } from "./backup-store.mjs";

const projectRoot = fileURLToPath(new URL("../../", import.meta.url)).replace(/[\\/]$/, "");
const stateRoot = path.join(projectRoot, ".cache", "lan");
const store = new BackupStore(stateRoot);
const command = process.argv[2] ?? "list";
const ownership = (mode) => execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(projectRoot, "scripts", "dev", "backup-ownership.ps1"), "-ProjectRoot", projectRoot, "-Mode", mode], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });

async function exportSnapshot(reason) {
  ownership("running");
  return store.snapshot(async (directory) => {
    ownership("running");
    let response;
    try {
      response = await fetch("http://127.0.0.1:4400/_admin/export", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: directory, initiatedBy: "table121-backup", targets: ["firestore"] }),
        signal: AbortSignal.timeout(55000),
      });
      // Consume the completed response before releasing the export lock.
      const result = await response.text();
      if (!response.ok) throw new Error(`Firestore export failed (${response.status}): ${result.slice(0, 300)}`);
    } catch (error) {
      // The request may have reached the hub even when the response was lost.
      // Keep the lock until services are stopped; never overlap a possibly active export.
      if (!response || response.ok) {
        const uncertain = new Error("Export response was interrupted. The previous backup is safe. Stop the stack and recover the backup lock before another export.", { cause: error });
        uncertain.uncertain = true;
        throw uncertain;
      }
      throw error;
    }
  }, { reason });
}

async function watch() {
  const intervalSeconds = Number(process.argv[3] ?? 300);
  if (!Number.isInteger(intervalSeconds) || intervalSeconds < 30 || intervalSeconds > 3600) throw new Error("Backup interval must be 30–3600 seconds.");
  const stopPath = await contained(stateRoot, path.join(stateRoot, "backup.stop"));
  const stopped = async () => { try { await fs.access(stopPath); return true; } catch { return false; } };
  let next = 0;
  while (!await stopped()) {
    if (Date.now() >= next) {
      try { const result = await exportSnapshot("automatic"); process.stdout.write(`Saved ${result.id}\n`); }
      catch (error) { process.stderr.write(`${new Date().toISOString()} ${error.message}\n`); }
      next = Date.now() + intervalSeconds * 1000;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

try {
  if (command === "snapshot") process.stdout.write(JSON.stringify(await exportSnapshot(process.argv[3] ?? "manual")) + "\n");
  else if (command === "watch") await watch();
  else if (command === "list") {
    const selected = await store.readOptional("backup-resume.json");
    const rows = await store.list();
    process.stdout.write(JSON.stringify({ selected: selected?.id ?? null, snapshots: rows }, null, 2) + "\n");
  } else if (command === "restore") process.stdout.write(JSON.stringify(await store.restore(process.argv[3] ?? "", () => ownership("stopped"))) + "\n");
  else if (command === "recover-lock") { await store.recoverLock(() => ownership("stopped")); process.stdout.write("Recovered the interrupted-operation lock; snapshots were preserved.\n"); }
  else if (command === "selected" || command === "selected-for-start") {
    const select = async () => {
    let selected = await store.selected();
    if (!selected) {
      const legacy = path.join(stateRoot, "firestore-data");
      try { await fs.access(path.join(legacy, "firebase-export-metadata.json")); await validateExport(legacy); selected = legacy; }
      catch (error) { if (error.code !== "ENOENT") throw error; }
    }
    return selected;
    };
    const selected = command === "selected-for-start" ? await store.locked(select) : await select();
    if (selected) process.stdout.write(selected + "\n");
  } else throw new Error("Use snapshot, list, restore <snapshot-id>, selected, watch or recover-lock.");
} catch (error) {
  process.stderr.write(`${error.stderr ? String(error.stderr).trim() : error.message}\n`);
  process.exitCode = 1;
}
