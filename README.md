# ClubHouse · Table 121 and Brasswick Poker

A smartphone card room built with React, Capacitor, Express and Firestore. Table 121 offers cribbage and Brasswick Poker offers Texas Hold’em. Both games have offline and local Wi-Fi play. Android 12/API 31 is the minimum OS.

[Apache 2.0 for original source code](#license) · Original artwork and branding reserved.

Build **0.3.9-mvp (56)** has one app-drawer icon, **ClubHouse**. Open it to choose **Table 121 Cribbage** or **Brasswick Poker**, or switch games from either lobby. Each game’s settings let you add an optional Home screen shortcut on supported Android launchers. [Poker and local hosting](docs/BRASSWICK-POKER.md) · [Android download](http://192.168.1.243:5173/download)

In cribbage, use **You → Settings → Check for updates** to get newer APKs from your Wi-Fi clubhouse. Tap either seated player's portrait during a game to open their profile. Completed games earn experience and board finishes. The lodge also offers the daily discard and private pass and play. [Android updates](ANDROID.md) · [Table, notification and design changes](docs/CLUBHOUSE-BUILD-38.md)

Live games and offline practice share the Fireside lodge and table. Under **You → Settings**, **Large mode** enlarges the clubhouse and hides the board at the table. **Cards, sound & controls** lets you enlarge the table text while keeping the board, change motion, adjust the two sound levels and confirm pegging plays. Drag a card to rearrange your hand or use **Table settings → Arrange hand**.

Hosts can run a four- or eight-player tournament with single or double elimination. Registered players enter their assigned match automatically when the bracket starts. Back returns to the bracket, where players can reopen the match. Every table calls Go automatically when a player has no legal card. Hosts who want automatic scoring can switch off **Count your own points** in **Tournament settings** during registration or in **Table settings** while a custom table is waiting for its opponent.

Connected players choose a unique handle. A full name is optional. Leaving it blank displays the player’s @handle. The Wi-Fi download page shows the build number and compile time next to the APK.

Under **You → Match history**, open a result to review its hands full-screen. **Cards** shows your hand, discards, starter and cards revealed at the show. **Pegging** follows the play order and running count. **Points** shows what each seat actually earned. A dark red **L** in the list becomes **Loss** in the review. Older matches display the scores and cards that were saved.

Club Pro members can choose **Midnight Marquetry**, **Prairie Card Room**, or **Celadon & Honey** in **You → Settings → Club Pro rooms** or in table settings. Each room has its own venue, playing surface, deck, and wooden board. Once the app has loaded your Pro membership online, the same rooms are available in offline practice.

The bottom table controls are **Back · Chat · Settings · ?**. The question mark opens the scoring guide. In a Quick match, Back lets you cancel a search or confirm **Forfeit and leave** once play has started. Back from a custom table keeps your seat. **My tables** shows your waiting and active games. Finished games appear in **Match history**.

The [build 20 design audit](design/Design-audit.md) records the Large mode changes, contrast measurements, button checks and S10e screenshots.

## Application modes

**Clubhouse** is the connected application: free registered memberships, profiles, friends, invitations, public/friends/private tables, two-player cribbage, table chat, match history and free tournament brackets. The server owns the shuffle, hidden hands, legal actions and scores. Clients receive only their permitted view and recover the latest game through polling and revision checks.

**Offline mode** is playable without an account or network. Friends and social activity are simulated. Your practice statistics and history count only your completed games. Turning the setting off reconnects to the clubhouse. The original Figma export on the Desktop is preserved.

**Dealing** uses a physical riffle model. A casual table gathers its previous 52 cards, riffles three to five times and cuts. In a tournament or a custom table with tournament rules, every deal starts with an independently randomized pack, followed by four or five riffles and a cut. A new game or rematch always starts with a fresh shuffled deck. The animation plays once per deal. [Riffle shuffle research by Bayer and Diaconis](https://www.stat.berkeley.edu/~aldous/157/Papers/bayer_diaconis.pdf)

**Local Wi-Fi clubhouse** runs against this PC's Firestore emulator without Auth0, GCP or Stripe setup. Start `./scripts/dev/lan.ps1`, then open the printed address with `/download` for the Android APK and QR. The local app now bundles its screens and offline practice; **Wi-Fi connection** configures multiplayer without rebuilding when the PC address changes. Local player names persist per server. The launcher saves verified snapshots every five minutes and on `-Stop`; `-Status` reports backup health. See [local testing](docs/LOCAL-TESTING.md) and [backup/restore](docs/LOCAL-BACKUPS.md).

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
- [Android build and installation](ANDROID.md) covers the Android SDK, JDK, signing and the single `artifacts/Table121-debug.apk` output. Pass `-LocalServerUrl` to prefill the clubhouse address. Players can change it later in Settings.
- [Club plans and Android delivery](docs/CLUB-AND-ANDROID-DELIVERY.md) covers feature availability, the download QR and Google Play publication settings.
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

## License

ClubHouse’s original source code, including the Table 121 and Brasswick Poker rules engines, bots, client and server code, tests and build tools, is licensed under the [Apache License, Version 2.0](LICENSE) (`Apache-2.0`).

**Creative assets.** All rights reserved in the project’s original artwork, illustrations, card and table designs, audio, design documents, logos and branding. These materials are outside the Apache license, including when embedded in source files. If you redistribute a fork, replace them with your own assets or obtain separate permission unless another right or license already permits your use.

**Third-party materials.** Third-party code, fonts, data and other assets retain their respective licenses and attribution requirements. See the [component and font notices](public/THIRD-PARTY-NOTICES.txt) and [photograph credits](design/research/patterns/photograph-credits.md).
