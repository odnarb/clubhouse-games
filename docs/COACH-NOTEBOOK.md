# Club Pro coaching notebook and saved-game review

The connected app now has an actor-private coaching notebook for active Club Pro members. The local `pro_demo` account can exercise it without payment setup. Club Plus still has current-position coaching; the notebook and review routes require Pro on the server. Changing a profile or selecting a membership preview cannot grant access.

## Saved decisions

Each successful coach request retains its existing quota charge and now also saves the player's own hand and the public context used by the engine. It does not save the opponent's hand, the undealt deck, or an unshown crib. The notebook shows the original recommendation, explanations and alternatives, plus a private note and bookmark. Reading or annotating an existing analysis consumes no additional coach allowance.

When a player makes the corresponding legal discard, card play or Go, that accepted action is recorded in the same transaction as the game move. A recommendation comparison says only whether the chosen action matches that saved recommendation. It is not an accuracy rating, proof of an optimal move, or an estimate of points lost. An invalid move or a forfeit never invents a recorded choice.

The decision identity includes member, table, game number, hand number and authorized position. An opponent's discard can change the table revision without losing the association with the player's still-pending discard decision. Rematches retain distinct game numbers. Repeated coach requests at the same position remain separate saved analyses and retain their existing quota behavior.

Historical analyses created before this feature remain readable. Their missing hand context, game number and chosen action remain explicitly unavailable. They are not reconstructed from a later hand or guessed from a current table.

## Completed game review

Review is available after a casual, non-tournament game has an actual member-owned match record, including a game ended by forfeit. It groups that member's saved analyses for the specific table and game number and shows the actual final score and result. It remains available after a rematch starts.

Coverage is **coached decisions only**. This is not a complete replay, a full-game skill grade, new free-form AI analysis, or a review of unrecorded moves. A completed game with no saved analyses has an empty review. Offline practice history is not connected to these server records.

## Discards in match history

In **You → Match history → Cards**, Club Pro members can open **Review this discard** on a completed casual hand with a saved original six and two submitted discards. This also works when the player made the decision without asking the live coach. The server checks the requesting member, match ownership, the recorded game classification and the table’s current classification. Earlier records without enough information to establish eligibility omit the action.

The review compares the selected throw with an alternative before the cut. Each kept hand is averaged over the 46 unseen starters. The crib estimate enumerates all pairs the opponent could throw from those unseen cards and all remaining starters, assuming equally likely opposing throws. An opponent’s habits, pegging and board position can affect the best real-game decision. The actual starter and recorded hand award are shown separately when available. Opening a review spends no monthly live coaching allowance.

`GET /api/history/:id/discards/:hand` accepts no custom cards. Offline practice can also review a completed ordinary practice hand after the device has loaded an eligible Pro membership. The **Daily discard** puzzle in the lodge is available to everyone and uses the same comparison on a published six-card deal. A connected account has one committed answer each UTC day. Offline choices are saved on the device. When the same account opens the puzzle online, an existing server answer takes precedence. The puzzle awards no match statistics or rating.

## API and limits

All routes require a bearer token and an active Pro membership:

| Route | Behavior |
| --- | --- |
| `GET /api/coach/notebook?limit=20&cursor=...&bookmarked=true` | Own saved analyses, newest first; optional bookmark-only filter |
| `PATCH /api/coach/notebook/:id` | Partial update of `note` and/or `bookmarked`; returns the saved entry |
| `GET /api/coach/review/:tableId/:gameNo?limit=20&cursor=...` | Own completed casual game's saved analyses and real result |

Page size is 1–40; the default is 20. Cursors use creation time and document ID to avoid duplicates/skips when timestamps tie, and are scoped to the actor and current filter/game. Queries are bounded and corresponding Firestore composite indexes are included. Review summary counts describe the returned page (`summaryScope: "page"`), not every move in the game. `nextCursor` indicates more saved analyses. Repeated analyses count separately.

Notes are trimmed, limited to 1,000 characters and checked for control characters. Annotation mutations are limited to 30 per member per minute; each partial update reads the latest record transactionally. Unknown update fields cannot alter the actor, advice, original hand or entitlement. Another member's entry returns the same unavailable response as a missing entry. Responses use `Cache-Control: no-store`.

Every notebook projection excludes entries tied to a tournament/rated table, including cached records if a table's classification changes. Review also checks the actual completed match and current table classification. The existing coach request still enforces its original seat, turn, revision, casual-only and tournament restrictions.

`coachAnalyses` retains notes, bookmarks, authorized position and game metadata. `coachDecisions` stores only matching accepted own actions; it never creates a public move feed. The member's portable data export includes their own annotations, hand context and recorded choices. Production retention/deletion remains part of account-lifecycle work and must include both collections.

## Verification

Seven focused checks passed with no skips: three conformance cases against memory, the same three against the real local Firestore emulator, and one HTTP case. They cover Pro/Plus/Free and inactive-member gates, actor privacy, note validation, bookmarks, equal-timestamp pagination, cursor scope, unchanged usage on reread, accepted-action capture across an opponent revision, invalid-action rejection, forfeit truthfulness, rematch history, legacy records, and tournament/rated cache exclusion. These backend checks do not certify the native notebook layout or physical-device interaction.

The full backend regression suite subsequently passed **55/55 tests, zero skips**, including the real Firestore adapter and existing complete-game, social, tournament and transport flows. Server TypeScript checking passed. Evidence is in `artifacts/notebook-server-suite.log`.
