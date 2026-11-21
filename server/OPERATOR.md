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

Membership mutations change only `active`/`suspended`; they cannot grant roles. Suspending a player does not invent an opponent win or delete an active match. The other player can leave/forfeit; a complete abandoned-game/adjudication policy remains future work.

## Account deletion remains coordinated work

Account deletion is intentionally not a partial Firestore delete. A complete lifecycle must revoke/delete or unlink the Auth0 identity, prevent automatic reprovisioning, resolve active games/tournaments, apply retention rules to shared chat/results/reports, and remove or anonymize personal records consistently. That work remains explicit follow-up. Suspension, restoration and export are implemented now.
