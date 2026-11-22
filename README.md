# Table121

A smartphone cribbage clubhouse built with React, Capacitor, Auth0, Express and Firestore. The Fireside design uses a wooden board, green felt, brass details and illustrated traditional cards. Android 12/API 31 is the minimum OS.

The current local build is **0.2.6-mvp (8)**. Try scheduled tournaments, Club table styles and match archives, hand-by-hand scorecards, saved practice choices and account privacy controls. The [local acceptance record](docs/LOCAL-MVP-0.2.6.md) includes a two-phone walkthrough and tracks the remaining launch work.

## Application modes

**Clubhouse** is the connected application: free registered memberships, profiles, friends, invitations, public/friends/private tables, two-player cribbage, table chat, match history and free tournament brackets. The server owns the shuffle, hidden hands, legal actions and scores. Clients receive only their permitted view and recover the latest game through polling and revision checks.

**Offline practice** remains playable without an account or network. Friends and social activity are simulated; your practice statistics and history count only your completed games. The original Figma export on the Desktop is preserved.

**Local Wi-Fi clubhouse** runs against this PC's Firestore emulator without Auth0, GCP or Stripe setup. Start `./scripts/dev/lan.ps1`, then open the printed address with `/download` for the Android APK and QR. The local app now bundles its screens and offline practice; **Local server** configures multiplayer without rebuilding when the PC address changes. Local player names persist per server. The launcher saves verified snapshots every five minutes and on `-Stop`; `-Status` reports backup health. See [local testing](docs/LOCAL-TESTING.md) and [backup/restore](docs/LOCAL-BACKUPS.md).

**Club Plus and Club Pro** extend the membership comparison with proposed allowances of 20 and 100 AI assistant analyses per UTC month. The implemented coach explains discard and pegging options at connected casual tables using the cribbage engine. It cannot inspect hidden opponent cards, make a move, or operate in any tournament or rated game. Paid activation and billing remain unavailable; local test plans are assigned through a restricted emulator-only command. See [coaching behavior](docs/AI-COACH.md) and [membership/mobile delivery status](docs/CLUB-AND-ANDROID-DELIVERY.md).

**Pro coaching notebook** is available under **You → Coaching notebook**: saved own-hand advice, actual recorded choices, private notes, bookmarks and completed casual-game reviews. Rereading costs no analysis. Reviews cover coached decisions, not full-game replay or offline practice. See [notebook behavior](docs/COACH-NOTEBOOK.md) and [the latest local delivery](docs/LOCAL-MVP-NEXT-PASS.md).

For this local delivery, open [the Android download page](http://192.168.1.243:5173/download) while the PC stack is running on the same Wi-Fi. The prepared names `plus_demo` and `pro_demo` let you try the coach; they are shared, passwordless local test identities, with usage shared for each name. Google Play remains labeled coming soon until a published listing is configured.

**Guided hints** highlight available game controls in brass and gently dim their surroundings. They are enabled by default and can be disabled in Profile; offline play also exposes the setting in Table menu. See [hint behavior and verification](docs/GUIDED-HINTS.md).

Cloud project and Auth0 tenant settings are intentionally unconfigured. A production build shows an honest setup-unavailable state with access to offline practice until these values are supplied. No cloud service or paid billing has been activated. Tournament entries are free; paid entries and Stripe checkout are not enabled.

## Local development

Use Node 24 LTS (22.12+ supported), npm, and Java 21 for the Firestore emulator. The npm lockfile is canonical.

```powershell
npm ci
npm test
npm run test:server
npm run build:all
```

For a connected local test with two separate browser profiles:

```powershell
# Terminal 1: local Firestore
./scripts/dev/firestore.ps1
# Terminal 2: API with explicitly local development identities
./scripts/dev/server.ps1 -Storage firestore
# Terminal 3: React development client
./scripts/dev/web.ps1
```

Open the URL printed by Vite and use different local names in separate browser profiles. These three-terminal scripts use localhost. The one-command LAN launcher explicitly enables private-network browsers, proxies API calls through the same address, and saves Firestore between controlled restarts. Local identities remain development-only; production rejects dev authentication, memory storage and emulator settings. Use `-Storage memory` for a temporary API without persistence. See [docs/LOCAL-TESTING.md](docs/LOCAL-TESTING.md) for phones or [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for cloud configuration.

## Build and deploy

- [docs/AUTH0.md](docs/AUTH0.md): email/password signup and login through Auth0 Universal Login, separate web and Android clients, callback URLs and local CLI provisioning.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): local Docker build, Artifact Registry push, Cloud Run API/web hosting, Firestore rules/indexes and an IAM-private maintenance Function. Scripts print a plan by default; `-Apply` executes it. No CI/CD is configured.
- [ANDROID.md](ANDROID.md): Android SDK, JDK, signing, APK build and installation. `scripts/build-android.ps1` creates `artifacts/Table121-MVP-debug.apk` using the existing local development signing key. A configured Android build requires the **Native** Auth0 client ID and the deployed HTTPS API URL.
- [docs/CLUB-AND-ANDROID-DELIVERY.md](docs/CLUB-AND-ANDROID-DELIVERY.md): Free/Club/Plus/Pro feature status, local app downloads and QR, Google Play publication settings, and the more realistic cribbage board. `-LocalServerUrl` creates a separate `Table121-Local-debug.apk` for the private LAN server; it is a development test edition.
- [ROADMAP.md](ROADMAP.md): implementation status and remaining acceptance gates.
- [VALIDATION.md](VALIDATION.md) and [VALIDATION-MVP.md](VALIDATION-MVP.md): recorded checks, artifacts and limits. Implementation does not imply a live deployment or completed physical-device acceptance.

GCP deployment uses gcloud user credentials, service-account impersonation or Application Default Credentials. A GCP API key alone cannot grant infrastructure deployment permissions. Do not commit local credentials, Auth0 management tokens, `.env` files or signing keys.

## Source map

The November 21 selected screen pack is integrated into the connected clubhouse. See [the implementation and decision log](docs/REIMAGINED-IMPLEMENTATION.md) for the seven-screen mapping, real-data behavior and clearly unavailable future features.

| Path | Responsibility |
|---|---|
| `src/mvp/` | Connected React screens, Auth0 session and typed API client |
| `src/mvp/PlayerScreens.tsx`, `TournamentScreens.tsx`, `MembershipScreen.tsx` | Selected reimagined community, tournament and membership surfaces |
| `src/mvp/AppDownloads.tsx`, `build-tools/downloads.ts` | Android download page, QR and exact local APK aliases |
| `src/mvp/CoachPanel.tsx`, `src/game/coach.ts`, `shared/membership-plans.ts` | Current-position guidance and shared proposed plan allowances |
| `shared/protocol.ts` | Client/server contracts and safe public game state |
| `server/` | Authentication, authorization, Firestore transactions, game/social/tournament API and maintenance |
| `src/game/` | Shared cribbage rules, scoring and practice bot |
| `src/fireside/` | Card-room design, cards, wooden board and offline screens |
| `src/online/` | Isolated local practice/demo state and persistence |
| `tests/` | Rules, persistence, client configuration and backend integration checks |
| `scripts/`, `infra/` | Local build, Auth0 setup, Firestore and GCP deployment workflows |
| `android/` | Capacitor Android host, launcher/splash and deep-link callback |

Generated caches, APKs and device captures stay local. Source artwork is checked into ordinary Git so a fresh clone does not need Git LFS.
