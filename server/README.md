# Table121 API

The Node 22+ service hosts the built React app and an authenticated JSON API. It uses the same pure cribbage rules as offline practice, but online state, card selection, shuffle, legality, scoring and match settlement belong to the server. `shared/protocol.ts` is the client contract. `server/model.ts` contains private persistence types and must never be exposed by an endpoint.

## Running and validating

From the repository root:

```powershell
npm run build:server
npm run server:start
npm run typecheck:server
npm run test:server
```

Use the repository's `scripts/dev` helpers for the frontend/API/Firestore emulator configuration. A minimal disposable local API requires `DEV_AUTH_ENABLED=true` and `STORAGE_DRIVER=memory`; send `Authorization: Bearer dev:alice` and `Bearer dev:bob` from two clients. The service binds only to loopback in development-auth mode. Memory data is lost on restart.

For real Firestore transaction tests, start the emulator, then run:

```powershell
$env:FIRESTORE_EMULATOR_HOST='127.0.0.1:8085'
npx tsx --test tests/server/*.test.ts
```

The conformance tests run against both the memory adapter and actual Firestore SDK. Each emulator case uses its own `demo-table121-*` project. Without this variable the Firestore suite is explicitly skipped; memory tests alone are not evidence of Firestore compatibility.

When the local emulator imports a saved clubhouse snapshot, it also seeds that snapshot into newly opened project namespaces. The test harness therefore clears the imported copy only inside its freshly generated `demo-table121-test-*` project before each case. It verifies the exact generated project ID and only accepts a loopback emulator. The running `demo-table121` clubhouse is never cleared. Independent sentinel checks confirmed writes/deletes stay isolated and preserved the clubhouse's document counts and known-table hash; evidence is in `artifacts/firestore-project-isolation.json`.

## Authentication and access

Production requires `AUTH0_DOMAIN` (or an HTTPS `AUTH0_ISSUER`) and `AUTH0_AUDIENCE`. The API accepts RS256 access tokens after signature/JWKS, issuer, audience, expiry, issued-at and subject checks. Auth0 Universal Login provides registration, login and password recovery; passwords never reach this API. No Auth0 Action or email claim is required. The verified subject maps to a stable server member ID. A first login provisions a free, active membership. Client requests cannot set membership status or roles. `ADMIN_SUBJECTS` may provision explicitly named initial administrators; existing roles remain server-owned data.

All `/api` routes require a bearer token. `/healthz` is public. Development identities, memory storage and the Firestore emulator are forbidden when `NODE_ENV=production` or a Cloud Run/Functions deployment marker is present. The maintenance function also rejects emulator configuration. The deployed Firestore client rules deny direct client access; only the server service account uses the SDK.

`CORS_ORIGINS` is a comma-separated list of exact origins. Same-origin requests are also accepted for the hosted app. JSON bodies are limited to 16KB. Responses from the API are not cached. Public responses omit Auth0 subjects and email. Blocks are enforced in friend discovery/requests, invitations, chat and rematches. Suspended members cannot use application routes.

## Endpoint reference

| Method and route                        | Request / response                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| `GET /api/me`                           | `Me`, including profile, free membership, preferences, statistics and blocked members |
| `GET /api/me/tournament-seats`          | Active tournament and table IDs assigned to the signed-in player |
| `PATCH /api/me`                         | Optional `displayName`, `handle`, `bio`, partial `settings`; returns `Me`             |
| `GET /api/members?q=handle`             | `{members}`; handle prefix search, minimum 2 characters                               |
| `GET /api/social`                       | Friends, incoming/outgoing requests, usable table invites, and pending tournament invitations |
| `POST /api/me/activity` | Signed-in member's foreground/background heartbeat and current private notification destinations. The request accepts `background`, optional `club` and an optional recent start timestamp `since`. |
| `POST /api/friend-requests`             | `{memberId}` → request                                                                |
| `POST /api/friend-requests/:id/respond` | `{accept:boolean}`; recipient only                                                    |
| `DELETE /api/friends/:memberId`         | Remove friendship/request                                                             |
| `POST /api/blocks/:memberId`            | Block and remove friendship                                                           |
| `DELETE /api/blocks/:memberId`          | Unblock                                                                               |
| `GET /api/tables?view=public\|mine`     | `{tables}` filtered by access                                                         |
| `POST /api/tables`                      | `CreateTableInput` → snapshot                                                         |
| `POST /api/tables/quick-match`          | `{requestId}` finds or opens a public 121-point quick table and returns its snapshot |
| `POST /api/tables/:id/clock`            | `{requestId,revision,settings}` applies the host's timer or opens a quick-match proposal |
| `POST /api/tables/:id/rules`            | `{requestId,revision,rules}` updates a host's waiting custom table. Use `rules: null` for ordinary play. |
| `POST /api/tables/:id/clock/respond`    | `{requestId,proposalId,accept}` answers the identified quick-match proposal |
| `GET /api/tables/:id`                   | Authorized `TableSnapshot`; also used for spectating/reconnecting                     |
| `POST /api/tables/:id/join`             | `MutationRequest` → snapshot                                                          |
| `POST /api/tables/:id/actions`          | `ActionRequest` → snapshot                                                            |
| `POST /api/tables/:id/leave`            | `MutationRequest`; closes waiting table or forfeits active game                       |
| `POST /api/tables/:id/rematch`          | `MutationRequest`; both players consent before a new game                             |
| `GET /api/tables/:id/chat`              | `{messages}`; latest 100 messages, chronological order                                |
| `POST /api/tables/:id/chat`             | `{requestId,text}` → message                                                          |
| `POST /api/tables/:id/invites`          | Hosts send `{memberId, requestId}`. Reuse the request ID when retrying a send.         |
| `POST /api/invites/:id/respond`         | Send `{accept, offerId}` from the inbox. Accept returns the table. Decline returns HTTP 204. |
| `GET /api/history`                      | Personal results with card previews and point totals. Free members see the latest 50. Club members can page through earlier games with the returned cursor. |
| `GET /api/history/:id`                  | The owner's match, with recorded deals, discards, pegging plays and counts that reached the table. The same archive access applies to a direct link. |
| `POST /api/reports`                     | `{memberId,tableId?,reason}` → report ID; reports are not publicly readable           |
| `GET /api/tournaments`                  | `{tournaments}` filtered by access                                                    |
| `POST /api/tournaments`                 | `CreateTournamentInput` → tournament; free entry only                                 |
| `GET /api/tournaments/:id`              | Tournament/bracket                                                                    |
| `POST /api/tournaments/:id/register`    | Join registration before start                                                        |
| `POST /api/tournaments/:id/withdraw`    | Withdraw before start                                                                 |
| `POST /api/tournaments/:id/cancel`      | Host only; cancel registration before start, retaining the event for its members      |
| `POST /api/tournaments/:id/invites`     | `{memberId}`; host only                                                               |
| `POST /api/tournaments/:id/schedule` | Host updates the start time during registration with `{scheduledStartAt, scheduleRevision}`. |
| `POST /api/tournaments/:id/rules` | Host updates scoring during registration with `{revision,rules}`. |
| `POST /api/tournaments/:id/start` | Host starts after all seats fill and the optional scheduled time arrives. |

Display names allow 2–32 characters, handles 3–20 lowercase letters/digits/underscores, bios 160, table names 28, tournament names 3–40, chat 240 and report reasons 5–1000. Handles are transactionally unique. The authenticated subject is always the actor; a supplied actor ID or role is ignored.

## Online match semantics

Custom table creators can set `turnClock: {seconds,bell}` at creation or from the table. A duration of zero disables the clock. Supported durations are 15, 30, 60 and 90 seconds. The server assigns each seat an absolute deadline in Unix milliseconds when a decision opens. Overdue moves remain playable. Each seat has its own deadline for discarding and for marking itself ready after reviewing scores. Reopening a table and toggling only its bell preserve the existing deadline.

Quick match resumes the member's active quick table, joins an eligible waiting player, or opens a waiting table. Either seated player may propose a clock change during play. The other seat can accept or decline, and the proposer can cancel. Moves can continue during the vote. Acceptance addresses the exact proposal ID, and the server reconciles deadlines in the same transaction.

The host is seat `you`, the guest `opp`. These are stable engine seat identifiers, **not a claim that the current viewer occupies `you`**. Render from `snapshot.seat`; spectators have null seat and empty `ownHand`. Never reuse the full offline `GameState` as an online snapshot.

Poll an active table approximately once per second. A request includes a unique `requestId` and the last observed `revision`; action requests require the revision. On a network retry, reuse the exact request ID and payload. On `409 REVISION_CONFLICT`, refresh the snapshot and make a new deliberate request. The last 200 table mutations are deduplicated, and chat IDs are durably deduplicated.

Table and tournament creation accept an optional `requestId`. The client captures one key with the original form submission and reuses it for an explicit retry after connection loss. The server derives an actor-scoped document ID and stores a private fingerprint of normalized options in that document. Concurrent duplicates return the same existing resource without another rate charge; different options with the same key fail with `409 IDEMPOTENCY_CONFLICT`. A retry returns current state, including a closed table or cancelled tournament, rather than recreating it. Older clients without a key retain separate-creation behavior. This uses the existing table/tournament collections and needs no new index. Reports have no retry key and are not automatically resubmitted.

Use `availableActions` and `legalCardIds` to render controls. Both players can discard two of their six cards. The server cuts after both discard and enters counting when pegging ends. Automatic scoring counts the nondealer’s hand, the dealer’s hand and the crib in order. Both seats and spectators can immediately inspect the completed counts in `game.show.review`. Each seated player sends one `continue` after reviewing. The second ready player starts the next deal. Simultaneous taps from the same revision count once each. Reaching 61/121 ends the game immediately, so the review includes only the counts reached in play. All completed/forfeited games update both members' statistics and history once in the same transaction. Rematches require both players' consent.

The first deal and every rematch begin with a uniformly shuffled pack. For later casual hands the server gathers the 52 cards from the stock, starter, hands and crib, riffles the pack and cuts it. Bracket matches, custom tournament tables and stored rated games start from an independently shuffled pack every hand, then apply four or five riffles and a cut. All live draws use `node:crypto.randomInt`.

The server calls Go whenever the player on turn holds cards and none fit under 31, and records the call in play history. Reconnecting to an older table resumes a pending Go automatically. Older clients may still send the `autoGo` boolean on creation or rules updates.

Custom tables enable tournament mode by supplying `rules` with the booleans `manualPegging` and `muggins`. By default players count their own hands and the dealer counts the crib. Manual pegging adds a declaration after each play, including zero, as well as Go and heels. Set `rules.manualCounting: false` to score all plays, hands and cribs automatically and skip muggins. Coaching stays off in tournament mode. Bracket matches and rematches inherit the host's choices.

During a pending count, `game.turn` identifies the player who must act. The owner submits `declare-count` with an integer from 0 to 29. An overcount scores zero and uses the attempt. With muggins on, the other player gets one `claim-muggins` action after every declaration unless the owner has already pegged out. Zero passes, a claim within the uncredited total earns the amount claimed, and an excessive claim earns zero. Once the declaration and any muggins claim are resolved, the server publishes that count and opens the next declaration. After the crib, both players can review the completed counts and mark themselves ready.

Public/friends/private visibility is checked for every snapshot, action and chat operation. An invitation grants access only while pending and unexpired, or after acceptance. Accepted players retain game access. Spectating can be disabled by the table host. A block does not destroy an existing game; players can complete it or forfeit, while chat/rematches are denied between the blocked pair.

Each host has one current table invitation per recipient. Sending a newer invitation replaces the earlier offer and removes its private invitation access. Leaving a waiting table closes its invitations. Back keeps a custom seat available. A replacement closes an empty waiting table created specifically for that friend. An accepted game continues when a new invitation arrives. Older inbox actions return `409 INVITE_REPLACED` on acceptance or HTTP 204 on dismissal. Refresh the inbox to see the current invitation.

The inbox shows table invitations with a seat or spectator spot available. `tournamentInvites` contains visible tournament invitations for members who can still register. Starting or cancelling a tournament removes it from this inbox.

Tournament hosts choose four or eight entrants and single or double elimination. With double elimination, a first loss moves a player into the lower bracket. If the lower-bracket winner beats the undefeated finalist, they play a deciding match. The host starts a full field, the shuffle uses `node:crypto`, and the server settles each match transactionally. The clubhouse uses the member’s assigned seat to open the next match. Entry is free.

Before play begins, only the host can cancel registration. Cancellation retains entrants and invitations so affected members can read the final `cancelled` state; it creates no matches or game results. Repeated cancellation is idempotent. Starting and cancelling compete in one transaction boundary, and a cancelled event cannot be restarted.

## Storage and maintenance

Collections: `members`, `handles`, `tables`, `friendships`, `invites`, `messages`, `reports`, `matchRecords`, `rateLimits`, `tournaments`, `operatorAudit`. Composite indexes are in the repository's Firestore index definition. Server game documents include secret cards, so direct access must stay denied. Firestore transactions defer all physical writes until reads finish. Tournament rounds are stored as `{matches: [...]}` wrappers because Firestore rejects directly nested arrays; the public API remains `rounds[][]`.

The IAM-private Gen2 HTTP function exports `maintenance` and accepts POST only. Cloud Scheduler invokes it with OIDC. It expires pending invitations, closes stale waiting tables, expires old pending friend requests, and removes expired rate buckets in bounded batches. Active matches and completed history are retained. Invitation authorization checks expiry immediately and does not depend on the cleanup schedule. Configure platform IAM to deny unauthenticated function invocation.

## Remaining production work

Cloud deployment and real-provider login need a GCP project, region and Auth0 tenant. The polling lobby scans the latest 200 tables and events. Social lists return up to 200 per state, personal tables 100 and chat 100. Personal history shows 50 results for Free and offers cursor pagination for Club, Plus and Pro. Larger lobby and chat archives, abandoned-game handling and production observability remain open. The [operator CLI](OPERATOR.md) handles reports, suspension, restoration, account export and confirmed deletion of local test accounts. Production deletion across providers, real purchases, entry fees and refunds require product and operations decisions.

## Member data export

`GET /api/me/export` downloads the authenticated caller's `MemberDataExport`. It ignores supplied member IDs, remains available during suspension, and permits two exports per minute. The export exhausts document-ID pages rather than applying UI history limits. It includes the caller's own Auth0 subject and personal account data; treat the downloaded file as private. Opponent hands, deck/crib state, other authors' messages/reports and operator review notes are excluded. See [operator and data lifecycle documentation](OPERATOR.md).
