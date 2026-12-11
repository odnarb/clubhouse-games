# Table121 build 36

Version **0.2.34-mvp**, November 23, 2026. These features are included in the current Table121 app. Friends can download it from the host on the same Wi-Fi and use Offline mode away from the clubhouse. [Download Table121](http://192.168.1.243:5173/download)

## At the lodge

- **Daily discard** gives everyone the same six cards and crib owner for the UTC day. Commit your two cards to see how another throw compares across 46 possible starters. The crib estimate states its assumptions. You can share your choice after committing. The puzzle awards no experience or tournament points.
- **Pass and play** seats two people on one device for 61 or 121 points. Each player taps Ready to reveal their hand. Passing the phone, rotating it or leaving the app covers the hand. Save & close resumes where you left off.
- The scoring guide includes repeatable drills for discarding, pegging to 31, hand versus crib flushes, and missed points. Each saved hand in match history has a selectable reference. Club Pro members can also review their own recorded discard after an eligible completed casual match.

## At a connected table

- **Share table** offers separate Join and Watch links and QR codes. The recipient previews the scoring rules and turn reminder. Joining takes confirmation. A Watch link opens the public view even for someone with a seat. Private-table invitations still require access.
- Tournament spectators can follow the cards and read live table chat. Only seated players can post while the tournament game is active. Each player can mute a speaker or choose their own chat setting.
- If a tournament opponent stops checking in, the server marks the seat away after roughly 35 seconds of observed absence and starts a five-minute grace period. Returning to the table clears the countdown. After expiry, the present opponent or tournament host can resolve the match and advance the bracket once. If neither player is present, the timer cannot accrue against one of them. Casual tables hold their seats.
- **Play and scoring** offers Teaching table, Club rules and Automatic scoring presets. Hosts can adjust the individual switches. The turn reminder and optional bell prompt the player to act. They do not resolve a match.

## Personal table settings

Open **You → Settings → Cards, sound & controls**. High-contrast card faces and larger table text work independently of Large mode, so the wooden board can stay visible. Preview Standard, Fast or Reduced motion with a card and two pegs. You can also confirm a pegging play before sending it, step through practice scoring or keep the screen awake at your table. Table sounds and alerts each have a volume control and preview. Switch off **Chat sounds** to read messages quietly and still hear the turn bell.

The pegging recap identifies the player, card, running count and points. Spoken labels announce new plays once. The hand can be arranged with the existing buttons as well as by dragging. **Bot difficulty** explains what the bot changes about its play and how casual and tournament decks are shuffled.

## Verification and the next club night

All 174 client, game and layout tests passed. All 105 server tests passed with the Firestore emulator available, including reconnects, tournament settlement and private table access. Browser checks covered eight themes in Normal and Large modes, in portrait and landscape. They included confirming a card exactly once and reading the last-play recap by touch. The table invitation check decoded the QR and followed its actual URL. A saved 29-point hand exercised step-by-step scoring.

An Android 16 emulator with Google TalkBack enabled exercised both privacy covers, named cards, rotation, returning from Home and the spectator invitation. A full practice deal reached the counting screen with accessible play announcements. In a separate saved endgame, the table restored at 118–102, preserved the count through rotation, and finished at 121–102. Android placed focus on “You win,” exposed both scores, and returned to the tables directory when Back to tables was activated. The emulator used injected Android input with audio disabled. TalkBack gestures and audible speech, along with physical S10e safe areas, still need a handset check. [Native results](../artifacts/research36/emulator/report.json) · [Endgame results](../artifacts/research36/emulator/winner-report.json) · [Layout results](../artifacts/clubhouse36/presentation/matrix.json)

At the next Wi-Fi club night, scan both invitation types on different phones, put one player in airplane mode during a tournament, and restore the signal before grace expires. Repeat through expiry to check the waiting player's experience. Ask a TalkBack player to complete a game with the screen obscured and report any silent transition. [Study and playtest scenarios](CRIBBAGE-COMPETITIVE-STUDY.md)
