# Local MVP follow-through — November 21, 2026

This pass implements the next local priorities without configuring Auth0, GCP, Stripe or Google Play.

## Android with bundled screens

The local 0.2.5/code 7 APK contains its own UI and offline bot practice. **Local server** appears on the welcome screen, connection-error screen and **You → Settings**. Enter the private PC address printed by the launcher; the app checks that it is a Table121 development service backed by Firestore before changing the saved connection. Failed or cancelled probes leave the current server unchanged. Disconnecting returns to offline-capable mode. Changing the PC address no longer requires rebuilding the APK.

Local test names persist separately for each server. These are passwordless test identities, not stored Auth0 credentials. Production tokens remain memory-cached. The local debug package uses a restricted native transport for canonical private IPv4 API requests and disables WebView network loads. It rejects production bearer tokens, arbitrary paths and redirects. A normal build disables this local capability; release builds reject local-enabled native configuration.

The old 0.2.4 local edition ran at the remote server's web origin. Its browser-origin practice saves are not automatically migrated. Server-held local games remain on the PC and are recovered using the same exact player name. The new local edition and standalone app both use the bundled origin, so later switching between them preserves that origin's offline saves.

## Real Pro notebook

Open **You → Coaching notebook**. New coach analyses save the player's own hand and public context; accepted actions record the actual choice. Pro members can revisit advice, bookmark it, add private notes and review coached decisions after a casual game. Rereading does not spend another analysis. Notes are private to the signed-in player account; anyone using the same passwordless local name is the same test player.

The list and review are paginated. Review totals describe the displayed page. Earlier advice without captured cards/actions explicitly says that information was not recorded. Reviews do not reconstruct unrecorded turns, assess overall skill, or expose an opponent's hidden cards. Offline practice review, free-form AI chat and full-game replay remain unimplemented. See [COACH-NOTEBOOK.md](COACH-NOTEBOOK.md).

## Local recovery

The launcher saves immutable, checksummed Firestore snapshots at startup, every five minutes and on clean shutdown. It retains 12 recent valid copies plus the selected/rollback snapshots. Restore selects a verified snapshot only while the stack is stopped and preserves the prior selection. A failed or interrupted export cannot replace the last good snapshot. See [LOCAL-BACKUPS.md](LOCAL-BACKUPS.md) for list, snapshot, restore and lock-recovery commands.

These copies are on this PC. Power loss can still lose work since the last successful snapshot; disk failure requires an external copy.

## Verification

- Full backend suite: **55 passed, zero skipped**, including real Firestore conformance, actual game completion, notebook ownership/plan boundaries and sorted pagination.
- Client/backup suite: **94 passed, zero skipped**; four native policy tests also passed. Final Android build evidence is recorded in `artifacts/local-next-client-tests-final.log` and [ANDROID.md](../ANDROID.md).
- Live snapshot imported into an isolated emulator: 11 collections loaded, including the Plus/Pro fixtures. The isolated emulator was stopped; the main stack restarted successfully with its own automatic helper.
- Real browser note/bookmark mutations persisted; a recorded discard matched the saved recommendation; rereading left usage unchanged.
- Final browser confirmation: 21 captures across phone portrait/landscape and tablets, no reported page errors or clipped notebook controls. Back followed decision → review → list → profile. Cards retained an intentional 3×2 layout.
- Independent notebook review: initial **7/10, fix**, final **8.5/10, ship for this browser scope**. All seven findings were addressed. Physical-device accessibility, keyboard and native acceptance remain separate gates.
- Actual Android emulator checks covered bundled assets, local login, cold-start identity persistence, native notebook note saving, failed/cancelled server changes and ten consecutive complete API reads. Offline practice displayed a real six-card hand with no server selected. Two earlier QEMU host graphics access violations required a focused run with Vulkan disabled; these were not recorded app-process crashes. See [NATIVE-LOCAL-APP.md](NATIVE-LOCAL-APP.md) and its runtime record for the exact tested package and limits.
- The final local APK also passed a successful settings-form connection from a disconnected state, reload and remembered-player restoration. A subsequent table-list read exposed intermittent `unexpected end of stream` truncation and recovered on the next poll. This observation opened **NET-06** on the published 0.2.5 build. The [subsequent audit](CODE-AUDIT.md) records the source fix and candidate APK replay. `build:all` passed; both final APK downloads and QR are verified in `artifacts/local-next-delivery.json`.

Evidence: `artifacts/local-next-review/report.json`, `artifacts/local-next-confirm/report.json`, `artifacts/notebook-server-suite.log`, `artifacts/backup-restore-verification.json`.

## Still local work, beyond integrations

Verify the updated native/local-proxy transport on the physical Android 12 phone. Organizer/scheduling tools, member-event allowance accounting, additional paid table styles, expanded match history and complete/offline practice reviews remain unfinished. Account deletion/anonymization and retention cleanup still need implementation; include `coachAnalyses`, `coachDecisions`, `coachUsage` and local snapshots in that lifecycle. Release signing ownership and a release-signed artifact remain open. Ratings and sportsmanship feedback are optional additions for the casual MVP.

No production membership purchase is activated, no cloud integration is configured, and no physical phone install is part of this pass.
