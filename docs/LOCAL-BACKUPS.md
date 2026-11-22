# Local database snapshots and recovery

The LAN launcher saves a Firestore emulator snapshot immediately after startup, then every five minutes. It keeps the latest 12 verified snapshots, the selected startup snapshot and the previous restore selection under `.cache/lan/backups`. To recover after losing the host disk, use the portable copy command below to save a snapshot on a separate drive.

Each snapshot is exported into a fresh staging directory, validated as a Firestore export, given a SHA-256 inventory, then renamed into its final directory. Only then is the next-start selection atomically updated. A failed export never overwrites a successful snapshot. The original `.cache/lan/firestore-data` directory is retained for compatibility and used only until a new snapshot is selected.

Normal `lan.ps1 -Stop` first asks the backup helper to finish, stops application writes, takes a final snapshot and then stops Firestore. Startup verifies every selected file before importing. It refuses a corrupt selection rather than silently loading an older database or starting empty.

## Everyday commands

Run from the project folder:

```powershell
# New launches start backups automatically.
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1

# Add backups to an already-running stack without interrupting games.
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1 -StartBackups

# Service health, last successful snapshot and any backup error.
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1 -Status

# List snapshots, their IDs, sizes and verification status.
powershell -ExecutionPolicy Bypass -File scripts/dev/backups.ps1 -List

# Save an extra snapshot now.
powershell -ExecutionPolicy Bypass -File scripts/dev/backups.ps1 -Snapshot
```

`-BackupIntervalSeconds` on the launcher accepts 30–3600 seconds; the default is 300. Existing helper intervals remain unchanged until it is restarted. The helper is a hidden, recorded process owned by this checkout, with logs in `.cache/lan/backup.stdout.log` and `backup.stderr.log`. Backup errors are shown by `-Status`; the game can continue while the last good snapshot remains available.

An abrupt shutdown can lose changes since the last successful snapshot. Controlled shutdown still gives the best recovery point. Automatic snapshots export a running emulator; they are useful local recovery copies, not a production backup or transaction-log service.

## Restore a snapshot

Restoring changes which saved database the next launch imports. It rolls back local accounts, game state, chat, tournaments and coaching usage together. It never overwrites or deletes the current saved export.

1. Run `lan.ps1 -Stop` to save current data and stop all local services.
2. Run `backups.ps1 -List`, then copy the exact ID of a valid snapshot.
3. Run `backups.ps1 -Restore 'snapshot-ID-from-the-list'`.
4. Start `lan.ps1` again. It imports the verified selected snapshot.

The restore command rejects paths, damaged snapshots, a running launcher or occupied local service ports. It saves the previous selection in `.cache/lan/backup-restore.json` and protects that snapshot from normal retention. To undo a restore, stop the stack and restore that previous ID. Any legacy `firestore-data` directory remains untouched.

## Recover after losing the host PC

Choose a private folder on a second drive you can disconnect. In the example below, `E:\Table121 Backups` is an existing folder on that drive. Exported snapshots contain player accounts, messages and coaching notes. Use a drive whose access and encryption you control.

```powershell
# On the source PC, get the ID of a verified snapshot.
.\scripts\dev\backups.ps1 -List
$snapshotId = 'snapshot-ID-from-the-list'
.\scripts\dev\backups.ps1 -Copy $snapshotId -ToDirectory 'E:\Table121 Backups'

# On the recovery PC, use the local checkout with its LAN stack stopped.
# Set the same ID from the snapshot's folder name on the backup drive.
$snapshotId = 'snapshot-ID-from-the-drive'
.\scripts\dev\backups.ps1 -Restore $snapshotId -FromDirectory 'E:\Table121 Backups'
.\scripts\dev\lan.ps1
```

The copy checks the source manifest and hashes the received files before publishing a folder named for the snapshot. Eject the drive through Windows after the command succeeds. Repeating a copy reuses an identical verified snapshot. A conflicting or damaged folder stops the operation. Interrupted transfers can leave a `.transfer-*` staging folder. Repeat the command with the original snapshot ID. Other snapshots on the drive stay available across local retention cycles.

Import copies the verified snapshot into the recovery PC's backup store, then selects it for the normal startup import. It preserves the previous selection for rollback. A restore brings back the state from the snapshot's date, including accounts closed afterward. Reconcile those erasures before reopening the LAN server to players.

## Interrupted export or stale lock

Exports and restores are serialized with `backup.lock`. If an export request loses its response, the emulator may still be writing, so the lock is deliberately retained and automatic retries cannot overlap that export.

First try normal `lan.ps1 -Stop`. If a retained lock prevents the final snapshot, either investigate the export while leaving Firestore running, or explicitly choose the last verified saved data:

```powershell
# Recovery only: explicitly discard changes newer than the selected saved snapshot.
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1 -Stop -UseLastBackup
powershell -ExecutionPolicy Bypass -File scripts/dev/backups.ps1 -RecoverLock
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1
```

`-UseLastBackup` first verifies a usable saved export and does not remove snapshots. `-RecoverLock` requires the launcher and local service ports to be stopped. Pending directories from an interrupted export remain available for investigation and are never offered as valid restore choices. Do not manually remove a lock while an export may still be running.

Snapshots contain local players' data. Keep them private. Retention runs only after a successful snapshot; corrupt snapshots or interrupted staging folders remain for diagnosis instead of being silently deleted.

## Verification

The Windows backup suite covers local retention, rollback and interrupted publication, plus portable copy verification, damaged or conflicting destinations, stale staging folders, junctions and recovery into a separate store. The PowerShell copy and import commands were exercised in a temporary checkout with synthetic player data. Earlier emulator testing restored all 11 saved collections into a separate emulator on port 8095, including Plus/Pro member fixtures. Evidence from that emulator run is recorded in `artifacts/backup-restore-verification.json` and `artifacts/backup-restore-emulator.log`.

The local launcher was stopped and restarted successfully with the new selected-snapshot flow. All three service health checks passed and the tracked backup helper completed its first automatic snapshot. This verifies normal restart and isolated restoration; power-loss recovery is protected by the atomic publication/failure tests rather than an intentional interruption of the user's running PC.
