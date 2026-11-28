# Table121 Android build and validation

**ClubHouse** uses package `com.table121.cribbage`, runs on Android 12 / API 31 or later, and compiles and targets SDK 36.

## 0.3.10-mvp, build 57

Cribbage shows one count at a time. Tap **Continue** to move from the nondealer’s hand to the dealer’s hand and then the crib. Each player reads at their own pace. Finishing the crib marks that player ready, and the next hand starts when both are ready. In practice, the bot is ready when you are.

## 0.3.9-mvp, build 56

The app drawer lists **ClubHouse** once. Its green-table icon opens the chooser for cribbage and poker. Players can add an optional game shortcut to their Home screen through that game’s settings. Update in place to keep local settings and saved hands.

On the Android 12 test launcher, the update from build 55 also removed a previously pinned poker shortcut. To put it back, open **Brasswick Poker → Room settings → Add Brasswick Poker to Home screen**.

Tested the in-place upgrade from build 55 on Android 12. The saved cribbage game and preferences carried over, and the ClubHouse chooser opened both games. The Wi-Fi download matches the tested APK, SHA-256 `0c15d5143bad4e81838817ce61a52f5227800cf86190fa291a67ac6acc3a1ad6`. [Android app drawer](artifacts/clubhouse56/android12-single-app-drawer.png)

## 0.3.8-mvp, build 55

The APK uses the green-table ClubHouse package icon and name. Install over the existing app to retain your Wi-Fi profile, settings and saved hands. The ClubHouse icon opens the chooser. Existing Table 121 and Brasswick Poker shortcuts still open their games directly.

Each lobby has a one-tap game switch. Poker menus support portrait and landscape, with matching sound and motion settings across both games. An active poker table uses landscape for players and spectators. The local Wi-Fi server uses the Firestore emulator and the same HTTP API for both games.

Android 12 with WebView 91 upgraded build 54 in place, displayed ClubHouse in the installer and retained its saved data. The emulator kept the same Wi-Fi hand and private cards after switching games and returning. All 212 client and 132 server tests passed, including the Firestore emulator suite. The published APK matches the tested build, SHA-256 `6b98cf7dfdb209ca8ec0682994c8a7d073c6ca47f8a0cf971fb68383a8c7ecf9`. [Android installer](artifacts/clubhouse55/android12-installer.png) · [Portrait poker lobby](artifacts/clubhouse55/android12-poker-lobby.png)

## 0.3.7-mvp, build 54

Brasswick shows each player's stack on the felt, animates bets and pot awards, and itemizes split and side pots. Offline and Wi-Fi bots have individual playing styles. Checks sound like two knocks, folds slide across the felt and a brass bell announces your turn. The cues work on Android 12's original WebView. The first wager after returning from the notification tray or resizing the game keeps its chip animation.

The sideload app checks its saved Wi-Fi host for a newer APK. Foreground checks run on launch, on return and every two minutes. Android schedules background checks roughly every 15 minutes and may delay them. An update can appear in the notification tray. The install prompt waits for a lobby, and Android confirms installation. Players coming from build 51 or earlier can use the existing manual updater for this first upgrade. [Local testing and updates](docs/LOCAL-TESTING.md)

Verified on Android 12 with WebView 91. An update notification returned to an active hand. The next call swept two 100-chip wagers into the side pot. The 55-chip main pot split 28 and 27, and the 200-chip side pot paid one winner. The deferred update sheet appeared in the lobby. Choosing **Later** suppressed repeat alerts for that release across relaunch and another background check. The published APK matches the tested binary, SHA-256 `bf820720e2f4fbcfe35ed5374d44fda88e3db90dce5e484b6df61d0b4b0536f6`. [Android payout](artifacts/brasswick52/android12-split-payout.png) · [Wi-Fi download](http://192.168.1.243:5173/download)

## 0.3.4-mvp, build 51

Brasswick's active table has a Full view and a Focus view. Tap the diagonal arrows in the poker HUD to switch during a hand. The frame icon restores the Full view. [Poker table guide](docs/BRASSWICK-POKER.md)

## 0.3.3-mvp, build 50

Brasswick's landscape lobby and poker table use Table 121's room artwork, wood finishes, cards, and visual room picker. Open **Room settings → Table designs** to choose among all eight rooms. At the table, the sliders icon opens settings, including **Stand up and watch** and **Leave table**.

Verified the signed upgrade from build 49 on Android 12 with WebView 91. The selected room survived the upgrade. Android taps opened and dismissed settings, confirmed standing, and requested a seat again. The emulator's simulated corner cutout caused Android System UI to crash during the first run. The same APK passed with that emulator overlay disabled. [Settings on Android 12](artifacts/brasswick50/android12-settings.png) · [Watching on Android 12](artifacts/brasswick50/android12-watching.png)

## 0.3.2-mvp, build 49

Brasswick Poker now offers **Stand up and watch** and **Leave table** in table settings on Wi-Fi and offline. Spectators can watch public cards and betting, then take a seat on the next deal. [Spectator and chip rules](docs/BRASSWICK-POKER.md)

## 0.3.1-mvp, build 48

Open an existing **Table 121** Home shortcut, then tap **Brasswick Poker** in the cribbage lobby above **Quick match**. This works in offline practice and Wi-Fi mode. The download page also opens the ClubHouse game chooser when you continue in a browser.

From the Brasswick lobby, **Room settings → Add poker to Home screen** opens the Android launcher's confirmation on supported devices.

Verified on an Android 12 emulator by upgrading from build 47, entering poker from the existing Table 121 lobby, confirming placement in Android and launching poker from the new Home shortcut after stopping the app. [Cribbage lobby](artifacts/clubhouse48/cribbage-lobby.png) · [Shortcut confirmation](artifacts/clubhouse48/poker-pin.png)

## 0.3.0-mvp, build 47

The existing package and Wi-Fi updater now deliver three launcher entries. **ClubHouse** opens the game chooser, **Table 121** opens cribbage, and **Brasswick Poker** opens landscape Hold’em. Free offline and private Wi-Fi tables share poker rules. Open **Table settings → Free chip top-up** between hands to restore a short stack to 1,000. [Play and host poker](docs/BRASSWICK-POKER.md)

## 0.2.44-mvp, build 46

The end-of-hand review opens with both hand scores and the crib score. Tap any total to inspect its cards and combinations, even after marking yourself ready. The next deal starts when both players choose **Ready for next hand**. In practice the bot is ready immediately. In pass-and-play each person has a named Ready button.

Manual counting still gives each owner time to declare and the opponent time to claim missed points. On a game-ending count, both players can inspect the hands counted up to the win before opening the result.

## 0.2.43-mvp, build 45

The lobby shows the Table121 app emblem at the upper left. Dismissible panels follow your finger when pulled down. You can also slide a panel sideways from its header. A short drag settles it back into place. In pass-and-play, drag the header to save and close. Practice notifications can be swiped away.

The magnifier stays centered inside the waiting seat’s circle while a table searches. Invitation and tournament-seat indicators use the same centering.

## 0.2.42-mvp, build 44

The approved Brass Peg victory screen uses every room's own colors, trim and button treatment. The winner can review the scoring play first. The result shows the final scores, the winner's highest counted hand in that match and its starter, and the XP actually earned. Rematches and tournament brackets keep their existing actions. Pass-and-play names the winning player on the shared phone. Earlier games without a recorded reward breakdown show the final score and the available match actions.

Open **You → Overview** to see your best counted hand, including its four kept cards and starter. Practice keeps its own XP, level, board rewards and hand record on this device. Clubhouse play keeps separate progress on the server. A 12–15 point hand earns 5 XP and a 16–29 point hand earns 10 XP. Completing a game earns each player 25 XP. [Career rules and historical records](docs/PLAYER-LEVELS.md)

Avatars show the player's level when available. Connection indicators appear in social areas. A host can close a waiting table from the bottom of its overview. Leaving a waiting table as host offers the same close action as Android Back. The host also has a cancellation action for an offline tournament during registration.

The signed APK ran on a dedicated Android emulator. A 121–102 practice win showed a 20-point best hand and 40 practice XP after the final scoring review. The rematch was visible in both orientations. The browser layout matrix covered 160 states across the eight rooms, both play modes and both card sizes. [Android result](artifacts/overview44/android.json) · [Portrait gallery](artifacts/progression44/victory/all-rooms-portrait.png) · [Landscape gallery](artifacts/progression44/victory/all-rooms-landscape.png)

## 0.2.41-mvp, build 43

Invite a friend directly from their profile or the friends list to open a private table together. A new invitation from the same host replaces their earlier pending invitation to that player. An invitation sent from a waiting table uses the existing table.

The table header holds its position when turns switch. Selecting or releasing a crib card and moving a card in your hand use the existing flip sound. Settings changes use a quieter click. Your sound preferences apply to both.

Android shows alerts for actual game and club events. The persistent clubhouse connection notification has been removed. While the signed-in app runs in the background it checks for activity and renews your seat. Android can suspend its process and delay alerts until it runs again.

On the Android emulator, all seven event types reached the notification shade, the background seat stayed online, and opening a superseded invitation led to the new table through the refreshed inbox. Touch and keyboard tests checked the card and settings sounds in both practice and connected play. [Android verification](artifacts/activity43/native.json) · [Sound interaction checks](artifacts/feedback42/sound-browser.json)

## 0.2.39-mvp, build 41

Drag the tournament diagram to reach the opening matches, final and Champion. You can continue scrolling the tournament page when you reach the top or bottom of the diagram. Mouse dragging and keyboard arrows also work. Text buttons at the table and in the clubhouse have more space around their labels.

During startup the Table121 icon appears above **Loading** and a wooden track. Two pegs leapfrog down the track while the app opens. They stand still when reduced motion is enabled. The lodge opens as soon as it is ready. [Android launch frame](artifacts/launch41/android-cold-start.png) · [Compiled bracket checks](artifacts/clubhouse40/bracket/compiled.json)

The connected Galaxy S10e SM-G970U1 updated from build 24 to 41 in place. A separate Android emulator installed build 41 through the in-app Wi-Fi checker. While a profile request was pending, native screenshots showed the pegs changing places. The compiled layout checks measured all four bracket corners in portrait and landscape and at least 12px of horizontal label clearance in the 260 sampled text buttons. [Wi-Fi update check](artifacts/clubhouse40/android/upgrade-40-to-41.json) · [Button measurements](artifacts/layout40/buttons/production.json) · [Native animation check](artifacts/launch41/native-motion.json)

## 0.2.37-mvp, build 39

Open **You → Settings → Check for updates** on the clubhouse Wi-Fi. You can check while playing offline or signed out. When the server offers a newer build, start the update and confirm it in Android. If Android asks for permission to install apps from Table121, grant it, return to Table121 and continue.

Build 39 introduces the checker. Phones on build 38 or earlier can make this first update by USB or from the [Wi-Fi download page](http://192.168.1.243:5173/download). Future locally published APKs must keep the same application ID and signing key and have a higher Android version code. The ordinary Android build script publishes the APK and matching metadata together.

The USB update on the Galaxy S10e preserved its original installation timestamp. An Android emulator then exercised the in-app path from a same-signed test predecessor to the exact published build 39. Android requested source permission and update confirmation. After installation, Table121 retained its test data, offline preference and clubhouse address, and reported **You’re up to date**. [Installer verification](artifacts/update39/android.json)

## 0.2.36-mvp, build 38

The unified APK supports Wi-Fi clubhouse play and offline practice on Android 12 and later. This update adds Android clubhouse notifications, background seat protection and the new table controls. [Build 38 guide](docs/CLUBHOUSE-BUILD-38.md) · [Download Table121](http://192.168.1.243:5173/download)

## 0.2.35-mvp, build 37

Install Table121 once for multiplayer on the clubhouse Wi-Fi and offline play anywhere. Switch modes in **You → Settings → Offline mode**. The page and QR code deliver `Table121.apk`. Earlier download links also serve this app. Build 37 uses the existing application ID and signing key to update either previous APK in place. [Download Table121](http://192.168.1.243:5173/download)

On an Android emulator, updating the previous offline APK preserved a ninth-hand practice game at 118–102, Large mode and the original installation timestamp. The player finished at 121–102 and opened the Wi-Fi connection in the same app. The live button, decoded QR and both previous URLs returned the signed build with SHA-256 `2c3d6c20ab6ff20435b42b59235ee847aa2e657dfee8d1377c971a0928b21831`. [Upgrade check](artifacts/unified37/offline-upgrade.json)

## 0.2.34-mvp, build 36

Build 36 introduced the daily discard, pass and play, new personal table controls, shared table invitations and tournament seat recovery. [Play guide and verification](docs/CLUBHOUSE-BUILD-36.md)

## 0.2.33-mvp, build 35

The five main navigation icons are 20% smaller in Normal and Large modes. Their buttons retain the same touch area in portrait and landscape. [Wi-Fi download page](http://192.168.1.243:5173/download)

## 0.2.32-mvp, build 34

The selected room palette now follows the player through switches, the scoring guide, match history, table play and the clubhouse. Main navigation icons occupy nearly the full button height in portrait and scale to fit the landscape rail. [Wi-Fi download page](http://192.168.1.243:5173/download)

## 0.2.31-mvp, build 33

The clubhouse uses larger navigation icons and switches for player preferences. Scheduled tournament starts use five-minute intervals and show the local time zone. The scoring guide has example hands. Swipe down to close a sheet, or tap Close. If the table host turns on the reminder bell, the active player hears three quiet brass rings when their turn timer expires. [Wi-Fi download page](http://192.168.1.243:5173/download)

## 0.2.29-mvp, build 31

Normal and Large modes size the hand to the available table space. The hand, starter and crib share the count sheet with shorter point controls. On narrow landscape screens, the table uses a side-by-side layout. [Wi-Fi download page](http://192.168.1.243:5173/download)

## 0.2.27-mvp, build 29

Go is automatic in practice, quick matches, custom tables and tournaments, including games already in progress. When a player has no legal card, pegging advances and records Go in the play history. Tables using manual counting still let players declare or claim points. [Wi-Fi download page](http://192.168.1.243:5173/download)

## 0.2.26-mvp, build 28

In short landscape windows, the scored hand and its waiting message fit above the toolbar. Each scoring combination lists the cards beneath its points so the breakdown fits beside the hand. In Large mode, the full eight-card pegging row also clears the toolbar during manual counting. [Wi-Fi download page](http://192.168.1.243:5173/download)

## 0.2.25-mvp, build 27

Large mode gives the cards played during pegging their own row. Both players’ cards appear in play order, with their ranks and suits visible, during live play and manual point review. After a player confirms a hand or crib online, the waiting message uses sentence case and can wrap inside its dashed border. [Wi-Fi download page](http://192.168.1.243:5173/download)

## 0.2.24-mvp, build 26

At the end of a hand, the four cards and the labeled starter share one row. Ranks use full-height numerals in dark red or black, and guided hints keep the faces at full brightness. On short phone screens the wooden board gives way to the manual count so the scores, cards, point selector and submit button fit together. [Wi-Fi download page](http://192.168.1.243:5173/download)

## 0.2.23-mvp, build 25

Tournament setup uses the host’s handle for the suggested name and offers single or double elimination for four or eight players. The clubhouse opens each member’s assigned match as it becomes available. Hosts can change Automatic Go and point counting during tournament registration or at a waiting custom table. The compact **Back to tournaments** action keeps a 48 px touch target. [Wi-Fi download page](http://192.168.1.243:5173/download)

## 0.2.22-mvp, build 24

Players choose a unique public handle and may add or remove a full name in Settings. The Wi-Fi clubhouse and Android download page display the APK compile time in the viewer’s local time zone. Phone navigation, profile controls, and download actions accommodate touch input in both orientations. [Wi-Fi download page](http://192.168.1.243:5173/download)

## 0.2.21-mvp, build 23

The final score fills the table in practice and connected games. The board and player header disappear when the result opens. The match actions use icons for rematch, bracket and return, with a clock while a rematch request is pending. The five clubhouse destinations also use icons, with accessible names and a marker for the current screen. The signed update installed in place on the Android 12 S10e. [Final score](artifacts/end-result-native-fit/after-loss-portrait.png) · [Portrait navigation](artifacts/navigation-23/360-large.png) · [Landscape navigation](artifacts/navigation-23/673-large.png) · [Wi-Fi APK](http://192.168.1.243:5173/downloads/Table121-Local.apk)

## 0.2.20-mvp, build 22

The win and loss screen fills the table. The score, rematch or return action, and table controls fit together in portrait and landscape, including Large mode. [Portrait result](artifacts/end-result/after-loss-portrait.png) · [Short landscape result with enlarged text](artifacts/end-result/text-110-tournament-landscape.png)

Back from a seated Quick match offers **Keep playing** or **Forfeit and leave**. Cancelling while waiting ends the search without a loss. **My tables** now lists waiting and active seats. Practice keeps one current Quick match when opening an older save with duplicates. [Wi-Fi APK](http://192.168.1.243:5173/downloads/Table121-Local.apk)

## 0.2.19-mvp, build 21

Open **You → Match history** and select a game to view its cards, pegging and awarded points. The archive shares the table’s illustrated card faces, supports Large mode, and places the final score beside the cards on short landscape screens. List rows mark losses with an ivory **L** on oxblood. The detail uses **Loss**. Both practice and connected tables use **Go** for the pegging action.

Browser checks covered a completed game in all eight themes at S10e portrait and landscape sizes, plus early forfeits, old score-only records and navigating 52 connected results. The connected history API enforces ownership and the account’s history tier. [Portrait match](artifacts/match-history/match-portrait.png) · [Landscape match](artifacts/match-history/match-landscape.png) · [Wi-Fi APK](http://192.168.1.243:5173/downloads/Table121-Local.apk)

## Galaxy S10e · 0.2.18-mvp, build 20

Large mode now applies throughout the app. The Android 12 S10e kept its existing preference after an in-place update. The Lodge navigation grew from 11 to 17.6 px at this phone’s text scale, with five 72 × 64 px buttons and no horizontal overflow. [Screenshot from the S10e](artifacts/design-audit-20/s10e-clubhouse.png)

The installed package and [Wi-Fi APK](http://192.168.1.243:5173/downloads/Table121-Local.apk) matched the signed build’s SHA-256 `2209bfc97de66829634a466e10fc222842c9ec9f9aec455946bf39ac54d6f89e`. In [landscape on the S10e](artifacts/design-audit-20/s10e-clubhouse-landscape.png), all five destinations fit in the 88 px-wide side rail. The [full design audit](design/Design-audit.md) covers eight themes, standard and Large layouts, connected and offline screens, and playable and spectator tables.

## Galaxy S10e · 0.2.17-mvp, build 19

Large cards now deals six cards in one gentle fan. Its outside cards turn 4.5° and the middle sits 6.6 pixels higher. The fan narrows as cards are played. In connected and offline touch checks at S10e sizes, every rank and suit was exposed. The narrowest selectable strip measured 44 pixels in portrait and 51 pixels in landscape. The first card could be dragged to the last position before selecting discards and playing through pegging.

The [contrast audit](design/Contrast-audit.md) covers all eight palettes and [the Figma brief](design/Table-121-Figma-Brief.md) describes the room materials, colors, screens and game modes.

Installed in place on the Android 12 Galaxy S10e. The installed package and the [Wi-Fi download](http://192.168.1.243:5173/downloads/Table121-Local.apk) both matched the signed APK's SHA-256 `55932766e01d569d125cfbc1375b34e5449f4b810fd71a4a1c1771a3fc1aff47`. All 149 repository tests passed.

## Galaxy S10e · 0.2.16-mvp, build 18

Club Pro members can choose **Midnight Marquetry**, **Prairie Card Room**, or **Celadon & Honey** in **You → Settings → Club Pro rooms** or in Table settings. The choice carries across the Lodge, table browser, and game. Opening the app online with a Pro account unlocks the same rooms for offline play on that device.

Each room has its own wooden two-pass board and patterned card backs. The board tracks each player’s circuit separately in 121-point games. Tap **Inspect board** for a closer view of both peg pairs. Large cards uses the selected room’s cloth and deck with the board tucked away.

The [Wi-Fi download](http://192.168.1.243:5173/downloads/Table121-Local.apk) matches the signed APK, SHA-256 `dd1f133bdc677d879cd119c61b1f2aada0250aa079363499c12e1a1651c84eb9`. Browser checks covered all three rooms as player and spectator at 360 × 711, 721 × 326, and 640 × 288. The close-up continued to receive scores while open and returned to the table with Android Back.

Installed in place on the Android 12 Galaxy S10e and verified the installed APK hash. Each room could be selected through the signed-in account, then used at the offline table after a cold launch. The six-card hand, score, original felt, and Large cards setting survived. Handset captures show [Midnight Marquetry in portrait](artifacts/club-pro-rooms/s10e-midnight-portrait.png) and [landscape](artifacts/club-pro-rooms/s10e-midnight-landscape.png), [Prairie Card Room](artifacts/club-pro-rooms/s10e-prairie-table.png), and [Celadon & Honey](artifacts/club-pro-rooms/s10e-celadon-table.png).

## Galaxy S10e · 0.2.15-mvp, build 17

In Large cards, both seats have 48-pixel avatars, larger names and scores, and a larger turn clock. In portrait each player’s name and timer share the full width of their seat. In landscape the table name and target sit between the players. Spectators see the same layout with the two players’ names and public card counts.

Browser checks covered both dealer positions, timed turns, long names and three-digit scores down to 320 pixels wide. In live and offline touch tests, all six cards stayed on one line through selection, dragging and discarding. The signed APK has SHA-256 `3756e36b5450f31b4f4f513a93818c70e26bdd654f4d44678ab40b8ffe8e253e`.

Installed and cold-launched on the Android 12 SM-G970U. Both names, scores and avatars fit at the handset’s text scale. Its saved four-card hand and all four bottom controls were visible without scrolling in either orientation. The handset and [Wi-Fi download](http://192.168.1.243:5173/downloads/Table121-Local.apk) matched the signed APK.

## Galaxy S10e · 0.2.14-mvp, build 16

Large cards enlarges the running count, both players’ scores, the starter and the crib. At S10e browser dimensions, the count disc measures 60 CSS pixels across. The starter and crib are 77 pixels wide in portrait and 72 in landscape. Six-card hands still measure 124 and 112 pixels per card, respectively, and stay in one row.

Touch checks covered sorting, discarding and pegging in both connected and offline games. Layout checks covered two-digit counts, three-digit scores, all eight played cards, crib ownership, long player names and spectator views. The [Wi-Fi APK download](http://192.168.1.243:5173/downloads/Table121-Local.apk) matches the signed artifact’s SHA-256 `853f26fe7a33fe08ae7fd4a0007ade7ac8014f53669db624f1a326fe6c7a25a0`.

Verified on the physical SM-G970U after an in-place install. Its existing four-card hand stayed in one row without scrolling. Screenshots from the phone show [portrait](artifacts/large-cards/s10e-build16-portrait.png) and [landscape](artifacts/large-cards/s10e-build16-landscape.png).

## Galaxy S10e · 0.2.13-mvp, build 15

Large cards keeps all six cards upright in one row. The player header, table caption, starter and crib take less room. The play instruction sits above the hand in portrait and alongside it in landscape. Selected discards lift slightly so their rank and suit stay visible.

Installed in place and cold-launched on the Android 12 SM-G970U. The installed APK and Wi-Fi download matched SHA-256 `41b57e05ee00a191644e6bf8e39e8bbbfad67fd5c0c7e36c78b3a5d5a5978506`. Touch-browser tests covered live and offline selection, drag sorting, discarding and pegging at 360 × 711 and 721 × 326. All 146 repository checks passed. [Wi-Fi download](http://192.168.1.243:5173/download)

## Galaxy S10e · 0.2.12-mvp, build 14

Installed in place and cold-launched on the Android 12 SM-G970U. The installed APK and Wi-Fi download both matched SHA-256 `cd41a1acc36b22739791277b913d85660f51a042acfb2819ea76d46b22615f03`. [Wi-Fi download](http://192.168.1.243:5173/download)

The phone displayed **Back · Chat · Settings · ?** along the bottom of the existing game. All four icons measured 24 × 24 CSS pixels inside 48 × 48 tap targets. Chat, Settings and the scoring guide opened on the handset. Across 88 touch-browser scenarios at S10e portrait and landscape dimensions, selecting discards held the controls in position. The checks also covered Large cards, coach, scoring, spectators, and returning to the same game after tapping Back.

## Galaxy S10e · 0.2.11-mvp, build 13

Installed in place and cold-launched on the Android 12 SM-G970U. The installed package and the APK served over Wi-Fi both matched SHA-256 `8962b28e8a9ef8896fa6e0be2461d2b5b9c32c44ac5f708bc0115076b85622e6`. [Wi-Fi download](http://192.168.1.243:5173/download)

Chat and the question-mark scoring guide have dedicated places at the table throughout play. A player can drag to rearrange a hand or use **Table settings → Arrange hand**. **You → Settings** has a shared table felt and a four-position bot difficulty slider. Casual games gather the pack and riffle three to five times. Tournament games start each deal with a fresh random pack and riffle four or five times.

On the phone, both buttons opened and dismissed their sheets from an existing game. The difficulty slider showed Normal and all four choices. In 36 touch-browser checks at 360 × 711 and 721 × 326, both buttons had 48 × 48 targets during waiting, dealing, play, counting, spectating and game-over. Opening either sheet preserved a pending manual count.

All 146 client and repository checks and 75 server checks passed, including Firestore emulator coverage. A simulation compared the same player's six cards before and after the dealer changed. Across 24,576 successor deals per mode, three or more exact cards returned in 2.08% of casual hands and 1.64% of tournament hands.

## Galaxy S10e · 0.2.10-mvp, build 12

Installed in place on the SM-G970U running Android 12. The installed APK and Wi-Fi download both verified against SHA-256 `bcb994b80dc6ec9c5d8114b55f0d9e5084039a248e24d7ee0454dcf825855809`. Fireside serves live and bot games. **You → Settings** includes **Offline mode** and **Large cards**. On the phone, switching card size hid the wooden board, the question mark opened the scoring guide, and switching back restored the original view.

Browser checks at the phone’s usable portrait and landscape sizes (360 × 711 and 721 × 326 CSS pixels) found all six cards and the action row reachable without scrolling. Live players advanced through a hand while a third client watched with hidden hands. [Wi-Fi download page](http://192.168.1.243:5173/download)

## Galaxy S10e · 0.2.8-mvp, build 10

On November 22, 2026, we updated the SM-G970U in place and measured the game on its 1080 × 2280 display. In portrait the old table started at physical pixel 0. The camera cutout extended to pixel 116 and notifications to pixel 117. The new WebView starts at 117 and adds 4 CSS pixels of space above the game header. In both landscape rotations the WebView clears the 116-pixel cutout on the corresponding side. Android navigation hides at the table and returns for settings. The phone's rotation setting was restored after testing.

The local edition includes clean twelve-card deals, an active-player nameplate, optional advisory clocks and a brass expiry bell. Connected quick-match timing changes require approval from the other seat. The Wi-Fi download page publishes the APK and its matching checksum. [Local download page](http://192.168.1.243:5173/download)

The final installed APK and Wi-Fi download both had SHA-256 `34a097a3bcbd67a887d6974fe2c162c1970681859162e4240ca95999de030541`. On an additional API 31 emulator with a corner cutout and three-button navigation, opening the landscape keyboard reduced the visible height to 130 CSS pixels. The focused input stayed within that area at y=4–52. An edge swipe revealed Android navigation during a game and the buttons hid again afterward.

The Galaxy S10e (SM-G970U, Android 12) received local build **0.2.7-mvp (code 9)** in place over 0.2.3 on November 22, 2026. Android preserved the original install time and cold-launched the updated app. On the phone, **Watch a bot game** opened a spectator view with Gus and Hazel and play advanced without viewer input. This build includes the revised table controls and board motion. [Gameplay and board motion study](design/research/gameplay-and-board-motion.md)

Version **0.2.6-mvp (code 8)** added scheduled tournaments, history and practice review, and streaming account export in the local edition. [Previous delivery and acceptance](docs/LOCAL-MVP-0.2.6.md)

The standalone app bundles its web assets and supports offline bot practice. Production project/tenant settings remain TBD, so it shows an honest online-setup state. The explicitly built local edition instead uses passwordless local test identities against the PC's development stack. Production bundles still reject development authentication. See [local testing](docs/LOCAL-TESTING.md) for the test edition and [deployment](docs/DEPLOYMENT.md)/[Auth0](docs/AUTH0.md) before building a configured production app.

## Earlier delivery — 0.2.5, November 21, 2026

Use [the local download page](http://192.168.1.243:5173/download) for the current APK and QR. The local edition bundles its screens and offline bot practice; **Local server** selects a private PC address for connected games. It no longer needs the Vite server to render or a new APK when the PC address changes. The PC is still required for multiplayer. The normal edition disables local connections and retains the unconfigured production-account state.

Both editions of 0.2.5 used the existing development signing key and package name. Their recorded hashes appear below. The current APK's size and SHA-256 are in `artifacts/Table121-debug.apk.json`. [Historical delivery and testing](docs/LOCAL-MVP-NEXT-PASS.md)

| Final 0.2.5 artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Local debug APK | 19,932,794 | `8bfad77622cf470c7f9a5eff264c92968f75c46fa3abd983299533258c942342` |
| Normal debug APK | 19,932,794 | `e4bc8845055576418615b1ba2597a40c8ddc9c299a81463577069ddef19f1b03` |

Both signatures verified; all 65 runtime assets matched their corresponding build output at packaging. The native project was restored to the normal configuration with local capability disabled and no `server.url`.

Actual emulator evidence covers local login, cold-start identity restoration, note saving through the native API, rejected/cancelled server changes and offline practice with no server selected. The emulator host suffered two QEMU graphics access violations; disabling Vulkan allowed the focused offline check to complete. See [the native delivery record](docs/NATIVE-LOCAL-APP.md) and `artifacts/android-v025-native-verification.json` for the runtime package hash and verification limits. No S10e installation occurred.

## Historical APKs — 0.2.4, November 21, 2026

The local download page is [http://192.168.1.243:5173/download](http://192.168.1.243:5173/download). Keep the PC stack running and use the same trusted Wi-Fi. It serves the matching local APK as the primary action/QR, with standalone offline practice as a secondary download. Google Play remains coming soon; no published listing or release signing is configured.

Both editions use package `com.table121.cribbage`, version 0.2.4-mvp/code 6 and the existing development signing key. Installing one replaces the other under the same app identity. The local edition loads `http://192.168.1.243:5173`; the standalone edition has no remote server URL. APK metadata/checksums are recorded alongside `artifacts/Table121-Local-debug.apk` and `artifacts/Table121-MVP-debug.apk` in their `.json` and `.sha256` files.

| Final artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `artifacts/Table121-Local-debug.apk` | 19,869,801 | `6f313fde2a7c2fd44fa02b526e5bdb8e5b23f844fdea41cd20ec5cdfb7795edc` |
| `artifacts/Table121-MVP-debug.apk` | 19,913,007 | `b5558943ec0bb9738333fe9ca68486ced7e76a27057392a0b8047f9e9845dc83` |

Both APK signatures verified. TypeScript/Vite, Capacitor sync and Gradle `assembleDebug` passed for the final standalone rebuild; all **65 bundled web assets** match `dist`. Evidence: `artifacts/android-v024-standalone-build-final.log`, `artifacts/android-v024-package-verification.json` and both APK manifests. These are debug artifacts, not Play Store releases.

The local APK installed with `install -r` and cold-launched successfully on the existing API 36 emulator `emulator-5580` (1080 × 2400) with `Capacitor.isNativePlatform()` true. Local Plus sign-in, profile and membership display passed; one real Android Back key returned Membership to **Your seat**. An existing QA table opened with its unchanged 0–0 score and six-card hand. Native screenshots include `artifacts/native-review/emulator-v024-local-signin.png` and `emulator-v024-membership.png`; Back evidence is `artifacts/android-v024-native-back.json`. The consolidated record is `artifacts/android-v024-native-smoke.json`.

Native testing exposed an interrupted response body being converted into null screen data. The API client now rejects incomplete or null successful JSON as a retryable failure, preserves abort/network failures and non-JSON HTTP errors, and sends `Accept: application/json`. The local sign-in HTML pattern was corrected for modern pattern validation. The follow-up ten-read probe had nine successes and one transient fetch failure; the app recovered without entering its crash fallback (`artifacts/android-v024-native-api-reads.json`).

The emulator process ended before the coach-dialog check. Final cleanup found no owned emulator process, attached ADB device or forwarded port. Native coach presentation, a complete native game, rotation, keyboard, accessibility and connection-loss acceptance remain open. The physical S10e was not connected and no 0.2.4 installation on it is claimed. This emulator pass is a targeted native smoke check, not whole-MVP certification. The final rebuilt standalone artifact was signature/asset-verified, not reinstalled for another runtime pass.

The final client suite passed **86/86** tests, and the server suite passed **48/48** with the real Firestore emulator; both had zero skips. `build:all` passed. Browser coverage includes a real charged Plus analysis, Free-plan blocking, decoded QR and APK download byte/hash checks. The bounded visual review finished **SHIP, 8/10** after five fixes and a 29-capture confirmation pass. See [the delivery record](docs/CLUB-AND-ANDROID-DELIVERY.md) for evidence and remaining product/release decisions.

## Historical MVP APK — 0.2.3, November 21, 2026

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

Install the JavaScript dependencies with Node 22.12 or newer using `npm ci`. Use JDK 21 and an Android SDK containing platform 36 and Build Tools 36.0.0. Then run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1
```

If the Node executable on PATH is older, pass `-NodeDirectory 'C:/path/to/current/node'`. Use `-SdkPath` and `-JavaHome` to select other installed SDK/JDK locations. The script builds the web app, syncs Capacitor, builds and verifies a debug-signed APK, and writes:

```text
artifacts/Table121-debug.apk
artifacts/Table121-debug.apk.sha256
artifacts/Table121-debug.apk.json
```

To prefill the clubhouse address in the same APK, pass the PC's private IPv4 origin.

For an emulator candidate, add `-StageOnly`. The signed APK and its metadata go into `.cache/android-candidate/`. Phones continue to read the published version from `artifacts/`.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1 `
  -LocalServerUrl 'http://192.168.1.243:5173'
```

Without an address, players can launch offline practice or enter their clubhouse address in Settings. The script accepts a private HTTP(S) IPv4 origin without credentials, paths, query strings or fragments. Both build commands publish the same filename. The previous `-LocalTesting` flag remains accepted for existing scripts.

The native plugin uses HTTP(S) requests restricted to private addresses, allowed routes and local tokens. The app packages the interface and loads it from the device. Local names persist per server. The Play release build retains its production authentication and network policies.

On a Windows machine whose network uses a locally trusted certificate authority, add `-UseWindowsTrustStore` to let Gradle use the existing Windows certificate roots. TLS verification remains enabled. The option affects only this build command; it does not change the JDK or system trust stores.

Gradle downloads and Android build state are kept under this project's `.cache/` directory. The local debug signing key lives at `.cache/signing/table121-debug.keystore`. Keep that file if you want subsequent development APKs to update an existing installation without uninstalling it. This is a development signing key, not a Play Store release key.

The SDK is selected per project in `android/local.properties`; no system environment changes are required. This machine's complete SDK is under the user's `AppData/Local/Android/Sdk` directory, whereas its pre-existing `ANDROID_HOME` points to a separate command-line-tools directory.

## Build a signed Android App Bundle for Google Play

Install the tools and npm dependencies listed above. Supply the publisher's upload keystore and alias from outside the checkout. Before publishing a connected build, set the Auth0 **Native** client and HTTPS API values from `.env.android.example` in `.env.production.local` or in the build process environment. These values are public app configuration. With no tenant configured, the app offers offline practice.

Run this from the repository root in PowerShell. The password prompt keeps the keystore password out of command history. If the private key has a different password, set `TABLE121_UPLOAD_KEY_PASSWORD` from a second secure prompt in the same way.

```powershell
$password = Read-Host 'Upload keystore password' -AsSecureString
$env:TABLE121_UPLOAD_STORE_PASSWORD = [Net.NetworkCredential]::new('', $password).Password
try {
  ./scripts/bundle-android.ps1 -Keystore 'D:\keys\table121-upload.p12' -KeyAlias 'upload'
} finally {
  Remove-Item Env:TABLE121_UPLOAD_STORE_PASSWORD, Env:TABLE121_UPLOAD_KEY_PASSWORD -ErrorAction SilentlyContinue
  $password.Dispose()
}
```

The command runs TypeScript, Vite, Capacitor and Gradle `:app:bundleRelease` with local identity and LAN transport disabled. It checks the packaged application ID, configuration and web entry point, signs with the supplied key and verifies the signed bundle against that alias before replacing `artifacts/release/Table121-upload.aab`. It prints the SHA-256 digest. The SDK, Java, Node and Windows trust store options match the debug build command.

In the final isolated 0.2.6/code 8 build, a disposable upload key signed a 12,316,467-byte bundle (SHA-256 `0a2b625ade7954592ec8bfd20e88b09032056e02e05c7c3bb90a309033336c2a`). Strict signature verification accepted the matching alias and rejected a different alias with exit code 32. All 68 packaged web assets matched an independent production build byte for byte. The single 253,195-byte stylesheet includes the Android 12 alignment fallback and contains no CSS cascade layers (SHA-256 `451ce202135aa57097bb9ef07af9849c63dcb2a19ef99096deaecc9877199c9b`). The check confirmed the bundle disabled inherited LAN development settings and restored the caller's environment afterward. The fixture key was removed and the bundle stayed in the test workspace.

Choose a fresh `versionCode` in `android/app/build.gradle` for each Play upload. The publisher still needs to confirm the Play application ID and registered upload certificate, complete the listing and release declarations, and run the configured build through a Play testing track. Google Play signs the APKs it distributes through Play App Signing. [Android command-line builds](https://developer.android.com/build/building-cmdline) and [JDK jarsigner](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jarsigner.html).

## Install on the Samsung phone

Open the local server's `/download` page on the phone, or scan its QR. Download the local app for connected Wi-Fi testing, or the standalone APK for offline practice, then open the file from Downloads. If Android asks, allow that browser or Files app to install unknown apps, then install **Table121**. No Play Console account is needed for these debug APKs. The prepared local names `plus_demo`/`pro_demo` are shared, passwordless test identities with proposed 20/100 monthly coach allowances; they are not paid subscriptions.

Alternatively, enable USB debugging, connect the phone, accept its USB authorization prompt, and run the Android SDK's `adb` with the phone's serial:

```powershell
adb devices
adb -s PHONE_SERIAL install -r artifacts/Table121-debug.apk
```

This installs or updates Table121 in place. Practice from the previous bundled versions stays under the same device storage origin. Clubhouse games are available when the player reconnects to the same server and account.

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
