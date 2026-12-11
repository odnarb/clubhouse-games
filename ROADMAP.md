# Table121 roadmap and work tracker

Updated November 23, 2026. The current priority is the local Wi-Fi MVP. Cloud project and Auth0 tenant setup are deferred. Memberships and tournament entry are free. Stripe is a later phase.

## Current delivery

**Build 38.** Track background seat protection, Android notifications, profile access, scoring review and table designs in the [build 38 guide](docs/CLUBHOUSE-BUILD-38.md). **Before launch**, restore the eligible casual-table AI coach button above the scoring guide and verify plan, tournament and layout behavior. [Coach release checklist](docs/AI-COACH.md)

**Build 37** unifies Android distribution. The host page, QR code and previously shared download links serve one Table121 APK with Wi-Fi multiplayer and offline practice.

**Build 36 · November 23.** Daily discard, one-phone pass and play, tournament seat recovery, protected spectator chat, private join/watch invitations, personal table controls and postgame discard analysis are implemented. The next club night should exercise real Wi-Fi drops on two phones, camera-scanned invitations, TalkBack speech and the S10e's landscape clearance. A round-robin pilot depends on whether club hosts want guaranteed games. Correspondence play, a physical-deck scorekeeper and per-phase practice statistics remain future candidates. [Build 36 play guide and verification](docs/CLUBHOUSE-BUILD-36.md) · [Competitive study](docs/CRIBBAGE-COMPETITIVE-STUDY.md)

The [November 21 code and simplicity audit](docs/CODE-AUDIT.md) records the independent review, fixes, measurements and outstanding acceptance work.

Version **0.2.6-mvp (code 8)** adds hand-by-hand scoring, saved offline practice choices, Club match archives, two Club table styles and scheduled tournaments. Local account holders can request deletion or withdraw their request. Android streams account exports to a shareable file. The [local delivery and acceptance record](docs/LOCAL-MVP-0.2.6.md) tracks this build and the remaining release gates. The physical Galaxy S10e was disconnected during this pass.

The local launcher serves private-network browsers and the bundled local Android test edition without Auth0, Stripe or GCP configuration. API/emulator stay on loopback. Snapshots run every five minutes and on controlled shutdown; startup verifies the selected snapshot before import. The `/download` page provides the APK and QR. Local test identities remain separate from production authentication. The latest scoped notebook browser critique is **SHIP, 8.5/10** after its findings were resolved; this is not a whole-product or physical-device score.

| ID | Status | Delivered behavior / remaining gate |
|---|---|---|
| Deal and turn clock | Local implementation | A new deal clears the felt and deals six alternating cards to each side. The active player's name is highlighted. Custom hosts can set a per-play clock and bell. Seated quick-match players can propose, accept or decline a timing change. Expiry leaves the move available. |
| Spectating and table play | Verified in portrait and landscape Chrome | Watch runs a two-bot game through counting and the next deal. Back preserves a player's seat. A score moves the rear peg along its track. Physical-device playtesting and motion measurements remain open. [Gameplay and board motion study](design/research/gameplay-and-board-motion.md) |
| Tournament counting | Implemented in source | Custom tables can use manual hand and crib counts, optional manual pegging and optional muggins. Bracket hosts select the same rules for every round. Connected and offline players can resume an outstanding count or claim. [Scoring behavior](server/README.md) |
| REVIEW-02 | Implemented | New completed games record pegging, hand, crib and heels points by hand. Offline personal games also save the player's discards, starter and pegging choices. Existing saves remain usable. |
| CLUB-03 | Implemented | Club and above can page beyond 50 private match records, select two additional table styles and schedule a tournament start. Free includes access to the latest 50 records and on-demand hosting. |
| PRIV-02 | Local implementation | Members can request or withdraw deletion. A trusted operator confirms the exact request on the emulator. Provider deletion and production operations still require deployment and owner policy. |
| APP-03 | Implemented; native verification recorded in ANDROID.md | Bundled local UI and offline practice, configurable private server, local identity persistence per server, guarded native API transport; production builds reject local capabilities. Production Auth0 persistence remains separate. |
| BACKUP-01 | Implemented | Five-minute verified snapshots, bounded retention, stopped-stack restore and rollback. An operator can copy a verified snapshot to a private external directory and recover it onto another PC. The portable round-trip and interruption recovery passed with disposable fixtures. [Backup guide](docs/LOCAL-BACKUPS.md) |
| NOTE-01 | Implemented; browser and Firestore verified | Pro notebook with private notes/bookmarks, pagination, saved own-hand context and actual chosen action. Completed connected casual-game reviews cover recorded coached decisions. Offline personal decisions and scorecards are covered by REVIEW-02. |
| NET-06 | Android 12 emulator passed; physical acceptance pending | The stock API 31 WebView recovered the exact private hand and revision after a mid-turn network interruption, accepted a discard and finished the game. Repeat on the physical S10e and a second device. [Native evidence](docs/NATIVE-LOCAL-APP.md) |

## Club plans and Android delivery — November 21

The validation paragraph below records the initial 0.2.4 delivery. The subsequent 0.2.5 local pass is documented in [LOCAL-MVP-NEXT-PASS.md](docs/LOCAL-MVP-NEXT-PASS.md): 94 client/backup and 55 backend tests passed without skips, plus native policy tests and the new runtime checks.

Details and open product decisions are in [docs/CLUB-AND-ANDROID-DELIVERY.md](docs/CLUB-AND-ANDROID-DELIVERY.md); coaching behavior is specified in [docs/AI-COACH.md](docs/AI-COACH.md).

Validation: **86 client tests + 48 server tests passed**, with no skips and real Firestore coverage; `build:all` passed. Both version 0.2.4 debug APK signatures verified, and all 65 standalone web assets matched `dist`. The 29-capture browser confirmation and limited native emulator checks do not close the remaining physical-device gates. Native coach-dialog presentation remains unverified after the emulator exited; [ANDROID.md](ANDROID.md) records that limit and the final hashes.

| ID | Status | Delivered behavior / remaining gate |
|---|---|---|
| CLUB-01 | Implemented; plan previews | Free, Club, Club Plus and Club Pro comparison with current-plan status. Plus/Pro propose 20/100 analyses monthly. Club/Plus pricing remains proposed; Pro pricing and event allowance remain undecided. Selection never changes entitlement. |
| COACH-01 | Implemented; service/browser verified | Own-hand/public-card discard and pegging guidance, explanations and alternatives at connected casual tables. Server rejects every tournament, rated games, spectators, wrong turns and stale revisions. Atomic monthly allowance and idempotent retries; real browser Plus analysis charged one unit and Free remained locked. Shared local test names: `plus_demo`/`pro_demo`. No cloud LLM or chat. |
| APP-01 | Extended by APP-03 | Browser download promotion, exact APK routes, manifests and QR. Bundled local builds are usable after changing the server in-app; old remote builds still require a matching origin. Store CTA requires a verified published URL/flag. |
| APP-02 | Superseded by APP-03 | Historical 0.2.4 remote development-server wrapper; retained evidence below. New local builds bundle their UI. |
| BOARD-01 | Implemented; scoped review passed | Shared walnut cribbage board with waxed track, recessed holes, bevel, engraved marks and slimmer upright pegs. Scoring geometry and 61/121 rules retained. Checked in phone portrait/landscape captures; broader device acceptance remains open. |
| CLUB-02 | Extended by NOTE-01, CLUB-03 and REVIEW-02 | The Pro notebook, Club styles, deeper history, scheduling and offline review are implemented locally. Commercial entitlements, member-event allowances and season administration await product decisions. |

## Reimagined screen integration — November 21

The supplied seven-screen pack was incorporated into the connected app and bundled in APK 0.2.3. Design source, assumptions and verification are tracked in [docs/REIMAGINED-IMPLEMENTATION.md](docs/REIMAGINED-IMPLEMENTATION.md). These connected surfaces were browser-verified in that pass; production Auth0 account access still awaits configuration. Later local native evidence is recorded above.

| ID | Status | Delivered behavior / remaining gate |
|---|---|---|
| UI-01 | Extended by CLUB-01 | Walnut membership comparison now includes Club Pro and Plus/Pro coaching proposals. No purchase or entitlement activation. Earlier three-plan browser evidence is historical. |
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
| OPS-02 | Private source repository | [odnarb/table121-cribbage](https://github.com/odnarb/table121-cribbage), branch `codex/mvp`. The local MVP pass, hints, sound pack and refined icon are included in source delivery. Credentials, signing keys, emulator data, caches and generated APKs are excluded. |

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
| POC-08 | Version 7 packaged; scoped emulator checks | Version 0.2.5 retains the development key and bundles UI in both editions. Local login, identity persistence, notebook and offline rendering have emulator evidence; exact connection checks/limits are in ANDROID.md. The S10e remains at its last verified 0.2.3 install. Physical-device gameplay/rotation/accessibility and production setup remain open. |
| SFX-01 | Integrated; listening acceptance pending | Eight ElevenLabs cues replace synthesized effects in the app runtime: shuffle, deal, flip, peg, turn, idle reminder, win and message/invitation. Trimmed/leveled WAVs are in src/assets/audio/classic-v1; audition player/ZIP retain alternatives. Independent technical critique: 9.2/10, no clipping and good mono compatibility. Subjective realism and repetition comfort still require listening. See design/audio/classic-v1/README.md. |
| SFX-02 | Runtime implemented; device acceptance pending | The existing shared sound toggle controls table effects and alerts. Playback is gesture-unlocked, capped at three voices, and stopped on mute/background; initial history and the first recovered online snapshot stay quiet. One idle nudge follows 30 seconds on the same local action; it is not an enforced turn deadline. Separate table/alert controls and phone-speaker/headphone acceptance remain future work. |

## Launch and release gates

- [ ] **LIVE-01:** Select GCP project, Firestore location, region, Auth0 tenant/audience, SPA and Native clients. Use `docs/DEPLOYMENT.md` and `docs/AUTH0.md`; do not put secrets in the repo or app bundle.
- [ ] **LIVE-02:** Run the local deployment scripts against those real resources. Confirm indexes READY, runtime IAM, private Function invocation, Auth0 callbacks and two-account smoke tests. Docker, gcloud and cloud credentials are not yet available in this workspace.
- [ ] **LIVE-03** — Connect authenticated production deletion to Auth0 and Firestore, approve retention and backup handling, and supply privacy, terms and contact content. Local request, withdrawal, export and confirmed cleanup are implemented.
- [ ] **REL-01** — Assign ownership of the Play upload key, sign the configured production bundle and install it through an internal track. The local release script built and strictly verified a disposable-key AAB. [Signing procedure](ANDROID.md)
- [ ] **REL-02:** Broader device/WebView, accessibility, long-session, load, abuse-rate and reconnect testing; verify the actual release build.
- [ ] **REL-03:** Prepare store listing, screenshots, data disclosures and internal testing before any public publication.

## Later improvements

- Stronger bot difficulty and deeper strategy review after measuring playability. Interaction hints and current-position engine coaching for eligible connected Plus/Pro test members are implemented; conversational coaching and offline paid access are not.
- Persistent production native sessions using appropriate secure storage; Auth0 tokens stay in memory and a process restart can require login. Local test names now persist per server and are not credentials.
- Ratings, leaderboards, tournament scheduling and notifications.
- Larger optional board inspection view and continued card/animation polish.

## Evidence

- [README.md](README.md): application modes, source map and local startup.
- [VALIDATION-MVP.md](VALIDATION-MVP.md): current checks and limits.
- [docs/LOCAL-MVP-VALIDATION.md](docs/LOCAL-MVP-VALIDATION.md): November 21 local Wi-Fi, hints, retry, persistence and complete-game evidence.
- [docs/CLUB-AND-ANDROID-DELIVERY.md](docs/CLUB-AND-ANDROID-DELIVERY.md): current plan/coach/download/board scope and its verification limits.
- [VALIDATION.md](VALIDATION.md): historical v0.1 rules, browser and native evidence.
- [VALIDATION-UI.md](VALIDATION-UI.md): historical POC critique.
- [ANDROID.md](ANDROID.md): build/install instructions and physical-device record.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/AUTH0.md](docs/AUTH0.md): manual setup and deployment.

Record new issues with the screen/action, orientation, expected/actual behavior and reproduction steps. Add device/build/text-size details and a capture when available. Keep implemented, browser-tested and phone-tested claims distinct.
