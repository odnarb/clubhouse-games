# Table121 Android build and validation

Package ID: `com.table121.cribbage`. App name: **Table121**. Minimum Android version: **Android 12 / API 31**. Compile and target SDK: **36**.

Version 0.2.3 now packages the November 21 guided-hints, local-MVP client and reimagined-screen source changes. It is installed on the S10e. The connected local clubhouse remains available through [the browser testing workflow](docs/LOCAL-TESTING.md): development login is deliberately unavailable in the native production bundle, and Auth0/cloud configuration is still TBD.

The app bundles its web assets inside the APK. Version 0.2.0 adds the Auth0-connected clubhouse and a server-backed multiplayer client alongside offline bot practice. The current project and tenant settings are TBD, so the unconfigured APK provides offline practice and a clear online-setup state. See docs/DEPLOYMENT.md and docs/AUTH0.md before building a configured APK.

## Current MVP APK — 0.2.3, November 21, 2026

Version **0.2.3-mvp (code 5)** is installed on the Samsung Galaxy S10e (SM-G970U), Android 12/API 31. ADB returned `Success` for `install -r` using the existing development signing key. The app was updated in place without uninstalling or clearing its data. Cold launch returned `Status: ok`; the running process and resumed activity were verified, and the welcome/setup-unavailable screen was visually inspected. The app was left open.

Artifact: `artifacts/Table121-MVP-debug.apk`, **19,851,136 bytes**. SHA-256: `89a3c754f1f5a9db6e89b7646b7065ee00312e21cc2d8621e86594aa6564195c`. TypeScript, Vite, Capacitor sync, Gradle assembleDebug and APK signature verification passed. Manifest and installed-package inspection confirm version code 5, minimum SDK 31 and target SDK 36.

The build includes the latest guided hints, reimagined community/tournament/membership components and native Back dispatch fix. Offline practice is available; connected native login remains unconfigured. Use the PC's local Wi-Fi browser URL to exercise the connected clubhouse without Auth0. This installation check does not establish physical-device acceptance of the new connected screens, a complete game, rotation, keyboard, accessibility or saved-game recovery.

Sampled process logs showed no fatal/uncaught startup exception. They included a Capacitor warning, `Unable to read file at path public/plugins`, while the app rendered successfully. Evidence: `artifacts/android-v023-build.log`, `artifacts/android-v023-install.json` and `artifacts/native-review/s10e-v023-running.png`. The latest source's 68 client and 41 server tests passed before packaging; no source behavior changed during this version bump/install.

## Historical MVP APK — 0.2.2, November 20, 2026

Version **0.2.2-mvp (code 4)** is installed on the Samsung Galaxy S10e (SM-G970U), Android 12/API 31. ADB returned `Success` for `install -r`, retaining the app's installation identity and local data. Cold launch and the resumed activity were confirmed. The app was left open at a new offline practice table against Rosa.

Artifact: `artifacts/Table121-MVP-debug.apk`, **19,824,232 bytes**. SHA-256: `0707c154cbf319bd5d54210f331a5c2023ee031d8b3f4fe84897f22a4ee3b95c`. TypeScript, Vite, Capacitor sync, Gradle assembleDebug and APK signature verification passed with the existing local development key. Manifest inspection confirms minimum SDK 31, target SDK 36 and version code 4. All eight packaged WAVs match their reviewed source files byte for byte.

The Classic Card Room pack replaces synthesized effects: shuffle, deal, flip, peg, turn, idle reminder, victory and incoming message/invitation. The shared Sound effects setting controls the pack. Playback is capped at three simultaneous voices, stops on mute/background, and suppresses mounted history and recovered remote snapshots. The reminder is one gentle nudge after 30 seconds of an unchanged local action; there is no enforced turn deadline.

Validation: all **58 client tests** passed. A real browser decoded and started all eight cues, automatically played shuffle/turn when a bot joined, and passed mute, background and resume checks without page errors. On the S10e, all eight files decoded and the shuffle and turn buffers started automatically at the opening deal in WebView 158.0.8127.46. No page errors or matching startup exceptions appeared in sampled logs. This establishes playback mechanics; speaker/headphone listening quality remains user acceptance work. Online end-to-end behavior still requires GCP/Auth0 configuration.

Evidence: `artifacts/audio-browser-smoke.json`, `artifacts/audio-native-smoke.json`, `artifacts/native-review/s10e-v022-running.png`, and `artifacts/android-v022-build.log`. This sound-focused check does not repeat the complete gameplay/rotation suite. The refined emerald/brass icon is retained. Historical artifact paths below now contain this build.

## Historical MVP APK — 0.2.1, November 20, 2026

Version **0.2.1-mvp (code 3)** is installed on the user's Samsung Galaxy S10e (SM-G970U), Android 12/API 31. ADB updated the existing app successfully with `install -r`, preserving its original installation identity, and confirmed a successful cold launch and resumed activity. The app was left open. No matching startup exceptions appeared in the sampled app-process log.

Artifact: `artifacts/Table121-MVP-debug.apk`, **18,990,764 bytes**. SHA-256: `9bc9088b5ed1b6392957af63bfd3340e08bfd21f309bdbd91650a17081110e08`. TypeScript, Vite, Capacitor sync, Gradle assembleDebug and APK signature verification passed using the existing local development key. Manifest verification confirms minimum SDK 31, target SDK 36 and the updated version.

The refined emerald/brass icon with heart/spade cards now supplies both adaptive launcher variants and Android 12 splash artwork, with an 18% native foreground inset. The bitmap packaged in the APK exactly matches `design/app-logo/table121-emerald-cards-v3.png` (SHA-256 `59a63835582d3396df5674aab8d8453b47f87383ed15e7107a2303f8cd13c46f`). Its appearance was verified in Samsung's App info screen. Splash animation and every launcher mask were not separately captured.

Evidence: `artifacts/native-review/s10e-v021-running.png` and `artifacts/native-review/s10e-v021-icon.png`. This installation smoke check does not repeat the complete gameplay/rotation suite. Live accounts and multiplayer still require GCP/Auth0 configuration; offline practice is available.

## Historical MVP APK — 0.2.0, November 20, 2026

Version **0.2.0-mvp (code 2)** built and signature-verified. The final APK is `artifacts/Table121-MVP-debug.apk`, 17243464 bytes; SHA-256 `a1b2c666b6bacd96d2cc849be001dca7bf698a55aae761eb9054d87a904aacb9`. All 57 bundled web assets match the production build. The original local development key is retained. See [VALIDATION-MVP.md](VALIDATION-MVP.md) for current tests, connected-browser evidence and configuration limits.

No phone was attached at that build's final ADB check, so version 0.2.0 was not installed on the S10e. The artifact path now contains the newer 0.2.1 build described above. The remaining historical records describe v0.1.
## Build on Windows

Install the JavaScript dependencies with Node 22 or newer using `npm ci`. Use JDK 21 and an Android SDK containing platform 36 and Build Tools 36.0.0. Then run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1
```

If the Node executable on PATH is older, pass `-NodeDirectory 'C:/path/to/current/node'`. Use `-SdkPath` and `-JavaHome` to select other installed SDK/JDK locations. The script builds the web app, syncs Capacitor, builds and verifies a debug-signed APK, and writes:

```text
artifacts/Table121-MVP-debug.apk
artifacts/Table121-MVP-debug.apk.sha256
```

On a Windows machine whose network uses a locally trusted certificate authority, add `-UseWindowsTrustStore` to let Gradle use the existing Windows certificate roots. TLS verification remains enabled. The option affects only this build command; it does not change the JDK or system trust stores.

Gradle downloads and Android build state are kept under this project's `.cache/` directory. The local debug signing key lives at `.cache/signing/table121-debug.keystore`. Keep that file if you want subsequent development APKs to update an existing installation without uninstalling it. This is a development signing key, not a Play Store release key.

The SDK is selected per project in `android/local.properties`; no system environment changes are required. This machine's complete SDK is under the user's `AppData/Local/Android/Sdk` directory, whereas its pre-existing `ANDROID_HOME` points to a separate command-line-tools directory.

## Install on the Samsung phone

Copy `Table121-MVP-debug.apk` to the phone and open it from the Files app. If Android asks, allow that Files app to install unknown apps, then install **Table121**. No Play Console account is needed for this local test APK.

Alternatively, enable USB debugging, connect the phone, accept its USB authorization prompt, and run the Android SDK's `adb` with the phone's serial:

```powershell
adb devices
adb -s PHONE_SERIAL install -r artifacts/Table121-MVP-debug.apk
```

Use a device serial when more than one phone or emulator is connected. Updates signed with a different debug key require uninstalling the previous build, which removes its locally saved POC state.

## Native behavior

The Android activity permits rotation and configuration changes. App navigation and back-button behavior are handled by the web application through `@capacitor/app`; the native container retains the WebView during rotation. Saved game state is local to the app installation. Exact native behavior and emulator test results are recorded with the delivered build, not inferred from this configuration alone.

Build requirements follow the [Capacitor 8 environment documentation](https://capacitorjs.com/docs/getting-started/environment-setup) and [Capacitor 8 migration guidance](https://capacitorjs.com/docs/updating/8-0).

## Historical v0.1 build verification — November 20, 2026

Artifact: `artifacts/Table121-POC-debug.apk` (13,743,051 bytes; logo update).

SHA-256: `9a5bf54329f3ed4b19e4930710b0630cf5bbbcedb92ace4e4a5d081f8c9df63a`.

The logo update uses `design/app-logo/table121-logo-v1.png` unchanged as the native launcher and Android 12 splash artwork. Its copy in `drawable-nodpi` and its packaged APK resource retain the source SHA-256 `f97198c319066af4ec18c7acffcee3696cb77d3e85a7dd5298666bc4a30bc974`. Android applies a 15% inset on each side of the adaptive foreground (75.6dp artwork canvas within the 108dp layer), surrounded by solid forest green `#003820`. Both standard and round launcher icons use this resource. The full logo build and APK signature verification passed using the existing development key. Installation and launcher/splash appearance on the connected phone are validated separately after deployment.

The emulator evidence below was captured from the earlier pre-logo build (`0402f18eaafc24b30bb4df7de78191490d3519115c1016831760833344cf03f2`, 10,902,023 bytes), rather than rerun for this native artwork update.

- Full build passed: TypeScript check, Vite production build, Capacitor sync, and Gradle `assembleDebug` using JDK 21 / Gradle 8.14.3 / Build Tools 36.0.0.
- APK signature verification passed with one signer and APK Signature Scheme v2. Manifest inspection confirmed `com.table121.cribbage`, version `0.1.0-poc` (code 1), minimum SDK 31, target SDK 36, and launcher name Table121.
- The final APK installed successfully on the existing API 36 x86_64 emulator. A cold launch succeeded with airplane mode enabled and Wi-Fi/mobile data disabled. A local bot joined Quick match and dealt a hand while offline.
- Bundled Cinzel and Cormorant Garamond fonts reported loaded in the native WebView. The local cabin/wood/card presentation rendered offline. The emulator used Android System WebView 133.0.6943.137, exercising Capacitor's native safe-area fallback for older WebViews.
- Portrait rendered at 412 × 867 CSS pixels. Native status/navigation bars used the dark app background, and the game controls stayed inside the usable area.
- The portrait Android keyboard opened for Table talk; a typed draft, message input, and send button stayed visible above it. Android Back hid the keyboard; a second Back dismissed chat and retained the game. Sending/reply behavior was covered separately by the browser POC tests, not repeated in this native smoke test.
- Rotating the same running game to landscape produced a 915 × 364 CSS pixel layout with the same six-card hand and 0–0 score. The board, starter/crib, cards, and action controls remained visible.

Native screenshots are saved in `artifacts/native-review/`: `portrait.png`, `chat-keyboard.png`, and `landscape.png`. Original captures are also retained under `.cache/native-review/`.

The checks above were performed on an API 36 emulator. Initial emulator cold boot and first WebView startup were slow; no performance benchmark is claimed. No complete game was replayed on the emulator; the browser validation covers the full rules/game flow.

## Historical v0.1 S10e installation — November 20, 2026

The logo APK with SHA-256 `9a5bf54329f3ed4b19e4930710b0630cf5bbbcedb92ace4e4a5d081f8c9df63a` was installed successfully on the user's Samsung Galaxy S10e, model SM-G970U, running Android 12/API 31. Its WebView is 158.0.8127.46; display resolution is 1080×2280 at 480dpi.

ADB returned installation `Success` and a successful cold launch of `com.table121.cribbage/.MainActivity`. The process, foreground window and resumed activity were confirmed. A screenshot of the running in-app table was inspected and saved as `artifacts/native-review/s10e-running.png`. No matching startup exceptions appeared in the sampled app-process log.

The app was left open for the user. This device check establishes installation and rendering; it does not claim a complete physical-device game, keyboard/rotation audit or performance benchmark. Native launcher/splash resources were verified in the APK; their on-phone mask appearance was not separately captured. Phone radios, orientation and saved app activity were not changed by the deployment checks.
