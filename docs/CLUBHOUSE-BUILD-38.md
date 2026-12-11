# Build 38 · Table play, club activity and designs

## At a table

Tap your portrait or your opponent's to open the profile without leaving the hand. The connected opponent view uses the same privacy permissions as the clubhouse. Practice partners have a local profile. Cards are dealt into their playing positions. Large mode gives the hand more space and keeps the played cards and count visible.

When a scoring play wins the game, the winner can read the final award before tapping **See result**. The table records the result immediately, so taking time to read it does not delay the bracket.

When the other human player has the outstanding decision, the bell beside their profile sends a private reminder. It works with the table clock off and after an automatic bell. The server accepts one reminder per sender per minute at that table. It does not advance the game or change the deadline. Spectators cannot see or send pings.

## Stepping away

On the connected Android app, a background session checks in with the clubhouse over Wi-Fi. Returning to another app, locking the screen or leaving the table view open in the background does not itself declare a forfeit. The server holds a checked-in background seat, renews a 15-minute allowance for temporary interruptions, and respects the player's online-visibility setting. If Android stops the app or the phone loses access to the server for long enough, organized tournaments can resume their existing disconnect process. Casual games retain their seats.

Open **You → Settings → Phone notifications** to manage turns and pings, invitations, and tournament news. Notifications cover friend requests, table and tournament invitations, upcoming tournaments and tournaments a friend opens to you. An upcoming alert is due within 15 minutes of the scheduled start. Notifications take the player to the appropriate table, event or inbox. Wi-Fi delivery requires a running clubhouse session with a reachable host. After using Android's Force stop, reopen the app to reconnect. Cloud push for a future internet-hosted clubhouse remains release work.

## Player levels

Both players earn 25 XP for a completed game. Levels 2, 3 and 5 unlock Honeywood & Brass, Mahogany Diamond and Maple Marquetry. An equipped finish is cosmetic. Clubhouse and device-only practice each keep their own progression. [Rules, historical credit and research basis](PLAYER-LEVELS.md)

## Design audit

- The five main navigation icons use an equal square footprint and are 20% smaller than build 37. The underlying targets remain at least 48 × 48 CSS pixels across the checked phone layouts.
- **Table designs** is a collapsed setting that names the active room. It contains Fireside Lodge, Oxblood Club, Harbor Reading Room, Copper Spruce Lodge, Plum & Gold Salon, Midnight Marquetry, Prairie Card Room, and Celadon & Honey. Existing design choices and membership access carry over.
- Celadon's **Invite a friend** heading uses dark room ink on the pale cloth. Checks cover both orientations, Normal and Large mode, and the contrast of the design names in all eight rooms. [Measurements and screenshots](../artifacts/clubhouse38/designs/results.json)
- The question mark continues to open the scoring guide. The AI coach launcher is hidden. **Release action:** turn on the launcher above the bottom-right question mark for eligible casual players and verify it at compact widths, in landscape and in Large mode. [Coach checklist](AI-COACH.md)

## Verification

The client and server suites passed 290 tests, including real Firestore emulator checks. The phone layout review covered eight rooms in portrait and landscape at both card sizes. [Table layout results](../artifacts/clubhouse38/table/matrix.json)

On an Android 16 emulator, pressing Home during a live game kept the seat and the member's online status. All seven notification types appeared in Android's notification tray. Tapping the upcoming-tournament alert reopened Tournaments and cleared the background status. A physical Galaxy S10e check is still pending. [Android tray test](../artifacts/activity38/native.json)
