# Bundled Android local app

The local Android edition now packages the complete interface and offline practice. It no longer opens Vite as a remote WebView page. The PC still hosts local multiplayer, accounts and coaching data, but it is not required to load the app or play offline practice.

## Build and connect

Use `scripts/build-android.ps1 -LocalTesting` to build a local edition with no preset connection. Optionally supply `-LocalServerUrl 'http://192.168.1.20:5173'` to provide an initial address. Both produce `artifacts/Table121-Local-debug.apk`. Supply the existing Node/JDK/SDK arguments described in ANDROID.md as needed. The script always rebuilds the web assets so the JavaScript and native capabilities match.

In the app, open **Local server** from the welcome screen or account Settings. Enter the PC address printed by the LAN launcher. Connect probes `/healthz` and requires a Table121 development server backed by Firestore before replacing the saved address. An unreachable or wrong server leaves the old connection intact. Closing the dialog during a probe cancels the pending connection change.

A changed PC address no longer requires another APK. The native app saves the selected address on the phone. Disconnecting removes the active connection without deleting offline practice or server-held games. Returning to a server restores its remembered local test name; sign out clears that name. These passwordless emulator identities are not production accounts or secrets. Names are scoped to the exact server origin, so different addresses have separate sign-ins. Local games remain on their original server.

Both the local and normal edition use the same package and development signing key. Installing one replaces the other. Their bundled WebView origin is now `https://localhost`, so offline practice in these new bundled editions uses the same origin. Old 0.2.4 local-edition saves belonged to the remote PC origin and are not automatically migrated. Server data is separate and is unaffected by APK updates.

## Transport and release boundary

In Settings, **Export my data** streams the account JSON to an app-private temporary file and opens Android’s share sheet. Account exports can exceed 4 MiB. Other local API responses have a 4 MiB limit. The plugin checks the response type, declared size and available disk space, discards incomplete files, and removes exports older than 24 hours when the plugin starts or another export runs. The PC browser and the operator’s `export-member` command also support exports. [Server guide](../server/README.md)

The dedicated `Table121Local` Capacitor plugin requires all of: a debug native build, an explicit enabled native configuration, and the bundled localhost origin. The JavaScript build also requires `VITE_LOCAL_NATIVE=true` and a successful native capability check. Public or ambiguous addresses, hostnames, credentials, paths and loopback addresses are rejected; only canonical RFC1918 IPv4 HTTP(S) origins are accepted.

The debug local edition permits native HTTP so players can change their server address at runtime. Its WebView loads the bundled assets with network loading disabled. The plugin uses Android's `HttpURLConnection`, disables system proxies and redirects, and accepts only `/api/` requests with a validated `dev:` identity. The health probe sends no credentials. Requests are limited to 16 KiB. Android manages its connection pool and the Vite proxy keeps its connection to the local API alive. The native transport validates declared response lengths and retries an interrupted GET once. A write with an interrupted response stays on the explicit retry path with its existing request identifier.

The normal edition disables the local bridge and retains deny-by-default cleartext policy. Gradle rejects release builds containing a remote `server.url` or an enabled local bridge, and release native code independently rejects the capability. Local builds do not fall back to production Auth0 configuration. Production Auth0 tokens remain memory-cached; secure persistent production sessions remain future work. No signing key, production login, cloud resource or store publication is created here.

## Earlier 0.2.5 verification

The original native Java compilation and four JUnit cases covered canonical address handling, forbidden targets, token/method restrictions and payload limits. Client configuration and download tests cover capability gating, default API isolation and bundled-runtime metadata. Runtime evidence for this delivery is recorded in `artifacts/android-v025-native-verification.json`; use that record for the observed APK hash and any remaining device limits. Emulator checks are not physical S10e acceptance.

The final local 0.2.5/code 7 APK completed a native health check, local sign-in, disconnect, successful connection from an empty server setting, and reload restoring the remembered QA member. Earlier builds in this same pass also exercised notebook note PATCH/save/re-read, cold-start identity restoration, cancelled probes, and a disconnected offline hand/discard. Both final APKs were signature-verified and each matched all 65 packaged runtime assets against its build output; the normal edition was not separately runtime-tested.

Two Windows QEMU access violations occurred when entering offline practice. A repeat with emulator Vulkan disabled (`-feature -Vulkan`) rendered the six-card hand and advanced an offline discard. That API 36 audit covered the opening hand. The Android 12 checks below cover full games and deliberate mid-turn loss of connectivity.

The transport audit replayed concurrent table and social reads on the same API 36 AVD and Wi-Fi server. The published 0.2.5 APK lost five of 60 responses before their declared byte counts arrived. Retrying interrupted reads with forced connection closure still lost four of 180. With Android's platform defaults and the persistent Vite upstream, all 360 responses arrived complete, including 23 HTTP 429 responses. A slower repeat on the final staged APK returned 90 HTTP 200 responses from 90 reads. Its SHA-256 was `aa52f081bebab656db02155cb0f21574bb4751bcb0aa113f1030c4852941dba1`. This audit exercised a staged debug APK and left the published downloads in place.


## Android 12 acceptance for 0.2.6

A clean AOSP x86_64 Android 12 emulator ran API 31 with its shipped System WebView 91.0.4472.114. A private Firestore emulator project held the two disposable members and table. The handset seat used the APK's native transport for every move. A separate HTTP client played the other seat through the same game API.

- The local APK opened a six-card hand. Portrait measured 360 × 736 CSS pixels and landscape measured 760 × 336.
- With a discard pending, turning on airplane mode and disabling Wi-Fi caused the table request to fail. After restoring networking, the original revision and all six card IDs matched. Selecting two visible cards and tapping **Lay away** advanced the table.
- A 61-point game reached 61–56 and a 121-point game reached 121–103. Each recorded exactly one played game. Android opened the system share sheet for each member export.
- The connected clubhouse filled the viewport and moved its bottom navigation to a 76-pixel left rail in landscape. The tournament-entry confirmation footer stayed fully visible in both orientations. The account-deletion dialog’s confirmation field measured 48 pixels high, with a visible 1-pixel outline. Its submit button stayed disabled with an empty field.
- The standalone APK opened offline practice, rotated its lodge navigation to an 84-pixel rail, and rendered six playable cards and the action bar in both viewports. An app update restored a saved hand. Native Android touch input selected two cards and tapped **Lay away**, reducing a new hand to four. Screenshot evidence is in `artifacts/android-026-api31-offline-portrait.png` and `artifacts/android-026-api31-offline-landscape.png`.
- A separate 5,242,889-byte JSON fixture streamed to private storage. The checksum calculated on Android matched the host's source file. JVM tests also cover truncated transfers and cleanup.

The emulator reports generic Android hardware. Physical Samsung S10e display cutouts, touch ergonomics, audio and OEM WebView updates require a handset check.
