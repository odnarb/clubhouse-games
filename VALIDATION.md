# Table121 POC validation

Historical v0.1 record. See [VALIDATION-MVP.md](VALIDATION-MVP.md) for the current connected MVP, 64-test suite and v0.2 APK. Statements below describe the earlier delivered POC.

Validated November 20, 2026. The supplied Figma Make export was copied into this workspace and adapted into a Capacitor Android application. The Desktop original was not changed.

## Automated rules and persistence

`npm test`: **31 passed, 0 failed**. `npm run build`: TypeScript and production bundling pass.

The rules tests cover the 29-point maximum, duplicate runs, hand/crib flush differences, nobs, pegging pairs/runs/fifteens, Go, 31, last card, heels, immediate wins, count order, illegal moves, bot legality, and complete seeded games. Persistence tests reload the actual world module in isolated sessions and cover saved games, settings, local social data, interrupted bot actions, corrupt data recovery and lifecycle saves.

## Browser interaction

- Created a named 61-point table through the UI and matched with a bot.
- Played a complete game through card taps, Lay away, pegging and explicit counting controls. The bot won 61–41 after five hands; Rematch returned to play.
- Sent a typed demo-chat message. A separate normal-timer test reloaded the app and verified the current table, game and chat were restored without browser exceptions.
- Verified the native-back event closes an open sheet.
- Checked portrait 360×760 and landscape 760×360 / 760×312. All six cards and primary actions fit; the landscape count panel and chat composer remain reachable.

An accelerated-timer test initially timed out waiting for the browser's load event after reload. Reload recovery was therefore verified separately with normal timers. Build-directory changes were also excluded from the development watcher to prevent Gradle reports from triggering unrelated page reloads. These test-harness issues were not counted as app failures or hidden as passing checks.

## Design review

An independent agent scored the implemented POC **9.0/10** and raised concrete corrections for avatar sizing, secondary text contrast and short-landscape labels. See [VALIDATION-UI.md](VALIDATION-UI.md) for evidence, scope and remaining polish. This is a subjective POC design score, not a claim that the earlier 9.9 target has been met.

Screenshots are in `artifacts/ui-review/`. The final short-landscape capture is `table-760x312-final.png`; the corrected Starter and Crib labels have 19.67px separation. Native verification is documented in [ANDROID.md](ANDROID.md).

## Delivered artifact integrity

`artifacts/Table121-POC-debug.apk` is 13,743,051 bytes, including the new launcher/splash logo. SHA-256: `9a5bf54329f3ed4b19e4930710b0630cf5bbbcedb92ace4e4a5d081f8c9df63a`.

All 53 runtime files in the final `dist/` match the APK's bundled assets byte for byte. Android intentionally excludes `.gitattributes` build metadata. The checksum file matches the APK. Machine-readable evidence is in `artifacts/bundle-integrity.json`.

## Native emulator checks

The original pre-logo APK installed and cold-launched on the API 36 emulator with airplane mode enabled and Wi-Fi/mobile data disabled. A bot game started offline, with bundled fonts and artwork visible. Portrait chat input and Send remained above the soft keyboard. Android Back first hid the keyboard, then dismissed the chat sheet. Rotation preserved the same six-card hand and score and rendered the landscape layout. These checks were not replayed for the native logo-only update.

The tested native content sizes were 412×867 in portrait and 915×364 in landscape. Root visually inspected the resulting native screenshots, saved in `artifacts/native-review/`: `portrait.png`, `chat-keyboard.png` and `landscape.png`. These supplement the smaller browser viewport checks and do not constitute a physical S10e test.

## Scope and testing limits

This is an offline game against a bot. Friends, presence, chat replies, table discovery and tournaments are simulated locally. No live multiplayer backend is included. Fonts and artwork are bundled; third-party notices are included in the APK assets.

Android 12/API 31 is the configured minimum; target SDK is 36. The logo APK installed successfully and cold-launched on the user's physical Samsung Galaxy S10e (SM-G970U), Android 12/API 31, with WebView 158.0.8127.46. Foreground/resumed activity and the running game UI were confirmed; screenshot: `artifacts/native-review/s10e-running.png`. This was an installation/launch check, not a complete game, keyboard, rotation, accessibility or performance test on that phone. The fuller native interaction checks above used the API 36 emulator. Large system text, TalkBack, physical touch ergonomics, device-specific speech voices and haptic feel still need device testing. Use an updated Android System WebView (Chromium 111 or newer).

The installable APK is debug-signed for local proof-of-concept testing, not a Play Store release.
