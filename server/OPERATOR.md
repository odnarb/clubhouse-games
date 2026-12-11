# Trusted local operations

Build with `npm run build:server`. Commands run locally using Application Default Credentials and Firestore IAM permissions. They do not use Auth0/development bearer tokens or trust membership role claims. Set up ADC with `gcloud auth application-default login`, or use approved service-account impersonation/workload credentials. Grant this access only to trusted operators: it can directly read and modify Firestore. No operator HTTP endpoint exists.

Every command requires an explicit project and human-readable operator label. Membership changes and report reviews also require `--confirm` to match that project exactly. Operator labels are self-supplied audit context, not authorization; Google Cloud IAM authorizes the credential principal. Configure Firestore Data Access audit logging if authoritative principal-level change records are required; the CLI does not configure those logs. Mutations record `operatorAudit` entries transactionally with the changed record. These commands are examples for an operator to run after configuration; none runs during deployment:

```powershell
# Read open reports; nextCursor indicates another 100-report page.
node server-dist/operator.mjs reports --project YOUR_PROJECT --operator "Brandon"
node server-dist/operator.mjs reports --project YOUR_PROJECT --operator "Brandon" --status reviewed --after REPORT_CURSOR

# Review or dismiss a report with a private operator note.
node server-dist/operator.mjs review-report --project YOUR_PROJECT --confirm YOUR_PROJECT --operator "Brandon" --id REPORT_ID --status reviewed --note "Reviewed the submitted context."

# Suspend or restore membership; these operations preserve roles and data.
node server-dist/operator.mjs membership --project YOUR_PROJECT --confirm YOUR_PROJECT --operator "Brandon" --member MEMBER_ID --status suspended --note "Review required."
node server-dist/operator.mjs membership --project YOUR_PROJECT --confirm YOUR_PROJECT --operator "Brandon" --member MEMBER_ID --status active --note "Review completed."

# Write an export to a new file. Existing files are never overwritten.
node server-dist/operator.mjs export-member --project YOUR_PROJECT --operator "Brandon" --member MEMBER_ID --output "C:\private\member-export.json"
```

For the local emulator, set `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085` and use an explicit `demo-*` project. The CLI refuses remote emulator hosts and an emulator paired with a non-demo project. It never substitutes an ambient project. No API key or token is accepted as a CLI authorization shortcut.

Report listing exposes report content to the trusted operator. Export commands write private data to the specified file instead of printing it. Export files include the member's own Auth0 subject and should be stored/shared privately. The program requests restrictive file permissions where supported; Windows access follows the destination folder's ACLs.

## Export and suspension behavior

Authenticated self-export is `GET /api/me/export`. The server always selects the verified caller, even if a different member ID or role is supplied. Suspended members retain access to this endpoint. Ordinary application routes continue to reject inactive memberships. Suspension takes effect on the next API request; an existing access token does not override the membership document.

Exports exhaust document-ID pages rather than truncating at UI history limits. Included data: account/preferences/statistics/blocked IDs, friendship records, sent/received invitations, messages authored by the member, reports submitted by the member, personal match results and table/tournament IDs. Private game state, other members' messages, reports filed by other members and operator review notes are excluded. Export is a best-effort view across collections while activity may continue, not an atomic database backup. It covers Table121 data, not Auth0's provider-side identity history; provider exports are a separate tenant administration operation.

Membership mutations change only `active`/`suspended`; they cannot grant roles. Casual games hold disconnected seats until a player returns or explicitly forfeits. At an organized tournament table, after roughly 35 seconds without an opponent check-in, the present seat starts a five-minute grace period. If that player also loses contact, the next sustained visit starts a fresh period. The event host can award the match from the bracket, even with spectators off. The waiting player can do the same at their table. Returning to the seat cancels a pending award. The result is recorded as a disconnect, and settlement and bracket advancement run in one transaction.

### Playing with the app in the background

Pressing Home keeps the signed-in seat. The Android Wi-Fi app uses a visible clubhouse connection service. While the app is in the background, it checks for moves roughly every 15 seconds and social events roughly every minute. Each check renews a 15-minute seat and online-presence lease. Closing a permission dialog, switching apps or turning the screen off does not record a forfeit. An actual loss of contact beyond the lease starts the ordinary witnessed recovery process at an organized tournament. Returning cancels a pending award. Members who hide their online status keep that preference.

Android 13 and later ask permission for phone notifications when a member joins the clubhouse. In **You → Settings → Phone notifications**, players can change Android's channels for turns and pings, invitations and friend requests, or tournament news. The app reminds entrants and invitees within 15 minutes of a scheduled start. A friend-host alert requires an eligible visible tournament. The lock screen receives generic text. Notification taps reopen the table, tournament or inbox under the original account and clubhouse.

Wi-Fi delivery requires the phone to reach the running PC. Android battery restrictions or interrupted Wi-Fi can delay an alert. Force-stopping the app or removing its task stops the local connection service. The web client sends background presence while the browser permits it. Release work for closed-app internet push includes authenticated device registration, push delivery and store review. [Android notification permissions](https://developer.android.com/develop/ui/compose/notifications/notification-permission) · [Android foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types) · [Background restrictions](https://developer.android.com/develop/background-work/background-tasks/bg-work-restrictions)

## Local test-account deletion

A signed-in local member opens **You → Settings → Request account deletion**, types their current handle, and submits. The member can export their data and withdraw the request while it is pending. Each new request receives a fresh ID visible in Settings. The local server host processes requests on this PC because local test names are passwordless. Confirm with the person using the test account and match the ID shown in their Settings to the operator listing before running the erasure command.

```powershell
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085'
node server-dist/operator.mjs deletion-requests --project demo-table121 --operator "Brandon"
node server-dist/operator.mjs erase-local-account --project demo-table121 --confirm demo-table121 --operator "Brandon" --member MEMBER_ID --id REQUEST_ID
```

Both identifiers come from the pending request. Once processing begins, the local identity is permanently retired on the current database. Open tables and registering/running tournaments must be left, cancelled or completed first. A rejected eligibility check leaves the request pending and the member can keep playing.

The operator command clears the profile, handle, membership benefits and personal statistics. It removes the member's chats, match records, coaching analyses/choices/usage, friendship and invitation records, and their ID from other members' block lists. The live database keeps the internal member ID to resolve opponents' shared results and brackets. The member's historical seat name is replaced with “Former player.” Shared table and event titles, other members' content, moderation reports and operator audit records are retained. Short-lived rate-limit buckets expire through normal maintenance.

The same command resumes interrupted cleanup. Run `deletion-requests --status processing` with the same project and operator options to find interrupted requests. Repeating a completed request returns the existing completion receipt. The commands require a loopback Firestore emulator, a `demo-*` project and a nonproduction environment.

Existing snapshots, earlier exported files and offline practice on the phone have independent lifecycles. Restoring a snapshot from before erasure can restore personal data and the previous login. Reconcile erasures before reopening such a restore or use a verified post-erasure snapshot. Live Auth0 deletion, provider-side revocation and production retention decisions require a separate workflow.
