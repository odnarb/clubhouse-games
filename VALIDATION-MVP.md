# MVP validation — November 20, 2026

For the newer November 21 guided-hints and local Wi-Fi MVP pass, see [LOCAL-MVP-VALIDATION.md](docs/LOCAL-MVP-VALIDATION.md). The evidence below is the historical initial connected-MVP baseline.

Version 0.2.0-mvp, Android version code 2. This record describes local evidence. It does not claim a live GCP deployment or Auth0 tenant test.

## Automated checks

**64 tests passed; 0 failed; 0 skipped.** Run with Node 24 and the real local Firestore emulator at `127.0.0.1:8085`:

```powershell
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085'
npx tsx --test tests/*.test.ts tests/server/*.test.ts
```

The suite contains 32 game/persistence checks, nine client configuration/transport checks and 23 backend checks. Ten backend conformance cases execute against actual Firestore; ten run against memory; three cover production guards, signed JWT validation and the HTTP API. Each database case uses an isolated `demo-*` project in the emulator.

Coverage includes complete legal games to 61, hidden-hand projections, private access, expired invitations before cleanup, simultaneous seat claims, stale revisions, duplicate actions/messages, show acknowledgements, reconnect, mutual rematch, exactly-once statistics, real friendships/chat/blocks/reports, free tournament brackets and simultaneous semifinal completion. Historical-query regressions check that old records cannot hide current requests. Export/moderation checks include 205 messages to exercise pagination, identity isolation and exclusion of hidden cards/other authors' content. The core rules suite also covers complete seeded games, scoring edge cases, invalid moves and bot legality. Save-failure injection verifies visible failure, continued play, retry and recovery after reload.

Client checks restrict local identities to explicit loopback development builds, verify exact native callback matching, token/header handling, caller cancellation, stale-action responses, Auth0 expiry recovery and browser-compatible fetch invocation.

Frontend/server TypeScript and esbuild server/Function/operator bundles pass. Production web compilation and Android Gradle/signature checks pass. The final npm production audit reports **zero advisories**. A scoped override pins CloudEvents' UUID dependency to the compatible patched 11.1.1 version; CloudEvents construction was checked. See the [upstream fix](https://github.com/uuidjs/uuid/releases/tag/v11.1.1).

Local logs: `.cache/mvp-all-tests.log`, `.cache/mvp-android-build.log`, `.cache/npm-audit-production.json`.

## Real browser integration

Two isolated Chrome contexts used separate local development identities and the HTTP API backed by Firestore. No mocked service was used in this flow.

- Sent and accepted a friend request through the UI.
- Created a private 61-point table, sent an invitation and joined from the second browser.
- Exchanged messages in both directions and selected/laid away cards from each player's own hand.
- Reloaded the same table; identity, hand and server revision were retained. Simulated network loss displayed a connection error; returning online resumed polling.
- Advanced the server through legal visible moves to hand counting, then inspected portrait and short-landscape counting.
- Created a free tournament in the UI, registered the second browser, filled two remaining seats through two additional API clients and started the semifinals through the host UI.
- Downloaded the authenticated member export through Profile.
- Returned from offline practice without losing the connected local session.

The browser flow reported **zero page exceptions**. The compiled server bundle was also run against the emulator; a table created by the earlier source-run process remained available after restart.

The production bundle hides development sign-in, explains that live accounts are unconfigured, and opens bot practice. This was tested from the compiled API's static hosting, not only from Vite. It is an intentional state for the current unconfigured APK.

Evidence: `artifacts/mvp-review/browser-report.json`, `final-layout-report.json`, `production-report.json` and accompanying screenshots. These local artifacts and account-data samples are excluded from Git.

## Layout and independent critique

Connected screens were captured at 390×844, 844×390 and 760×312. The complete wooden board, long opponent name, red/black card ranks, court illustrations, hand and primary actions fit. Counting uses an opaque panel. Chat is full width in portrait and centered in landscape; its 48px input remains within a reduced 390×380 viewport. Table options provide chat access during counting.

The independent review improved from 8.1 to **9.2/10** after identified defects were fixed and recaptured. See [docs/MVP-DESIGN-REVIEW.md](docs/MVP-DESIGN-REVIEW.md). No remaining P1/P2 visual defects were found in those captured connected states. The user's 9.9 target is not claimed.

The new practice-return bar initially reduced offline game height and clipped the action row in short landscape. It is now hidden while a practice table is open; the table's existing Back control returns to the practice lobby and its clubhouse link. A targeted production recheck verifies the dealt hand/action row in the corrected compact layout.

Normal browser sizes and a reduced viewport are not native Samsung keyboard, TalkBack, enlarged-system-text or physical-touch acceptance. Those remain open.

## Infrastructure checks

All eleven infrastructure PowerShell scripts parse; all five mutation scripts execute no-mutation plans without gcloud, Docker, credentials or network. Auth0 API doubles verify fresh/repeated provisioning, callback preservation, PKCE settings, database connection assignment and credential omission. Firestore REST doubles verify rules and nine composite indexes, including array indexes and document-name fields. The checks also pass in Windows PowerShell 5.1.

Actual local Function preparation builds the bundle, stages only allowlisted files and creates a valid dependency lock with the security override retained. This caught and corrected PowerShell JSON compatibility problems before delivery. The operator CLI's missing-project guard and help path were checked; operator behavior is covered by both storage adapters.

Docker image execution, GCP IAM, cloud index creation, Auth0 login/email delivery and Scheduler invocation require the selected live resources and are **not verified**. No cloud resources or paid services were activated. The local Firebase emulator does not prove production composite indexes are deployed; run the Firestore deployment script and wait for READY indexes.

## Android and limits

The debug APK uses the same local development signing key as v0.1, package `com.table121.cribbage`, min SDK 31 and target SDK 36. It bundles native App, Browser, Filesystem and Share integrations. Manifest and signature verification passed. The final artifact checksum and bundle-integrity record are listed below after packaging.

No phone was attached at the final ADB check. This version has therefore **not been installed or acceptance-tested on the physical S10e**. Historical v0.1 device evidence remains in [ANDROID.md](ANDROID.md); it does not establish v0.2 Auth0 callback/export behavior. The new APK is development-signed, not a Play Store release.

Remaining launch work: select/configure GCP and Auth0, run deployment and real two-account/phone acceptance, establish release signing, implement coordinated Auth0/Firestore account deletion and retention policy, supply privacy/terms/contact content, and complete native accessibility/keyboard testing. Trusted report review/suspension/export is available through [server/OPERATOR.md](server/OPERATOR.md); a browser moderation console is not included. Push notifications, active-game abandonment timeouts, broader pagination/load testing and Stripe paid entry remain later work.

## Final APK integrity

`artifacts/Table121-MVP-debug.apk` — **17243464 bytes**, version **0.2.0-mvp (2)**. SHA-256:

```text
a1b2c666b6bacd96d2cc849be001dca7bf698a55aae761eb9054d87a904aacb9
```

All **57 runtime web assets** match the production `dist/` files byte for byte. The packaged third-party notices include the added Auth0 and Capacitor components. Machine-readable evidence: `artifacts/mvp-bundle-integrity.json`. APK signature scheme v2 verified with one signer; manifest confirms min SDK 31, target SDK 36 and package `com.table121.cribbage`.

## Source delivery

The application was committed and pushed to the private repository now named [odnarb/table121-cribbage](https://github.com/odnarb/table121-cribbage), branch `codex/mvp`. The source implementation commit is `966d516`; remote HEAD was verified after push. Git required the Windows certificate store on this machine (`git -c http.sslBackend=schannel ...`); TLS verification remained enabled. No CI/CD workflows were added. Signing keys, credential files, node_modules, APKs and validation captures are excluded from Git.
