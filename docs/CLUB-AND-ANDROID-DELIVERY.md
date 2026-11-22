# Club plans, Android delivery and cribbage board

Updated November 21, 2026. This extension adds Club Plus/Pro comparisons, an engine-based coach for eligible casual games, a phone/tablet download path and a more realistic cribbage board. The user's reference to the “chess board” was interpreted as Table121's existing cribbage board. No chess mode is introduced.

Version 0.2.6 includes bundled screens, configurable local connections, offline practice review and automatic database snapshots. The current acceptance record covers the APKs and local Club benefits. The 0.2.4 package evidence below is historical. [Local delivery](LOCAL-MVP-0.2.6.md)

## Single-event scheduling

Club, Club Plus and Club Pro hosts can set, reschedule or clear a single tournament's start time while registration is open. Guests see the date in their device's time zone before joining. The host starts a full bracket once the appointed time arrives. Basic on-demand hosting and entry remain free. A host who returns to Free can keep an existing date or clear it. Season and member-entry benefits in the original plan comparison below remain proposals.

## Membership status

The membership page is available at `/membership` before sign-in and through the connected account screens. Selecting a plan changes the comparison and preview only. The current plan is shown separately; new memberships remain Free. No purchase, payment collection or production entitlement activation is implemented.

| Plan | Price shown | Proposed monthly coach analyses | Other benefits shown |
| --- | --- | ---: | --- |
| Free | $0 | 0 | Existing core play, private tables, free tournaments, profile/history and guided interaction hints |
| Club | $7.99 USD/month, proposed | 0 | Scheduled events, two extra table styles and deeper history. Four monthly member-event entries are proposed. |
| Club Plus | $14.99 USD/month, proposed | 20 | Club benefits and casual-game coaching. Eight monthly member-event entries are proposed. |
| Club Pro | To be confirmed | 100 | Plus benefits, private coaching notebook and coached-decision review. Event allowance is undecided. |

The monthly 20/100 quotas and the displayed Club/Plus prices are working proposals. Member-event allowances remain subject to approval. Free tournaments accept entries independently of these allowances. Single-event scheduling is available to eligible hosts, and Pro players can use the coaching notebook and completed casual-game review.

The coach itself is implemented for eligible, seated Plus/Pro test members at connected casual tables. It analyzes a player's current discard or pegging decision, explains legal options and offers alternatives. It never plays for the member. Every tournament and rated game is excluded by the server. Monthly usage, retry protection and authorization are enforced on the backend; client profile changes cannot grant access. [AI-COACH.md](AI-COACH.md) is the authoritative description of the engine, quota accounting, privacy and restricted local test-plan command.

“AI assistant” here means deterministic cribbage-engine guidance. Free-form chat, cloud LLM integration, complete-game analysis and offline paid coaching are not implemented. Final pricing, allowance policy, billing provider/store purchase handling and production entitlement provisioning remain product/release decisions.

## Android first, with browser access

The browser welcome/clubhouse surfaces point to `/download`. The page puts the Android phone/tablet action first and provides a download QR, version, size, installation instructions and APK SHA-256 when a local build is available. Browser continuation and membership exploration remain reachable. Installed native apps hide the download promotion.

The verified local address for this delivery is [192.168.1.243:5173/download](http://192.168.1.243:5173/download). It requires the PC's local stack to be running and the phone/tablet to be on the same trusted Wi-Fi. This is a private LAN address, not a public download site.

The Vite development server exposes only these download routes when explicit local development and LAN mode are enabled:

| Route | Source or behavior |
| --- | --- |
| `/downloads/latest.json` | Metadata for available APKs whose adjacent JSON manifests pass validation |
| `/downloads/Table121-Local.apk` | `artifacts/Table121-Local-debug.apk` |
| `/downloads/Table121-Offline.apk` | `artifacts/Table121-MVP-debug.apk` |

The middleware supports GET/HEAD, returns `no-store`, rejects other download paths and does not expose the artifacts directory. It is attached to development serving, not the production bundle. Metadata is written by the build script after signature verification and includes version, byte count, SHA-256, build time and the packaged local server origin.

The download page prefers the local APK only when its recorded server origin exactly matches the page's origin. Otherwise it offers the standalone APK if available. The QR encodes the primary APK's absolute URL on this server. Missing builds have an explicit waiting state; failed manifest requests have a retry action; failed QR generation preserves the download button.

The two APK editions use the same package ID and development signing key. Installing one updates the same app; they are not separate apps that run side by side. The local edition loads the PC's development server and needs that PC awake on the same trusted Wi-Fi. It uses local test identities and server-held local games. The standalone edition bundles the application and supports offline practice while production Auth0/API settings remain unconfigured. Web storage belongs to its origin; do not assume practice saves are shared between these editions.

Build the local edition with the private IPv4 address printed by the LAN launcher:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1 `
  -LocalServerUrl 'http://192.168.1.20:5173'
```

The example address must be replaced with the current PC address. A changed address requires a new local APK. The build rejects public origins, hostnames, credentials, paths, query strings and fragments. Omitting `-LocalServerUrl` produces the bundled standalone edition and clears an inherited local URL for that build. Node/JDK/SDK options and installation details are in [ANDROID.md](../ANDROID.md); startup and local account instructions are in [LOCAL-TESTING.md](LOCAL-TESTING.md).

Native local login requires the development runtime (`DEV === true`), all three explicit client flags (`VITE_DEV_AUTH`, `VITE_DEV_LAN`, `VITE_DEV_NATIVE_LAN`) and a matching canonical private origin. The LAN launcher supplies these flags. A normal production bundle cannot enable development login with flags alone. Auth0 and production deployment remain a separate release path.

Two shared local test identities are prepared: `plus_demo` has Club Plus with 20 analyses per UTC month, and `pro_demo` has Club Pro with 100. Enter the exact name at local sign-in; no password is required. These accounts were provisioned through the trusted emulator-only command. Their games and monthly usage are shared by everyone using the same name, so remaining allowances may be lower after testing. These are not production accounts or purchased subscriptions. Use different members to fill the two seats, then open **AI coach** during your own discard or pegging turn at a casual table.

## Google Play status

No live Play Store listing is configured. The page displays “Coming soon to Google Play” instead of linking to an unverified destination. A live store action requires both public build settings:

```dotenv
VITE_PLAY_STORE_URL=https://play.google.com/store/apps/details?id=com.table121.cribbage
VITE_PLAY_STORE_PUBLISHED=true
```

For the Cloud Run website, the local deployment command supplies both values when given `-PublishedPlayStoreUrl`. [Deployment instructions](DEPLOYMENT.md)

Set these only after the matching listing is published and verified. The URL is restricted to this app's Google Play details page, following the package-name format in [Android's store-link documentation](https://developer.android.com/distribute/marketing-tools/linking-to-google-play). Without a local APK, a configured published store link also becomes the QR destination. The example is configuration syntax, not evidence that a listing exists. No store upload, publication or release signing was performed by this feature.

## Board changes

The shared cribbage board retains its scoring coordinates, lane count and 61/121 behavior. Its face now uses the existing photographed walnut grain, a pale waxed scoring band, recessed drilled holes, engraved maker/score marks and a bevel. Slimmer brass peg shafts with brass/red heads, restrained cast shadows and lower perspective make the board read as a solid physical object. Landscape rotates the board plane while the pegs remain upright. The same component serves connected tables and offline practice; cards and game rules are unchanged by this visual pass.

The scoped design record is [design/reimagined/DESIGN.md](../design/reimagined/DESIGN.md). Existing parent product/design documents remain historical and were not repaired as part of this extension.

## Verification and remaining acceptance

The client suite passed **86/86 tests**, and the backend suite passed **48/48 tests**, both with **no skips**. The server run included the real Firestore emulator adapter. `build:all` passed. Coverage includes coach decisions/privacy/eligibility/usage, local download routes, native-origin restrictions and incomplete/null/aborted response handling. Evidence: `artifacts/club-upgrade-client-tests-final.log`, `artifacts/coach-server-suite.log` and `artifacts/club-upgrade-build.log`.

Both final debug APKs are **0.2.4-mvp/code 6** and signature-verified. The local edition is 19,869,801 bytes; standalone is 19,913,007 bytes. All 65 web assets in the final standalone package match the production `dist` output. Exact hashes and native/build records are in [ANDROID.md](../ANDROID.md) and `artifacts/android-v024-package-verification.json`. The final standalone rebuild was package-verified without a second native runtime pass.

Browser verification decoded the QR to the exact local APK URL, downloaded both APK aliases and compared their SHA-256/length to their manifests. A Plus member obtained real advice through the UI and usage moved from 20 to 19; a Free member saw the locked state. The confirmation pass contains **29 captures** spanning small phones, landscape and tablet sizes, with no reported page errors, horizontal overflow or broken images (`artifacts/club-upgrade-review/report.json` and `confirmation.json`).

The scoped visual review finished **SHIP, 8/10**, after all five findings from the initial 7/10 pass were resolved and the affected surfaces were checked again. This is a bounded review of membership, downloads, coach and board, not a whole-app or physical-device accessibility certification.

The local version 0.2.4/code 6 APK ran in an actual Android emulator with the native bridge active. Local Plus login, profile/membership display, the Android Back return from Membership to **Your seat**, and opening an existing table passed. The table retained its 0–0 score and six-card hand. An interrupted JSON response discovered in native testing now becomes a retryable API error instead of null screen data; non-JSON HTTP failures retain their HTTP error, and requests explicitly accept JSON. The local-sign-in pattern was also corrected for current HTML pattern validation. A repeated read probe returned nine successes and one transient fetch failure; recovery did not enter the app's crash fallback. The emulator process ended before the coach dialog check, so the native coach panel remains unverified. See [ANDROID.md](../ANDROID.md) for package/runtime evidence. The physical S10e was disconnected during this delivery and was not updated to this build.

Remaining release decisions include final commercial terms, production purchases/entitlements, cloud/Auth0 setup, release signing and a verified Google Play listing. Broader phone/tablet accessibility, keyboard/rotation, connection-loss and complete-game acceptance remain tracked in [ROADMAP.md](../ROADMAP.md).
