# Table 121 mobile play and board motion

November 22, 2026

## How the game was studied

We played through the current React app in Chrome using phone-sized portrait and landscape viewports. Connected sessions used different identities against an isolated local Express server. Offline sessions used the app's own bot timers and saved games. We followed a player from the lodge into a hand, through a simultaneous discard, a count, a missed-point claim, and a return to the table. We also followed a spectator through a bot game. These are observed app behaviors and automated interaction checks. Human playtesting and physical-device motion measurements are still outstanding.

Three questions guided the walkthrough. Can you tell whose turn it is? Can you see the consequence of the button before pressing it? Can you follow where the points went? Microsoft's game-specific objective and interface guidance informed the first two questions. The ACC rules describe the public counting order and physical peg movement behind the third. [Xbox objective clarity](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/109) · [Xbox UI context](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/114) · [ACC rules 8 and 9](https://www.cribbage.org/NewSite/rules/rulebook_2025.pdf)

## Findings from play

| Moment | What happened during review | Change |
| --- | --- | --- |
| Returning to a game | “View all” under the player's tables opened the public list. A host could see “Join” on their own table. | The lodge offers Resume for an active custom game. Opening and backing out of a table preserves the list a player came from. Rows distinguish resuming, joining and watching. |
| Choosing the crib | After selecting two cards, tapping a third silently removed the first. Both players could also choose at the same time and the second submission could be rejected against an older revision. | The original pair stays selected. Players tap a selected card to replace it. A stale discard can be retried with the same pair only after checking the seat, hand and legality. |
| Pegging in practice | A scoring message could cover the instruction for the next turn. A disabled Go occupied the action area even when it was the opponent's turn. | The next action stays visible alongside score feedback. Say Go appears when the seated player actually has to call it. Status changes can be announced without moving focus. |
| Counting a play | Declaring zero required opening a native list, choosing zero, and confirming. That picker also covered some of the cards being counted. | Pegging declarations offer 0, 1 and 2 directly, with 3–29 available under More. No value is preselected. Changing the selection moves no pegs until the player declares. |
| Watching | A friend's Watch button could lead into the viewer's own seated game. A spectator also saw a fan of disabled cards in the player's position. | The app offers a direct Watch a bot game entry. Spectator routes check the seats. A bot game shows the two players and their public plays while the bots take the turns and advance the count. |
| Backing out | A waiting host's “Leave” closed the table. During play it could instead record a loss. In an intermediate bottom-sheet design, two taps in the same place could open and confirm a forfeit. | Back keeps the seat. Closing a waiting table and forfeiting a live game have separate labels. The confirmation opens in the center, puts focus on the safe choice, and locates the final destructive action away from the menu entry. |

Touch size and status feedback were checked separately from wording. We used a 48 CSS-pixel target for the new quick controls at the tested phone viewport scale. Android recommends 48 dp for touch controls. WCAG's status-message guidance informed the turn updates. [Android accessibility guidance](https://developer.android.com/guide/topics/ui/accessibility/apps) · [W3C status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)

### Why three quick counts

We simulated 64 full games to 121 with the shipped bots, manual pegging and muggins enabled. A deterministic generator seeded at 121 supplied shuffles and bot choices. We recorded each scoring opportunity once when the declaration opened, before the opponent's review.

| Opportunity | Declarations | Actual score of 0, 1 or 2 |
| --- | ---: | ---: |
| Card play, including any last-card point | 4,519 | 4,309 (95.4%) |
| Go | 433 | 433 |
| Heels | 46 | 46 |
| Hand | 1,091 | 68 |
| Crib | 512 | 171 |

Zero accounted for 3,147 card plays. The shortcuts remove the picker-opening tap on the most frequent declarations and leave the cards visible. The same three numbers appear for every pegging declaration, irrespective of the cards or correct answer. Hands and cribs retain the full picker. These frequencies describe the bot sample. They do not predict human accuracy or speed.

## Board animation study

On a physical board the rear peg passes the front peg. The peg left behind records the previous score. We used that relationship as the visual reference for movement along Table 121's existing wooden board. [ACC rulebook, sections 1.6 and 8.1](https://www.cribbage.org/NewSite/rules/rulebook_2025.pdf) · [Board construction study](cribbage-boards.md)

The previous interpolation joined two screen coordinates with a straight line. A move spanning a bend could cross the wood inside the track. The revised motion lifts the rear peg, carries it through the intervening hole positions, and seats it in the destination. The other peg stays planted. A changing contact shadow separates the lift from the landing. Each player's numeric score now shows the awarded total immediately, with a matching peg symbol beside it. Screen readers identify the red outer track and brass inner track by name.

The movement lasts 360–630 ms according to distance. The first 18% of the keyframed path gives the peg time to lift and the final 20% seats it. A captured move takes the rear peg from 39 past a planted peg at 46 to a new score of 57. The score changes immediately, independently of playback. If both peg positions change in a snapshot, the board displays their actual positions directly. Opening the table, resetting a game or requesting reduced motion also seats the pegs immediately. [Android guidance on state-change motion](https://developer.android.com/develop/ui/views/animations/overview) · [W3C guidance on interaction animation](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)

The motion checks included both board orientations, two players scoring, a new award arriving during movement, the winning hole, and turning on reduced motion mid-flight. For a physical-device follow-up, ask the player to identify the prior and current score after a bend and a peg-out, then repeat with reduced motion enabled. That tests whether the animation communicates the score, beyond whether it renders correctly.

## Watching a whole hand

We entered Watch from the signed-out welcome and the signed-in lodge. In portrait and landscape the same two bots kept their seats through discard, cut, pegging, the show and the next deal. No viewer action was required. A manual-count tournament semifinal also advanced through declarations and muggins using the bots' own turns. Returning to the tables list preserved the viewer's separate practice game and personal record. Connected spectating was tested separately with three accounts. The third account received only public game information and sent no table mutations from discard through the final result.
