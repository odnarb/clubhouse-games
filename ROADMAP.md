# Table121 roadmap and work tracker

Updated November 21, 2026. This tracker distinguishes source implementation, local verification and live/device acceptance. The current priority is a complete local Wi-Fi MVP; cloud project and Auth0 tenant setup are deferred. Memberships and tournament entry are free; Stripe is a later phase. There is no CI/CD.

## Current delivery

Version **0.2.3-mvp (code 5)** is installed on the S10e, packaging the guided hints, latest client layouts, refined emerald/brass icon and eight recorded sound cues. Installation in place, cold launch and welcome-screen rendering were verified on November 21. Native connected login remains unconfigured; the local Wi-Fi clubhouse uses a browser. The connected React application and Express/Firestore backend run alongside offline practice. The server controls cards, scoring, seats, permissions and tournament progression.

The local launcher serves the connected game to private-network browsers without Auth0, Stripe or GCP configuration. It keeps the API/emulator on loopback and saves Firestore on controlled shutdown. See [docs/LOCAL-TESTING.md](docs/LOCAL-TESTING.md). Local test identities are separate from production authentication. The final guided-hints visual review is 9.2/10; 10/10 is an ambition, not a verified claim.

## Reimagined screen integration — November 21

The supplied seven-screen pack is incorporated into the connected app and bundled in APK 0.2.3. Design source, assumptions and verification are tracked in [docs/REIMAGINED-IMPLEMENTATION.md](docs/REIMAGINED-IMPLEMENTATION.md). These connected surfaces are browser-verified; native account access awaits configuration.

| ID | Status | Delivered behavior / remaining gate |
|---|---|---|
| UI-01 | Implemented; browser verified | Walnut membership screen, planned Club/Club Plus offers and a free return path. No purchase or entitlement activation. |
| UI-02 | Implemented; browser verified | Unified tournament discovery, seat pips, real free-entry confirmation, full-page hosting, and clearly unavailable member/paid entry previews. |
| UI-03 | Implemented; browser verified | Friends and combined player profiles with separate skill, membership and presence; real history and tournament totals; existing account settings retained. |
| DATA-01 | Implemented; Firestore tested | Viewer-authorized public profiles and Watch links; private history, blocks and suspension enforced. |
| RATE-01 | Deferred; explicit unavailable state | Approve and implement a rating algorithm/calibration policy. All actual events remain casual; the server rejects rated creation until calculation exists. |
| FEED-01 | Deferred; explicit unavailable state | Verified-opponent sportsmanship collection, reveal timing, moderation and profile summaries. No example feedback is presented as real. |
| BILL-01 | Deferred; preview only | Final membership/allowance terms, store purchase flow, Stripe/webhooks, entry ledger and refunds. Existing accounts and entries remain free. |

## Local Wi-Fi MVP verification

| ID | Status | Delivered behavior / remaining gate |
|---|---|---|
| LAN-01 | Implemented; restart persistence verified | One-command hidden startup, readiness/status, owned-process shutdown, Firestore export/import and printed phone URL. Only the frontend binds the private LAN address. |
| LAN-02 | Browser and HTTP verified | Two browser members completed friends/private table/chat/reconnect, failure retry, tournament invite/start/cancel and export flows without page exceptions. Two HTTP clients completed full 61/121 games and mutual rematch. Actual phone Wi-Fi reachability remains a device check. See docs/LOCAL-MVP-VALIDATION.md. |
| HINT-01 | Implemented; browser verified | Default-on brass highlights and subtle surrounding dimming follow legal actions in both game clients. Profile toggle; offline table-menu toggle. Old saves migrate; disabled setting persists. Complete 61-point practice flow and both orientations checked. See docs/GUIDED-HINTS.md. |
| UX-01 | Implemented; regression verified | Closed/full stale invitations disappear; recipients can dismiss invitations without a stale table permission blocking them. |
| UX-02 | Implemented; regression verified | Explicit retries retain failed operations and payloads; outgoing requests list recipients with cancellation. Late responses cannot reopen abandoned screens. |
| TRN-03 | Implemented; regression verified | Tournament invitations surface in Lodge/Friends and alerts. Hosts can cancel registration; cancelled events retain their record and cannot start or admit entrants. Start/cancel races are transactional. |
| NET-05 | Implemented; HTTP/browser verified | Stable actor-scoped creation requests prevent duplicate tables or tournaments after a lost response. Changed payloads cannot reuse the same identity. Concurrent Firestore tests and deliberately lost successful HTTP/browser responses returned one original object. |

## Connected MVP

| ID | Status | Delivered behavior / remaining gate |
|---|---|---|
| NET-01 | Implemented | React/Capacitor client; Auth0 public PKCE clients; Cloud Run API/web; Firestore persistence; IAM-private Gen2 maintenance Function. Live services await project/tenant selection. |
| NET-02 | Implemented; locally verified | Server-owned secure shuffle, rules, scoring, hidden-hand projections, seat authorization, revision checks and duplicate-request protection. Full-game and adversarial checks passed against both memory and Firestore adapters; see VALIDATION-MVP.md. |
| NET-03 | Implemented; locally verified | Create/join/invite, public/friends/private visibility, spectator restrictions, polling recovery, table resume, leave/forfeit and mutual rematch. Two-phone/network acceptance remains open. |
| NET-04 | Open acceptance gate | Two real Auth0 users complete private 61- and 121-point games, count, rematch and reconnect on deployed services. Record cross-device and connection-loss evidence. |
| ACC-01 | Implemented; live validation pending | Free membership provisioning, unique handles, display name/bio, preferences, real game statistics and history. Client input cannot grant membership roles. |
| ACC-02 | Implemented; tenant required | Email/password signup, login, hosted password reset, logout, web/Android callback handling and memory-cached tokens. Verify email delivery, reset and canceled/cold-start callbacks on the actual tenant. |
| SOC-01 | Implemented; locally verified | Real member search, friend requests, accept/decline/remove, presence and table invitations. New real accounts start with zero statistics. |
| SOC-02 | Implemented; locally verified | Table chat with delivery errors/retry, duplicate-message protection, message limits, blocked members and stored reports. Trusted CLI report review and suspension are implemented; retention policies need a launch pass. |
| SOC-03 | Implemented; locally verified | Public tables, transactional seat claims, private/spectator access checks, invite expiry and abandoned waiting-table cleanup. |
| SOC-04 | Later | Push notifications and public invite deep links. In-app polling delivers invitations while the app is open. |
| TRN-01 | Implemented; locally verified | Free four/eight-player knockout tournaments, visibility, invitations, registration, host start, match creation and bracket advancement. |
| TRN-02 | Deferred by product scope | Paid entries/Stripe: checkout, verified webhooks, receipts, refunds, payment/entry reconciliation and agreed tournament rules. Paid entry is rejected by the current API. |
| OPS-01 | Implemented; locally verified | Local Docker build/push/Cloud Run scripts, Firestore bootstrap/rules/indexes, private Function deployment/scheduling and Auth0 CLI provisioning. No CI/CD. |
| OPS-02 | Private source repository | [odnarb/table121](https://github.com/odnarb/table121), branch `codex/mvp`. The local MVP pass, hints, sound pack and refined icon are included in source delivery. Credentials, signing keys, emulator data, caches and generated APKs are excluded. |

## Solo play and visual follow-through

| ID | Status | Complete when |
|---|---|---|
| POC-01 | Physical-device acceptance open | Finish 61/121 games on S10e; rotate through each phase; exercise Samsung keyboard, Back, lock/background, force-stop/reopen and offline play. Record exact results. |
| POC-02 | Fixed in captured layouts; device scaling open | Opponent name, dealer/turn indicators and score remain readable in both orientations. Include long names and enlarged text. |
| POC-03 | Open | Verify actual touch targets, contrast across felts, TalkBack, enlarged system text and keyboard reachability. Browser geometry checks supplement physical testing. |
| POC-04 | Save feedback implemented/tested | Injected save failure is visible and nonblocking; retry clears it and reload preserves recovered data. The v1 save schema is unchanged. APK upgrade preservation remains a device gate. |
| POC-05 | Implemented; migration verified | New practice records start at zero. Old saves subtract the known illustrative baseline once, remove sample history rows, and preserve accumulated real results and active games. Connected account statistics remain separate. |
| POC-06 | Implemented; rendered in checked hands | Illustrated J/Q/K atlas covers twelve court cards with code-rendered rank/suit corners. Inspect all courts and compact hands; provenance is recorded in `design/app-logo/COURT-ART.md`. |
| POC-07 | Open device polish | Inspect launcher/splash masks, peg positions, physical haptics/speech and startup responsiveness. |
| POC-08 | Version 5 installed; launch verified | Version 0.2.3 retains the local development key and updates the S10e in place with the latest client source. Installed version, cold launch, resumed activity and welcome rendering were checked. Full device gameplay/rotation/accessibility acceptance and native connected setup remain open. See ANDROID.md. |
| SFX-01 | Integrated; listening acceptance pending | Eight ElevenLabs cues replace synthesized effects in the app runtime: shuffle, deal, flip, peg, turn, idle reminder, win and message/invitation. Trimmed/leveled WAVs are in src/assets/audio/classic-v1; audition player/ZIP retain alternatives. Independent technical critique: 9.2/10, no clipping and good mono compatibility. Subjective realism and repetition comfort still require listening. See design/audio/classic-v1/README.md. |
| SFX-02 | Runtime implemented; device acceptance pending | The existing shared sound toggle controls table effects and alerts. Playback is gesture-unlocked, capped at three voices, and stopped on mute/background; initial history and the first recovered online snapshot stay quiet. One idle nudge follows 30 seconds on the same local action; it is not an enforced turn deadline. Separate table/alert controls and phone-speaker/headphone acceptance remain future work. |

## Launch and release gates

- [ ] **LIVE-01:** Select GCP project, Firestore location, region, Auth0 tenant/audience, SPA and Native clients. Use `docs/DEPLOYMENT.md` and `docs/AUTH0.md`; do not put secrets in the repo or app bundle.
- [ ] **LIVE-02:** Run the local deployment scripts against those real resources. Confirm indexes READY, runtime IAM, private Function invocation, Auth0 callbacks and two-account smoke tests. Docker, gcloud and cloud credentials are not yet available in this workspace.
- [ ] **LIVE-03:** Complete coordinated Auth0/Firestore account deletion and retention policies; supply privacy/terms/contact content. Self-export and trusted CLI report review/suspension are implemented and tested; operational staffing remains a launch decision.
- [ ] **REL-01:** Establish release signing ownership and produce a release-signed artifact. Current APKs use a development key and are not store releases.
- [ ] **REL-02:** Broader device/WebView, accessibility, long-session, load, abuse-rate and reconnect testing; verify the actual release build.
- [ ] **REL-03:** Prepare store listing, screenshots, data disclosures and internal testing before any public publication.

## Later improvements

- Stronger bot difficulty and optional strategy explanations after measuring playability. Interaction hints are implemented.
- Persistent native sessions using appropriate secure storage; current tokens stay in memory and a process restart can require login.
- Ratings, leaderboards, tournament scheduling and notifications.
- Larger optional board inspection view and continued card/animation polish.

## Evidence

- [README.md](README.md): application modes, source map and local startup.
- [VALIDATION-MVP.md](VALIDATION-MVP.md): current checks and limits.
- [docs/LOCAL-MVP-VALIDATION.md](docs/LOCAL-MVP-VALIDATION.md): November 21 local Wi-Fi, hints, retry, persistence and complete-game evidence.
- [VALIDATION.md](VALIDATION.md): historical v0.1 rules, browser and native evidence.
- [VALIDATION-UI.md](VALIDATION-UI.md): historical POC critique.
- [ANDROID.md](ANDROID.md): build/install instructions and physical-device record.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/AUTH0.md](docs/AUTH0.md): manual setup and deployment.

Record new issues with the screen/action, orientation, expected/actual behavior and reproduction steps. Add device/build/text-size details and a capture when available. Keep implemented, browser-tested and phone-tested claims distinct.
