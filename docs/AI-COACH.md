# Club Plus and Club Pro coaching

## Before launch

The in-game AI coach launcher is temporarily disabled through `TABLE_COACH_LAUNCHER_ENABLED` in `src/mvp/CoachPanel.tsx`. Existing notebooks and postgame reviews remain available. Before launch, enable the flag and verify the floating button directly above the bottom-right scoring guide. Check both orientations, Normal and Large modes, accessible button names, plan limits and tournament exclusion. The standard question mark opens the free scoring guide.


The AI coach uses Table121's local cribbage engine. It is deterministic card analysis, not a conversational model or a connected LLM service. No API key, external model request or transfer of a player's cards to another provider is involved.

## Available analysis

- Discard: compares all 15 pairs from the player's own six-card hand. For each kept hand, it averages the score across the 46 possible starters. Ranking adds a disclosed crib-connection heuristic for pairs, fifteens, fives, adjacent ranks and matching suits. The displayed average is the kept hand only, not a projected complete game or crib score.
- Pegging: considers legal cards, immediate scoring and a bounded estimate of possible one-card replies from unseen cards. A Go is recommended when nothing fits. It never inspects the opponent's actual cards, undealt deck or unshown crib.
- Advice explains the recommendation and offers up to two alternatives. It never plays, discards or otherwise changes the game for the user.

The first implementation supports current-position advice at connected casual tables. Free-form questions, conversation history, full-hand search and a cloud LLM are not implemented. Offline practice does not acquire a paid entitlement from its browser storage.

Club Pro now also supports a [private coaching notebook](COACH-NOTEBOOK.md): saved analyses, notes, bookmarks, recorded own choices and reviews after completing a casual game. Rereading existing advice does not charge quota. Reviews cover recorded coached decisions only; they are not full-game or offline-practice replay.

## Plan and competition rules

| Plan | Proposed monthly analyses |
| --- | ---: |
| Free | 0 |
| Club | 0 |
| Club Plus | 20 |
| Club Pro | 100 |

The shared plan file supplies these limits to the UI and server. Monthly periods are UTC calendar months. Unused analyses do not roll over; a plan change retains the current month's used count. Pricing and allowance policy are proposals pending product/billing decisions. Selecting or reviewing a plan does not activate it. New accounts remain Free.

The server rejects coaching in **every tournament**, regardless of plan, and in rated games. Only an active, seated player may ask, during their own discard or pegging decision. Spectators, inactive members, stale table revisions and already-completed actions are rejected without spending an analysis. The client cannot provide or override a hand, membership tier or quota.

## Accounting and privacy

`GET /api/coach` returns the authenticated member's own current usage. `POST /api/tables/:id/coach` accepts `{ requestId, revision }`. A successful response includes advice, the table revision it describes, and remaining usage. Analysis and usage are written atomically, with a 12-new-requests-per-minute guard. Concurrent requests cannot exceed the monthly allowance. Retrying the same request for the same position returns the stored response without a second charge; reusing its key for a different position is a conflict. Tournament, seat and membership authorization is checked before returning cached advice.

The UI clears the visible recommendation when the table revision changes. Failed network requests retain their key for retry. Advice already obtained can be re-read while that dialog remains on the same position. Closing the dialog and explicitly requesting another analysis is a new request and can consume another allowance unit.

The server stores actor-scoped analysis responses and monthly usage in `coachAnalyses` and `coachUsage`. A member's data export includes their own records and no other player's coach history. Production retention/deletion policy remains part of the existing account-lifecycle launch work.

## Local testing without billing

Use a distinct local QA login, sign in once, then assign its test plan from a trusted terminal:

```powershell
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085'
$env:FIRESTORE_PROJECT_ID = 'demo-table121'
node --import tsx server/local-membership.ts --member coach_demo --tier plus
```

Use `--tier pro` for the larger allowance or `--tier free` to remove the test entitlement. The command accepts only existing `dev:` memberships in a `demo-*` project on a loopback emulator, and rejects production/deployed environments. It does not reset usage, process payments or grant production subscriptions. The normal account-update endpoint cannot change a tier. Refresh the profile after a test plan change.

Production subscription activation, billing webhooks and final membership terms remain unconfigured. There is no public entitlement-granting endpoint.

## Verification

Focused tests cover deterministic/legal advice, own-hand-only inputs, free-plan rejection, client elevation attempts, tournament/rated eligibility, spectator and turn restrictions, stale revisions, atomic quota exhaustion, idempotent retry, UTC-month rollover, HTTP enforcement and actor-only export. The same service cases run against memory and the Firestore emulator. Root integration captures cover the actual coach dialog separately; service tests do not certify physical-device presentation.
