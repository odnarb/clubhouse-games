# Bundled Android local app

The local Android edition now packages the complete interface and offline practice. It no longer opens Vite as a remote WebView page. The PC still hosts local multiplayer, accounts and coaching data, but it is not required to load the app or play offline practice.

## Build and connect

Use `scripts/build-android.ps1 -LocalTesting` to build a local edition with no preset connection. Optionally supply `-LocalServerUrl 'http://192.168.1.20:5173'` to provide an initial address. Both produce `artifacts/Table121-Local-debug.apk`. Supply the existing Node/JDK/SDK arguments described in ANDROID.md as needed. The script always rebuilds the web assets so the JavaScript and native capabilities match.

In the app, open **Local server** from the welcome screen or account Settings. Enter the PC address printed by the LAN launcher. Connect probes `/healthz` and requires a Table121 development server backed by Firestore before replacing the saved address. An unreachable or wrong server leaves the old connection intact. Closing the dialog during a probe cancels the pending connection change.

A changed PC address no longer requires another APK. The native app saves the selected address on the phone. Disconnecting removes the active connection without deleting offline practice or server-held games. Returning to a server restores its remembered local test name; sign out clears that name. These passwordless emulator identities are not production accounts or secrets. Names are scoped to the exact server origin, so different addresses have separate sign-ins. Local games remain on their original server.

Both the local and normal edition use the same package and development signing key. Installing one replaces the other. Their bundled WebView origin is now `https://localhost`, so offline practice in these new bundled editions uses the same origin. Old 0.2.4 local-edition saves belonged to the remote PC origin and are not automatically migrated. Server data is separate and is unaffected by APK updates.

## Transport and release boundary

The bundled local edition accepts responses up to 4 MiB. Larger account exports can be downloaded in the PC's browser by signing in to the same LAN server with the same test name and choosing **Export my data** in Settings. The trusted operator can also use the `export-member` command described in [the server guide](../server/README.md).

The dedicated `Table121Local` Capacitor plugin requires all of: a debug native build, an explicit enabled native configuration, and the bundled localhost origin. The JavaScript build also requires `VITE_LOCAL_NATIVE=true` and a successful native capability check. Public or ambiguous addresses, hostnames, credentials, paths and loopback addresses are rejected; only canonical RFC1918 IPv4 HTTP(S) origins are accepted.

The debug local edition permits native HTTP so players can change their server address at runtime. Its WebView loads the bundled assets with network loading disabled. The plugin uses Android's `HttpURLConnection`, disables system proxies and redirects, and accepts only `/api/` requests with a validated `dev:` identity. The health probe sends no credentials. Requests are limited to 16 KiB. Android manages its connection pool and the Vite proxy keeps its connection to the local API alive. The native transport validates declared response lengths and retries an interrupted GET once. A write with an interrupted response stays on the explicit retry path with its existing request identifier.

The normal edition disables the local bridge and retains deny-by-default cleartext policy. Gradle rejects release builds containing a remote `server.url` or an enabled local bridge, and release native code independently rejects the capability. Local builds do not fall back to production Auth0 configuration. Production Auth0 tokens remain memory-cached; secure persistent production sessions remain future work. No signing key, production login, cloud resource or store publication is created here.

## Verification

Native Java compilation and four JUnit cases cover canonical address handling, forbidden targets, token/method restrictions and payload limits. Client configuration and download tests cover capability gating, default API isolation and bundled-runtime metadata. Runtime evidence for this delivery is recorded in `artifacts/android-v025-native-verification.json`; use that record for the observed APK hash and any remaining device limits. Emulator checks are not physical S10e acceptance.

The final local 0.2.5/code 7 APK completed a native health check, local sign-in, disconnect, successful connection from an empty server setting, and reload restoring the remembered QA member. Earlier builds in this same pass also exercised notebook note PATCH/save/re-read, cold-start identity restoration, cancelled probes, and a disconnected offline hand/discard. Both final APKs were signature-verified and each matched all 65 packaged runtime assets against its build output; the normal edition was not separately runtime-tested.

Two Windows QEMU access violations occurred when entering offline practice. A repeat with emulator Vulkan disabled (`-feature -Vulkan`) rendered the six-card hand and advanced an offline discard. Complete-game, deliberate mid-turn Wi-Fi loss and physical-device acceptance remain open.

The transport audit replayed concurrent table and social reads on the same API 36 AVD and Wi-Fi server. The published 0.2.5 APK lost five of 60 responses before their declared byte counts arrived. Retrying interrupted reads with forced connection closure still lost four of 180. With Android's platform defaults and the persistent Vite upstream, all 360 responses arrived complete, including 23 HTTP 429 responses. A slower repeat on the final staged APK returned 90 HTTP 200 responses from 90 reads. Its SHA-256 was `aa52f081bebab656db02155cb0f21574bb4751bcb0aa113f1030c4852941dba1`. This audit exercised a staged debug APK and left the published downloads in place.
