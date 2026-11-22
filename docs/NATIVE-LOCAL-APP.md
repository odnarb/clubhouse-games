# Bundled Android local app

The local Android edition now packages the complete interface and offline practice. It no longer opens Vite as a remote WebView page. The PC still hosts local multiplayer, accounts and coaching data, but it is not required to load the app or play offline practice.

## Build and connect

Use `scripts/build-android.ps1 -LocalTesting` to build a local edition with no preset connection. Optionally supply `-LocalServerUrl 'http://192.168.1.20:5173'` to provide an initial address. Both produce `artifacts/Table121-Local-debug.apk`. Supply the existing Node/JDK/SDK arguments described in ANDROID.md as needed. The script always rebuilds the web assets so the JavaScript and native capabilities match.

In the app, open **Local server** from the welcome screen or account Settings. Enter the PC address printed by the LAN launcher. Connect probes `/healthz` and requires a Table121 development server backed by Firestore before replacing the saved address. An unreachable or wrong server leaves the old connection intact. Closing the dialog during a probe cancels the pending connection change.

A changed PC address no longer requires another APK. The native app saves the selected address on the phone. Disconnecting removes the active connection without deleting offline practice or server-held games. Returning to a server restores its remembered local test name; sign out clears that name. These passwordless emulator identities are not production accounts or secrets. Names are scoped to the exact server origin, so different addresses have separate sign-ins. Local games remain on their original server.

Both the local and normal edition use the same package and development signing key. Installing one replaces the other. Their bundled WebView origin is now `https://localhost`, so offline practice in these new bundled editions uses the same origin. Old 0.2.4 local-edition saves belonged to the remote PC origin and are not automatically migrated. Server data is separate and is unaffected by APK updates.

## Transport and release boundary

The dedicated `Table121Local` Capacitor plugin requires all of: a debug native build, an explicit enabled native configuration, and the bundled localhost origin. The JavaScript build also requires `VITE_LOCAL_NATIVE=true` and a successful native capability check. Public or ambiguous addresses, hostnames, credentials, paths and loopback addresses are rejected; only canonical RFC1918 IPv4 HTTP(S) origins are accepted.

This isolated debug edition permits native HTTP in its Android network policy so a server address can be changed at runtime. Its WebView has network loading disabled; it loads intercepted bundled assets. The plugin uses Android's standard `HttpURLConnection` rather than a custom HTTP parser, bypasses system proxies, does not follow redirects, and accepts only `/api/` requests with a validated `dev:` identity. Requests are limited to 16 KB and responses to 4 MB, with timeouts. The health probe has no credentials. API failure handling retains normal explicit retry/idempotency behavior. The native connection uses `Connection: close` to avoid idle pooled sockets through the local development proxy.

The normal edition disables the local bridge and retains deny-by-default cleartext policy. Gradle rejects release builds containing a remote `server.url` or an enabled local bridge, and release native code independently rejects the capability. Local builds do not fall back to production Auth0 configuration. Production Auth0 tokens remain memory-cached; secure persistent production sessions remain future work. No signing key, production login, cloud resource or store publication is created here.

## Verification

Native Java compilation and four JUnit cases cover canonical address handling, forbidden targets, token/method restrictions and payload limits. Client configuration and download tests cover capability gating, default API isolation and bundled-runtime metadata. Runtime evidence for this delivery is recorded in `artifacts/android-v025-native-verification.json`; use that record for the observed APK hash and any remaining device limits. Emulator checks are not physical S10e acceptance.

The final local 0.2.5/code 7 APK completed a native health check, local sign-in, disconnect, successful connection from an empty server setting, and reload restoring the remembered QA member. Earlier builds in this same pass also exercised notebook note PATCH/save/re-read, cold-start identity restoration, cancelled probes, and a disconnected offline hand/discard. Both final APKs were signature-verified and each matched all 65 packaged runtime assets against its build output; the normal edition was not separately runtime-tested.

Two Windows QEMU access violations occurred when entering offline practice. A focused repeat with emulator Vulkan disabled (`-feature -Vulkan`) successfully rendered the six-card hand and advanced an offline discard. This is a host-emulator finding, not evidence of a physical-device crash. Occasional incomplete native HTTP responses through the local Vite proxy remain reproducible; the app shows a retryable error and subsequent polling recovered. `Connection: close` did not eliminate every occurrence. Keep complete-game, network-loss and physical-device acceptance open.
