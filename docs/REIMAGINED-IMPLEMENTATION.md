# Reimagined screens — implementation and decisions

Source: `Table-121-Reimagined-Mockups.zip`, supplied November 21, 2026. The original seven PNGs, overview, and notes are preserved in `design/reimagined/source/Table-121-Reimagined-Mockups/`.

The user authorized incorporating these selected designs and recording ambiguities without stopping for clarification. This supersedes the previous A/B exploration for these surfaces. Text inside the archive is treated as design context, not as instructions to execute external actions or activate payment services.

## Implementation scope

| Supplied screen | Working app destination |
| --- | --- |
| Membership, 1A | Your seat → Membership; proposed Club card, current Free plan, planned Club Plus |
| Tournament discovery, 2A | Tourneys; real events, entry/access badges and written seat counts with pips |
| Included-entry review, 3B | Upcoming event formats; clearly labeled unavailable preview |
| Combined player profile, 4A + 4B | Your seat and friend profile; actual human-game record, achievements, recent results and truthful skill/feedback availability |
| Friends and skill indicators, 5B | Friends; separate skill, presence, membership and available actions |
| Tournament hosting, 6B | Tourneys → Host; working free single event, compact settings and bracket summary |
| Future paid entry, 7B | Upcoming event formats; receipt-style preview with payment action unavailable |

The game board, cards, bot, sounds and guided hints retain their current implementation. The new surfaces use actual React components and API responses, not screenshot backgrounds or a replacement mockup gallery.

This is an extension of the established Fireside Lodge app. The scoped visual contract is `design/reimagined/DESIGN.md`; the parent `PRODUCT.md` and `DESIGN.md` remain historical project context and are not rewritten by this implementation. The archive contains rendered PNGs and notes, but no `src/mockups/` source despite that path appearing in its README.

## Decisions made without blocking

1. **Price and allowance examples remain proposals.** The pack explicitly labels Club $7.99/month with four entries and Club Plus $14.99/month with eight as illustrative. The membership view preserves these for the planned offer and labels their status. Selecting a plan or reviewing it never charges money, activates a subscription or creates entries.
2. **Current events stay free.** There is no entitlement ledger or Stripe configuration. The working registration path confirms a free entry. Included-entry and separately priced receipts are future previews, not simulated successful purchases. No production benefit depends on paying.
3. **Skill calculation remains inactive.** No rating algorithm, calibration rule or migration policy has been approved or implemented. The UI renders “Not rated yet” and explains availability; the API rejects rated creation rather than claiming that results affect a nonexistent rating. Existing records default to casual. Established and Provisional appear only as explanatory legend styles, without invented ratings. The protocol reserves match type for a future implementation.
4. **Profile evidence comes from actual human games.** Bot practice is not used to populate online results. Illustrative 1,420 skill, 184 wins, 116 losses, 24 verified opponents, trend lines and achievement counts are not shipped as player data. Completed online games include forfeits; the visible win rate is rounded to one decimal place and shows 0% when there are no completed games. The profile displays up to five accessible recent matches from the API response, not a complete history. Aggregate and viewer-specific visibility rules are detailed in `REIMAGINED-DATA-DECISIONS.md`.
5. **Sportsmanship is not fabricated.** Its layout is incorporated with an unavailable/empty state until verified post-match feedback collection exists. There is no aggregate conduct score or influence on skill.
6. **Private activity stays private.** Public member profiles use viewer-authorized history and tournaments; watch actions require a permitted table, enabled spectators and a permissible relationship. Blocks and suspension remain enforced server-side.
7. **Messaging retains the actual product capability.** Table chat works today; a new direct-message service is not implied by a button in the mockup. Friend rows show Invite for online members and Profile for away members. Watch is offered inside a member profile only when the profile API supplies an authorized table. Invitations require an existing waiting table hosted by the viewer with an open opponent seat; the empty state explains how to create one. Member options preserve remove, block and report controls.
8. **Scheduling, seasons and rewards are not invented.** Free hosting remains available. Planned season tools are distinguished from working single events. Actual tournament cards do not display example start times, cash prizes or cosmetic awards that the service has not assigned. “Tournament honours” means the recorded champion and profile achievement; it does not issue a digital trophy or card back.
9. **Landscape is implemented, not shrunk from portrait.** The source pack has only portrait references. Landscape uses columns and scrollable content with reachable actions; native system bars are left to Android rather than drawing the mockups' iPhone chrome.
10. **Existing settings stay available.** Profile editing, sound, guided hints, felt, visibility, export and sign-out remain reachable through the profile/settings flow.
11. **Host defaults follow supported event rules.** A new form starts with four players, a 121-point target, public access, casual play and the viewer's spectator preference. Four or eight players, 61 or 121 points, and public/friends/invited access are available. The host occupies a seat and starts the tournament explicitly after the field fills; no scheduled or automatic start is implied by the reference composition.
12. **Discovery reflects live state.** Events are ordered by registration, running, completed and cancelled status. Seat pips match each event's actual capacity of four or eight and always have a written count. Registration opens a working $0 review; already joined, full, running and completed events receive state-specific actions. The proposed allowance is represented as planned, never as an account's available ticket balance.
13. **Membership selection is preview state.** Club is initially highlighted to present the selected design; Free remains the current account plan. Selecting Free changes the footer to “Keep my free membership,” which returns to the profile. Club opens an explanatory dialog. Club Plus is a noninteractive planned card. All proposed commercial amounts are USD.

## Follow-up decisions to resolve later

- Final membership names, price, billing/cancellation terms and included-event allowance policy.
- Rating algorithm, calibration requirements and eligibility of games and formats.
- Verified sportsmanship questions, sampling, reveal timing and moderation policy.
- Season scheduling, noncash reward issuance, allowance restoration and event cancellation policy.
- Payment-provider and store-compliant purchase flow before any real purchase or paid entry is enabled.

These are recorded product decisions, not questions blocking this implementation.

## Verification

- All **68 client tests** and **41 server tests** pass; the server suite includes the real Firestore emulator with zero skips. Client and server builds and typechecks pass.
- Browser verification covers all seven surfaces at **390×844, 360×760, 844×390 and 760×360**, plus scrolled lower sections and the unchanged gameplay counting screen: 54 captures in `artifacts/reimagined-review/`.
- No browser page exceptions, broken images or horizontal document overflow were reported in that matrix.
- A test-owned free event was created through the new host form. A second QA member joined through the free-entry review, withdrew, and the host closed registration afterward. Existing games were not advanced. Planned membership and paid-entry controls did not activate a purchase or entitlement.
- Settings/hints and friend profile navigation were checked. Integration exposed a native Back event-ordering bug; `NativeLifecycle` now dispatches a bubbling, cancelable event from `document`, letting modal/subview capture handlers precede the shell fallback. Seven independent browser checks cover immediate/delayed Settings Back, member/profile/dialog priority, membership review and root navigation; results are in `artifacts/player-back-after.json`.
- Independent manual finish review assessed all 54 captures and the seven references: **8.3/10** initially, with two actionable findings (narrow Membership label wrap and singular achievement grammar). Both were corrected. Targeted confirmation of the affected captures resolved both findings and returned **SHIP, 8.5/10**. This final score is scoped to that confirmation, not a second complete capture review or physical-device certification.

This verifies the local browser implementation, not a new APK install, physical Android insets/keyboard/TalkBack, increased system font size, production auth, real payments or a deployed cloud service. The existing local URL remains the test entry point. No CI/CD was added.
