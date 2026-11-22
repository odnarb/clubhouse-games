# Table 121 local MVP · 0.2.6 (Android build 8)

## What to try on two phones

1. Join the host PC's Wi-Fi and open the download page on port 5173. Install the local Android edition on both devices. In **Local server**, enter the address shown on the page. Use different local player names. On this setup the page is [Table 121 for Android](http://192.168.1.243:5173/download).
2. Create a 61-point table, invite the second player and finish the game. Both players can open **You → Match history** and expand the hand-by-hand scorecard. Pegging, hand, crib and heels points are shown from each player's seat. At game end, the scorecard credits the actual distance the peg moved to the finish.
3. Choose **Play offline practice** and play the lodge bot. After the game, open **You** and expand **Your cards and choices**. Each hand saves your keep, discard, starter and pegging decisions, including Go. Practice stores the eight newest results on that device. A game saved by an older version can show a partial review beginning with the first recorded hand.
4. Use the provisioned local identity `plus_demo` or `pro_demo` to try **You → Settings → Table felt and card back**. Spruce & copper and Plum & antique gold affect the actual table and card backs. Club, Plus and Pro can browse past the newest 50 online results. Free can browse its latest 50. The plans page remains a preview for purchases.
5. Create a free-entry tournament as a Club, Plus or Pro host and set a start time. A second device displays the time in its own zone. The host can change or clear the schedule before the tournament starts. A full bracket is started by the host when the scheduled time is reached. Free hosts can run on-demand events.
6. In **You → Settings**, export your account or open **Request account deletion**. In local testing, a member can withdraw a pending request. A trusted operator must confirm the exact request before cleanup. Earlier backups, exports and device-local practice have separate lifecycles. [Operator procedures](../server/OPERATOR.md)

## Acceptance and remaining work

**109 client, build and backup tests** and **66 backend tests** passed with zero skips. The backend run included a real Firestore emulator. Client/server TypeScript checks, the production asset build and server/function bundles passed. The npm production-dependency audit returned zero known vulnerabilities. Local deployment checks exercised 17 PowerShell scripts and 15 Firestore indexes.

Both signed debug APKs are 19,956,415 bytes. Each has 68 verified runtime assets. Full downloads over the Wi-Fi server matched these SHA-256 digests.

| Android edition | SHA-256 |
| --- | --- |
| Local Wi-Fi | `5fd91c5129a8b6180ae39be903102fcec94bcf48fff12c9b1b4c7eafceedd264` |
| Standalone offline | `e08e2532628693dec805ba797f971106e094668129979f2395c29d1b53e00fe6` |

| Area | Evidence or remaining acceptance |
| --- | --- |
| Android 12 | The stock API 31 emulator and its original WebView exposed unsupported request and layout APIs. After repair, two-seat games finished 61–56 and 121–103. The app recovered the exact hand and revision after a network interruption, accepted the discard, and survived rotation between 360×736 and 760×336. The Android share sheet opened a real export. A separate 5,242,889-byte streamed fixture matched the source checksum on the emulator. [Native acceptance](NATIVE-LOCAL-APP.md) |
| Rules and history | The engine tests reconcile hand scorecards with the final pegs across 20 full games. The service suite plays a two-player match, checks both scorecards and exercises tied timestamps, actor-scoped cursors and membership downgrades. |
| Saved practice | A complete practice match survives a fresh WebView session with the player's original cards and decisions. Rematch starts a fresh review and retains the completed game. |
| Release packaging | A production Android App Bundle built in an isolated checkout with a disposable signing key. Strict signature verification accepted the intended alias and rejected a different alias. The test key was removed. Use a publisher-owned upload key for a Play build. [Release command](../ANDROID.md) |
| Browser | Two independent players in Denver and London exercised tournament scheduling. Chrome checked club table styles, archive boundaries, account-deletion request/withdrawal and the width of the scorecard at 360×760 and 760×360. |
| Firestore | Account cleanup was interrupted and resumed against isolated test data. Two workers processing the same request returned the same receipt. Other accounts' private records were checked. Production provider and retention policy remain open. |
| Local infrastructure | Auth0 and Firestore provisioning scripts passed offline validation and dry runs. Local multiplayer uses the PC's Firestore emulator. Start, snapshot and restore procedures are in [local testing](LOCAL-TESTING.md). |
| Off-PC recovery | The host can explicitly copy a verified snapshot to a private backup drive. Recovery verifies and imports the selected copy using the stopped-stack restore command. The Windows CLI round-trip, interrupted copy, retry and conflict handling passed with disposable data. [Backup and recovery](LOCAL-BACKUPS.md) |
| Hosted downloads | The local page serves the signed debug APKs and QR. The Cloud Run build accepts an optional published Play listing and exposes its QR only when configured. Chrome checks verified both states and matched the rendered QR against the expected destination. A real listing and Play distribution still require the publisher. |
| Physical devices | Play a complete 121-point game on the Galaxy S10e and a second phone or tablet. Check real Wi-Fi loss/rejoin mid-turn, backgrounding, device rotation, TalkBack, the chat keyboard, and export from the Android share sheet. |
| Public release | Choose a GCP project/region, Auth0 tenant and application, Play listing and upload key. Verify provider signup, token renewal, native callbacks and an internal Play install. Approve pricing, event eligibility and billing/refund rules before enabling charges. Establish production monitoring, backups, deletion handling and restore procedures before opening registration. |

The product still uses engine-based coaching for eligible casual games. Pro review of online decisions covers moves where the player actually asked the coach. The full personal practice review runs offline. Existing match summaries stay available where the original game never recorded a scorecard.

An independent critique scored the reviewed account lifecycle, archive, scorecard, Club styles, local Android compatibility and release tooling **9.8/10 for code and 9.8/10 for simplicity**. The reviewer checked the screens in both orientations, Free-tier behavior, cursor ownership and concurrent account cleanup. The release review reran 31 compatibility/download checks and verified both APK digests. An interrupted multi-file APK publication can temporarily hide that edition until the build is retried.
