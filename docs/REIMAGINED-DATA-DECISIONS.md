# Reimagined screens — data decisions

November 21, 2026. The user authorized incorporating the supplied screens, documenting ambiguities and continuing. The archive's sample numbers and future-business descriptions are reference content, not instructions to invent player records or enable purchases.

## Implemented data support

- `GET /api/members/:id/profile` returns the real member identity, free membership tier, completed online results, recent visible matches, visible tournament participation/wins, relationship state, and an authorized spectatable table when available.
- Account settings, authentication subject, role, block lists, hidden hands, private table identifiers and inaccessible tournament details are excluded from this public projection. Mutual blocks and suspended targets return not found. Hidden presence suppresses Watch.
- The completed-game aggregate includes played-out matches and forfeits, as the existing server record does. Offline bot practice is stored separately and never enters these human-game figures.
- Recent match detail is limited to the latest ten viewer-accessible records among the most recent fifty matches. Tournament counts cover started or completed events visible to the viewer; merely registering, withdrawing or a cancelled event does not create an achievement.
- Table/tournament creation, snapshots and match history carry optional `matchType`. Existing records and omitted values resolve to `casual`. Existing idempotency fingerprints remain compatible for casual retries.

## Documented decisions pending later product work

1. **Skill calculation:** no rating algorithm, calibration threshold or bands have been approved or implemented. Skill is explicitly `unrated`, its numeric value is `null`, and calculation is `not-active`. Ranked trends and the sample 1,420 rating are not fabricated. Creating rated tables/events is rejected with `RATING_NOT_ACTIVE`; the UI may show a clearly unavailable Rated choice.
2. **Sportsmanship:** there is no verified-opponent feedback collection/reveal workflow yet. The API labels the feature `not-active` and returns zero verified feedback, rather than the mockup's positive scores. This must remain visually distinct from skill rating.
3. **Commercial access:** all actual memberships and tournament entries remain free. Proposed Club prices, four/eight-ticket allowances, member-event usage/restoration and cash-entry receipts do not grant entitlements, deduct entries, charge money or create payout obligations.
4. **Profile privacy:** completed win/loss aggregates are public profile information, while match/event details honor the viewer's existing access. A profile may therefore show fewer recent rows or achievements to another member than to its owner. A richer privacy preference is deferred.
5. **Direct messages:** current social messaging remains table chat. No direct-message service is implied by the supplied profile's Message control.

These are implementation assumptions, not user-approved economic terms. Future rating, feedback and payment work should replace the unavailable states with verified server-owned data and corresponding transaction tests.

## Verification

Server TypeScript validation passed. All **41 server tests passed**, with **zero skips**, across the memory adapter, real local Firestore emulator, and HTTP boundary. New coverage checks profile authentication and field redaction, real result projection, private-history filtering, mutual blocks, hidden presence, blocked-opponent watching, tournament achievement visibility, legacy casual defaults, and transactional rejection of unavailable rated creation. Existing full-game, concurrency, idempotency and hidden-hand tests remained green. Emulator tests use isolated disposable project namespaces; the running local clubhouse data was not altered.
