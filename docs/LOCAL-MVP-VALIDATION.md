# Local MVP validation — November 21, 2026

This pass implements guided hints and a locally hosted connected clubhouse without Auth0, GCP or Stripe setup. The phone was disconnected; no APK was installed. The most recent physical-phone build remains 0.2.2-mvp and predates these changes.

## Automated checks

**105 tests passed: 68 client/rules/persistence tests and 37 server tests, with zero failures or skips.** The server suite used the actual Firestore emulator as well as the memory adapter and HTTP API. TypeScript checks, the production Vite build, server/maintenance bundles and infrastructure validation passed. Twelve PowerShell scripts parsed; five deployment mutation scripts passed offline dry runs; ten Firestore composite indexes passed REST-double checks. No cloud deployment was attempted.

New coverage includes old-save hint migration, zero-based personal practice statistics and one-time sample-baseline removal, LAN-only development login restrictions, explicit retry payloads and late-response handling, stale invitations, tournament invitation discovery/cancellation, start/cancel races, and durable table/tournament creation idempotency. HTTP tests deliberately destroy a successful creation response and verify that retry returns the same object.

An imported emulator snapshot seeds newly opened project namespaces. The test harness clears only its freshly generated `demo-table121-test-*` namespace before each case. A two-project sentinel probe confirmed isolation; the live clubhouse's collection counts and known table hash remained unchanged. See ignored `artifacts/firestore-project-isolation.json`.

The production bundle hides local development sign-in, explains that live accounts are unconfigured, and opens offline bot practice. The short-landscape action row remains usable. The build retains an existing large-JavaScript-chunk warning; no startup performance benchmark is claimed.

## Connected browser flows

Two independent Chrome contexts connected to the PC's private-IP URL through Vite's same-origin API proxy, backed by real Firestore. The final flow completed with **zero page exceptions**:

- Failed member search retried the same request; an outgoing friend request was cancelled, resent and accepted by the other player.
- A successful table-creation response was intentionally lost. The UI retry opened the original private 61-point table, with no duplicate.
- Players joined by invitation, exchanged table chat and discarded from their own hands.
- Reload retained the local member, hand and revision. Simulated network loss displayed an error, and returning online resumed polling.
- Legal server actions advanced to hand counting. The game/counting views were captured in portrait and landscape, including 760×312.
- A successful tournament-creation response was lost and retried without duplicating the event. Four local members filled the bracket; the host started the semifinals.
- A private tournament invitation appeared in Lodge and opened its event directly. Host cancellation closed registration in both clients and removed the pending invitation.
- Profile export downloaded successfully.

Two further real HTTP clients completed entire private games to **61** (4 hands, 65 actions, 35–61) and **121** (8 hands, 140 actions, 121–85). Across 461 requests, assertions checked private-hand projections, concurrent creation replay, duplicate-move replay, exactly-once played statistics, terminal scores and mutual rematch into game 2. Evidence is `artifacts/lan-review/full-games.json`. These are local API clients, not physical phones or mocked services.

## Hints and practice

A complete 61-point practice game exercised cards → Lay away → legal plays/Go → counting → rematch. The hint toggle persisted through reload and the overlay disappeared while menus were open. All six states were captured at 360×760 and 760×360. The independent final visual critique is **9.2/10**, with no blocking finding; the specific remaining refinements are recorded in [GUIDED-HINTS.md](GUIDED-HINTS.md).

Fresh practice statistics/history are empty. Older saves retain completed real results and active games while removing the original illustrative baseline exactly once. Sample opponent profiles and social activity remain explicitly simulated.

## Local stack and limits

`scripts/dev/lan.ps1` starts hidden, owned processes and checks readiness. Only Vite binds the selected private LAN address on port 5173; API, Firestore and emulator support ports remain loopback. Controlled stop/export/restart/import preserved member identity, profile and hint settings. A missing emulator parent with surviving listeners retains the process manifest and reports the problem instead of claiming a successful stop.

Process identity comparison uses exact UTC creation ticks together with PID and executable path. This handles Windows PowerShell's JSON date strings and newer PowerShell's parsed DateTime values without weakening ownership checks. Cross-version status and controlled stop/start checks passed. QA fixture records remain in the local database; no fixture cleanup was executed.

The current PC URL is `http://192.168.1.243:5173`; the launcher prints the current address on every start. Existing enabled Public-profile Node inbound rules were observed and left unchanged. No firewall/network profile change was made. Actual phone-to-PC Wi-Fi connectivity is not verified while the phone is disconnected.

Local identities are test members, not password-protected production accounts. Keep the PC awake and use `-Stop` before shutting it down so Firestore exports its latest state. Auth0 email/password login, GCP deployment, Stripe, release signing, native TalkBack/keyboard/touch acceptance and a production load test remain separate gates. No CI/CD was introduced.

## Local evidence

Generated evidence is excluded from Git: `artifacts/local-mvp-client-tests.log`, `local-mvp-backend-firestore.log`, `local-mvp-build.log`, `local-mvp-infra.log`, `lan-final-status.json`, `lan-review/browser-report.json`, `hints-review/result.json`, `hints-review/CRITIQUE.md`, and `local-production/production-report.json`. See [LOCAL-TESTING.md](LOCAL-TESTING.md) for startup, stop, troubleshooting and persistence instructions.
