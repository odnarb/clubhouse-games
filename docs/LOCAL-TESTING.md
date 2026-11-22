# Test Table121 together on your local network

The local stack runs the connected React app, API and Firestore emulator on your PC. Phones and other computers on the same trusted Wi-Fi can join real local tables, chat and keep separate member profiles. It needs no GCP project, Auth0 tenant, payment account or API key. Play through the local Android test edition or a browser. The standalone offline APK remains a separate runtime choice.

## Start

From the project folder in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1
```

The script prints a phone URL such as `http://192.168.1.20:5173`. Open that URL with `/download` in a browser to get the Android app or scan its QR code. The bundled local edition supports offline practice and connected local games; set its **Local server** to the printed address. Browser play remains available. Use different player names for separate people and reuse the exact names, including capitalization, to recover those accounts. Local test identities are not password-protected Auth0 accounts; only run this mode on a network you trust.

The launcher starts hidden background processes and returns after its readiness checks pass. Keep the PC awake. Closing PowerShell does not stop the stack. Do not run the separate Vite/API/emulator launchers at the same time: occupied ports cause a clear error, and the launcher never kills a process just because it owns a port.

The current download address is [http://192.168.1.243:5173/download](http://192.168.1.243:5173/download). If the PC's private IP changes, update **Local server** in the 0.2.5+ app. No APK rebuild is needed.

## Install the local Android edition

Build an APK for the current private address printed by the launcher, replacing this example:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1 `
  -LocalServerUrl 'http://192.168.1.20:5173'
```

This writes `artifacts/Table121-Local-debug.apk`, its checksum and download metadata. Open `/download` on the local server, choose **Download Android app**, and open the APK from the phone's Downloads. Allow the browser or Files app to install it if Android asks, then select Install or Update. Open Table121 and enter a local player name. Android 12 or newer is required. Node/JDK/SDK requirements and optional build paths are in [ANDROID.md](../ANDROID.md).

The app bundles its screens and offline practice. Keep the PC awake and both devices on the same trusted Wi-Fi for multiplayer; offline practice works without it. `-LocalServerUrl` sets an optional starting address; `-LocalTesting` builds the same local capability without a preset. Change it from the welcome screen, connection-error screen or **You → Settings → Local server**. A normal build with neither option disables local connections. Both editions update the same package. Old 0.2.4 remote-origin practice saves are not migrated; server-held games remain on the PC. Local player names now persist per server.

The browser also offers a QR code and the secondary standalone download when both builds exist. Google Play is labeled coming soon until the published app listing is configured. See [membership and Android delivery](CLUB-AND-ANDROID-DELIVERY.md) for the download aliases and store settings.

If a local build is interrupted while replacing an APK and its manifest, the download page can temporarily hide that edition. Rerun the same Android build command. The page restores the link when the size and checksum match.

## Try a game together

1. On each phone, enter a different local player name. In **You**, set a recognizable display name and member handle. The local sign-in name and the searchable member handle are separate.
2. In **Friends**, search the other player's handle, send a request, and accept it on their phone.
3. Open **Tables → New table**, choose a short game to 61, and select invited players only if you want a private table.
4. In **Table options**, invite your friend. They can join from their invitations. Use **Table chat** to check messages travel between the phones.
5. Complete the hand together. Both players confirm the count before continuing. **Guided hints** in **You** controls the brass highlights; turn it off and return to the same game through **Your tables** to check the preference.
6. Try reloading one phone or briefly disconnecting it from Wi-Fi. The server retains the game and the browser resumes its latest permitted view when reconnected.

Free tournaments require four or eight local members. For testing with fewer physical phones, use separate browser profiles or private windows with different local player names to fill the other seats. Connected tournaments do not fill empty seats with simulated people. The host can cancel registration before a tournament starts.

Club Plus/Pro coaching can be exercised by assigning an existing QA member a test plan from a trusted local terminal. Follow [AI-COACH.md](AI-COACH.md); the restricted command accepts only local emulator identities. Plan selection in the UI never grants an entitlement. Coaching is limited to the seated player's own discard/pegging decision in casual, non-tournament tables; the server enforces the proposed Plus/Pro monthly allowances.

For an immediate test, sign in as `plus_demo` or `pro_demo`. These prepared shared test identities have 20 or 100 monthly analyses respectively, less any already used this UTC month. They are not password-protected or production subscriptions. Each person should use a different name to occupy a different seat. Open **AI assistant** during your own discard/pegging decision; creating a new local name normally creates a Free account until the trusted test-plan command assigns a tier.

The current local database retains the QA accounts and games created during verification. Choose your own member name for personal testing. Fixture ownership and counts are recorded locally in `artifacts/lan-review/fixture-cleanup.json`; those records have been retained.

To try scheduled tournaments, sign in with a test Club, Plus or Pro account and open **Tourneys → Host**. Enter a future local date and time, then open registration. Other players see the same instant in their own time zone. Open **Change start time** to reschedule, or clear the field to switch to an on-demand start. When the field fills and the time arrives, the host can start the bracket.

## Choose installed runtimes

If your PC has multiple network adapters, choose its private Wi-Fi or Ethernet IPv4 address explicitly:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1 -LanAddress 192.168.1.20
```

Node 22.12+ and Java 21+ are required, plus installed project dependencies (`npm ci`). The script checks PATH and the installed Codex Node/Eclipse Adoptium locations. To choose other installations:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1 `
  -NodeDirectory 'C:/Program Files/nodejs' `
  -JavaHome 'C:/Program Files/Eclipse Adoptium/jdk-21'
```

## Check or stop

```powershell
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1 -Status
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1 -Stop
```

Snapshots now run automatically every five minutes. `-Stop` finishes the backup helper, stops application writes, publishes a verified final snapshot, then stops the emulator. Startup verifies and imports the selected snapshot. A failed export preserves the previous snapshot and leaves the database running. See [LOCAL-BACKUPS.md](LOCAL-BACKUPS.md) for list, manual backup, restore and recovery commands.

Use `-Stop` before shutting down or restarting the PC. Abrupt shutdown can lose changes since the last successful snapshot. For recovery after losing the host disk, copy a verified snapshot to a private removable drive using the [portable backup commands](LOCAL-BACKUPS.md#recover-after-losing-the-host-pc).

Logs are in `.cache/lan/{firestore,api,web}.{stdout,stderr}.log`. The process manifest records each service's PID, creation time and executable path; shutdown validates those identities and only stops those owned process trees. Do not delete the manifest while its services are running.

If the Firebase hub exits but an emulator listener survives, `-Stop` retains the manifest and refuses to kill that unverified listener. Inspect the logs before recovery; a process using the same port is not enough evidence that it belongs to this launcher.

Firebase's working directory is `.cache/lan`, so its temporary export folders stay outside Vite's watched source tree. This avoids Windows file-lock conflicts while Firebase renames an export into place.

## If the phone cannot connect

- Confirm the phone uses the same Wi-Fi/LAN, the PC is awake, and the printed URL is correct. Guest Wi-Fi/client isolation can prevent devices talking to each other.
- Run `-Status`. All readiness checks should be `True`.
- Check Windows network settings. The narrow optional firewall rule defaults to the **Private** network profile and the local subnet. It does not alter the network profile.
- If Windows Firewall blocks the phone, stop the stack, open PowerShell as Administrator, and start with `-OpenFirewall`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/dev/lan.ps1 -OpenFirewall
```

This adds an inbound rule for the selected private IP, Node executable and TCP port 5173, limited to `Private`/`LocalSubnet`. If this is your trusted home LAN but Windows labels its profile **Public**, the explicit alternative is `-OpenFirewall -FirewallProfile Public`. It retains the private local-address and local-subnet restrictions and does not change the Windows network profile. Do not enable this on an untrusted shared network.

`-Stop` removes the rule it created, and must also run with Administrator rights for that cleanup. No firewall rule is added without `-OpenFirewall`. Existing firewall rules are not modified.

## What is exposed

Only Vite listens on the chosen private LAN IP at port 5173. Its `/api` and `/healthz` proxy connects to the API on `127.0.0.1:8080`. Firestore (`127.0.0.1:8085`) and the emulator hub (`127.0.0.1:4400`) remain local to the PC. The launcher also reserves the emulator's logging/WebSocket ports (4500/9150) to detect conflicts before starting.

Browser development login requires the development runtime and explicit local flags, accepting loopback or an enabled private LAN origin. The bundled Android local edition requires its dedicated build flag and an independently enabled debug-only native bridge. That bridge permits private IPv4 API requests with local test identities only; its WebView cannot load remote network resources. Normal/release builds cannot enable it through browser settings. Production still rejects development authentication and emulator configuration. Do not port-forward this test server to the internet.

## Verified locally — November 21, 2026

The launcher started successfully through Windows PowerShell with automatic Node/JDK discovery. Firestore, API and browser-proxy readiness checks passed. Listener inspection confirmed that only `192.168.1.243:5173` was bound to the LAN; ports 8080, 8085, 4400, 4500 and 9150 remained on `127.0.0.1`.

A disposable member's ID, profile text, felt choice and disabled Guided hints preference survived a full `-Stop` export and restart/import. The test member, its handle and its profile-rate records were then removed, followed by another successful save/restart. Evidence is in `artifacts/lan-persistence-before.json` and `artifacts/lan-persistence-after.json`. No firewall rule was added during this verification. Browser access from a separate physical phone has not been established by these server checks.

The later Club/Android pass verified the served APKs and decoded QR, real browser coaching and a native emulator's local login/profile/membership/Back flow. The physical S10e was disconnected; these checks do not establish its Wi-Fi reachability or installation of 0.2.4. See [the delivery record](CLUB-AND-ANDROID-DELIVERY.md) and [Android evidence](../ANDROID.md).
