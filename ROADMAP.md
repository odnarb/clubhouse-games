# Table121 roadmap and work tracker

Updated November 20, 2026. This tracker distinguishes source implementation, local verification and live/device acceptance. The cloud project and Auth0 tenant remain TBD. Memberships and tournament entry are free; Stripe is a later phase. There is no CI/CD.

## Current delivery

Version **0.2.0-mvp** builds on the installed **0.1.0-poc**. The connected React application and Express/Firestore backend are implemented alongside offline practice. The server controls cards, scoring, seats, permissions and tournament progression. Auth0 Universal Login provides traditional email/password registration and login once configured.

Local integration and APK packaging checks now pass. The next priority is to supply the GCP/Auth0 configuration and verify two real accounts on phones. A configured codebase is not a deployed service. The connected MVP design review is 9.2/10; 9.9 remains a target rather than a verified result.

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
| OPS-02 | Pushed and verified | Private repository [odnarb/table121](https://github.com/odnarb/table121), branch `codex/mvp`; source commit `966d516` pushed and remote verified. Credentials, signing keys, caches and generated APKs are excluded. |

## Solo play and visual follow-through

| ID | Status | Complete when |
|---|---|---|
| POC-01 | Physical-device acceptance open | Finish 61/121 games on S10e; rotate through each phase; exercise Samsung keyboard, Back, lock/background, force-stop/reopen and offline play. Record exact results. |
| POC-02 | Fixed in captured layouts; device scaling open | Opponent name, dealer/turn indicators and score remain readable in both orientations. Include long names and enlarged text. |
| POC-03 | Open | Verify actual touch targets, contrast across felts, TalkBack, enlarged system text and keyboard reachability. Browser geometry checks supplement physical testing. |
| POC-04 | Save feedback implemented/tested | Injected save failure is visible and nonblocking; retry clears it and reload preserves recovered data. The v1 save schema is unchanged. APK upgrade preservation remains a device gate. |
| POC-05 | Open | Separate personal offline-practice progress from seeded demo statistics. Real account statistics are already separate and begin at zero. |
| POC-06 | Implemented; rendered in checked hands | Illustrated J/Q/K atlas covers twelve court cards with code-rendered rank/suit corners. Inspect all courts and compact hands; provenance is recorded in `design/app-logo/COURT-ART.md`. |
| POC-07 | Open device polish | Inspect launcher/splash masks, peg positions, physical haptics/speech and startup responsiveness. |
| POC-08 | Built/locally verified; phone update pending | Version 2 APK retains the local development key and passes build/signature/bundle checks. Independent connected-screen critique: 9.2/10. No phone attached at final check; device update/save preservation remains open. |

## Launch and release gates

- [ ] **LIVE-01:** Select GCP project, Firestore location, region, Auth0 tenant/audience, SPA and Native clients. Use `docs/DEPLOYMENT.md` and `docs/AUTH0.md`; do not put secrets in the repo or app bundle.
- [ ] **LIVE-02:** Run the local deployment scripts against those real resources. Confirm indexes READY, runtime IAM, private Function invocation, Auth0 callbacks and two-account smoke tests. Docker, gcloud and cloud credentials are not yet available in this workspace.
- [ ] **LIVE-03:** Complete coordinated Auth0/Firestore account deletion and retention policies; supply privacy/terms/contact content. Self-export and trusted CLI report review/suspension are implemented and tested; operational staffing remains a launch decision.
- [ ] **REL-01:** Establish release signing ownership and produce a release-signed artifact. Current APKs use a development key and are not store releases.
- [ ] **REL-02:** Broader device/WebView, accessibility, long-session, load, abuse-rate and reconnect testing; verify the actual release build.
- [ ] **REL-03:** Prepare store listing, screenshots, data disclosures and internal testing before any public publication.

## Later improvements

- Stronger bot difficulty and beginner hints after measuring playability.
- Persistent native sessions using appropriate secure storage; current tokens stay in memory and a process restart can require login.
- Ratings, leaderboards, tournament scheduling and notifications.
- Larger optional board inspection view and continued card/animation polish.

## Evidence

- [README.md](README.md): application modes, source map and local startup.
- [VALIDATION-MVP.md](VALIDATION-MVP.md): current checks and limits.
- [VALIDATION.md](VALIDATION.md): historical v0.1 rules, browser and native evidence.
- [VALIDATION-UI.md](VALIDATION-UI.md): historical POC critique.
- [ANDROID.md](ANDROID.md): build/install instructions and physical-device record.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/AUTH0.md](docs/AUTH0.md): manual setup and deployment.

Record new issues with the screen/action, orientation, expected/actual behavior and reproduction steps. Add device/build/text-size details and a capture when available. Keep implemented, browser-tested and phone-tested claims distinct.
