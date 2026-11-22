# Code and simplicity audit

November 21, 2026 • Table 121 • Local MVP

An independent reviewer scored the baseline at **8.2/10 for code** and **8.9/10 for simplicity**. The reviewer set five equally weighted criteria for each score before repairs, then reviewed the changed source and repeated the measurements. Code covers game invariants, visibility, retries, discovery efficiency and executable verification. Simplicity covers one implementation per feature, module ownership, shared contracts, control flow and reproducible tooling.

## Findings and repairs

The final independent scores for the local MVP were **9.8/10 for code quality** and **9.8/10 for simplicity**.

| Code quality | /2 | Simplicity | /2 |
| --- | ---: | --- | ---: |
| Game and account invariants | 2.0 | One canonical implementation | 2.0 |
| Data visibility and privacy | 2.0 | Module cohesion | 1.9 |
| Retries and concurrency | 2.0 | Shared domain logic and contracts | 2.0 |
| Discovery and scale | 1.9 | Direct control flow | 2.0 |
| Executable verification | 1.9 | Reproducible tooling | 1.9 |

The code deductions reflect the local native export size limit and outstanding physical-device and live-provider checks. The simplicity deductions reflect the tournament screen owning several workflows and the separate desktop, emulator and Android verification environments.

### Changes verified

| Area | Finding | Repair and evidence |
| --- | --- | --- |
| Table and tournament discovery | Newer inaccessible or closed games could hide an older visible game, even in an otherwise empty lobby. | Filter by eligible statuses and page in stable timestamp and document-ID order until the visible result limit or end of the collection. Memory and Firestore tests put an eligible result behind 201 newer records with tied timestamps. |
| Privacy | Profile, lobby and direct table reads disagreed about a blocked opponent. An invited nonparticipant could still open a private tournament after blocking its host. | Centralized membership and visibility rules in `server/access.ts`. Seated players retain access to finish their game. Tests exercise direct reads, listings, the inbox and profile links. |
| Invitations and retries | Replaying an accepted invitation changed the game revision and could fail after expiry. Declining succeeded on the server but displayed an error in the client. | Replayed accepts return the current authorized snapshot. Declines return HTTP 204. The HTTP test exercises the real client decoder. Joining directly and accepting an invitation use one seating operation. |
| Firestore reads | Listing 100 two-player tables involving three distinct members triggered 601 member-document reads. A 100-message chat with two senders triggered 301. | Read-only projections share document reads for one request. The same workloads now take **3** and **2** member reads. A 30-friend list fell from **91 to 31**. A subsequent request immediately observed a block, unblock and name change. Counts exclude the list query itself. |
| Connected client | Retired Friends and Tournaments screens duplicated roughly 770 lines. A failed refresh could leave stale access-sensitive content visible. Practice ran timers and saved data after the player returned to online play. | Removed both retired implementations. The client retains data on a transient failure and clears it on lost access or an account switch. Practice loads on entry and stops simulation and writes on exit. Connected table actions share retry handling. |
| Startup and chat | Local startup loaded the Auth0 SDK. Closed chat refreshed the entire transcript at the open-chat frequency. | The measured entry bundle fell from **651,614 to 414,420 bytes** minified. Chrome verified that local mode skips the SDK and a configured build loads it. Open chat polls every 2.5 seconds, closed chat with sound every 12 seconds, and closed muted chat makes zero transcript requests. |
| Server organization | One service handled game settlement, access rules, coaching and tournament brackets. | Extracted access, coaching, table setup and tournaments. Advancing a bracket still happens in the result-settlement transaction. Recording a coached player's choice still happens in the move transaction. All **39 HTTP method/path pairs** were preserved. Both TypeScript builds now check for unused declarations. |
| Local operations | A damaged legacy export could be treated as a first run. The LAN web server had access to project directories outside the UI. | Startup distinguishes missing and damaged backups. Vite serves explicit UI paths and the designated APK aliases. Tests cover recovery selection, file-access boundaries, canonical private download origins and public metadata. |
| Android Wi-Fi transport | Concurrent reads on the original APK truncated 5 of 60 responses. Retrying interrupted reads alone still left 4 failures in 180 attempts. | Android now uses default connection management and the LAN proxy keeps its upstream connection alive. Read retries are bounded. The socket test confirms writes are sent once. The actual LAN path returned 360 complete responses under load, including 23 valid rate-limit responses. A slower run on the final candidate APK returned **90 of 90 HTTP 200** with complete JSON. |
| APK publication | A failed signature check or an interrupted copy could affect the downloadable APK. Matching file lengths alone could allow stale metadata. | Verify the staged APK before replacing the download. Publish complete files by same-directory replacement. The manifest checks the actual file digest and suppresses mismatched metadata. |
| Build and deployment | The Vite config imported its download plugin from a directory excluded by Docker. Some launchers accepted Node versions below the locked Vite minimum. | Moved the plugin to `build-tools/` and built the web app, API and Function from a filtered source directory. LAN and Android builds share a runtime selector. The documented web-build minimum is Node 22.12. The maintenance Function stages its two direct runtime dependencies. |

## Verification

| Check | Result |
| --- | --- |
| Automated application and local tooling tests | 103 passed, zero skipped. |
| Backend tests | 58 passed, zero skipped, including 25 conformance cases on the real Firestore emulator and the same 25 on the memory adapter. Other cases exercised HTTP, authentication and member-read counts. |
| Independent cribbage cross-check | 20,000 hand and crib totals agreed with an independent subset scorer. All 182,587 legal pegging rank sequences of lengths one through five agreed with an independent scorer. A separate turn/score model replayed 4,000 seeded hands across both game lengths and both dealers with zero mismatches. |
| Browser | In Chrome at 360 × 760 and 760 × 360, two users created and joined a table, sent chat, recovered a lost acknowledgement without duplicating a message, and discarded in landscape. Open/closed chat, muted alerts, practice exit and account changes were exercised. |
| Android | Built the debug APK in an isolated checkout. Six JVM tests passed, including four address/policy cases and a socket-level interrupted-read test. Replayed concurrent native requests on the API 36 emulator against the PC's Wi-Fi address. |
| Production build | Web, API, operator and maintenance bundles compiled. A separate build using the Docker source exclusions found all required sources. The Function package was prepared locally. |
| Deployment scripts | Parsed 16 PowerShell scripts. Five mutation scripts passed dry runs. Auth0 setup and all 15 Firestore indexes passed first-run and repeated-run checks against API doubles. |
| Dependencies and credentials | The production npm audit returned **zero advisories**. The full lockfile audit reported **13 moderate affected development packages**, with four underlying advisories and zero high or critical findings. A tracked-file search for common private-key and credential signatures returned no matches. |

## Repeating the checks

From the project root, use Node 24 and the locked dependencies. The server suite allocates isolated test namespaces on the local emulator.

```powershell
npm test
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085'
npm run test:server
npm run build:all
./infra/validate.ps1
npm audit --omit=dev
npm audit
```

## Remaining acceptance work

- The local debug Android bridge accepts JSON up to 4 MiB. Large account exports can use the browser or the trusted operator export command. A native streaming export would remove that local limitation.
- Recheck the development dependency advisories when updating the Firebase CLI and related build tooling. The registry reported version 15.37.0 as the current CLI during the audit. Keep emulator startup, export and restore in the upgrade checks.
- Discovery returns the newest 100 eligible tables or 200 eligible tournaments. The database may still read multiple pages when most candidates are private. Measure real occupancy and read volume before large public deployment.
- Exercise a full game, rotation, sleep/resume and Wi-Fi interruption on the physical Android 12 S10e. Live Auth0 login, GCP IAM/deployment and release signing still require their target environments. Docker was unavailable on this workstation. The filtered-source check compiled the deployment inputs with the installed toolchain.
