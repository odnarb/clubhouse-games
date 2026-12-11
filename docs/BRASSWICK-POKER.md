# Brasswick Poker

Open **ClubHouse** in the Android app drawer to choose a game. In the cribbage lobby, tap **Brasswick Poker**. In the poker lobby, tap **Table 121 Cribbage**. Both switches work in the Android app and the Wi-Fi browser client.

To add a poker shortcut to your Home screen, open **Room settings** in the poker lobby and tap **Add Brasswick Poker to Home screen**. Android asks you to confirm. The option appears on launchers that support pinning.

## The landscape table

On Android, the poker lobby, Wi-Fi waiting room and lobby settings follow the phone’s orientation. Taking a seat or watching a hand opens the landscape table. Returning to the lobby restores the phone’s orientation. **Room settings → Sound & controls** includes table and alert volumes, motion speed and the keep-awake preference shared with cribbage. Poker also has its own mute switch.

The Full view places your cards at the near rail, the pot above the community cards and the betting controls within thumb reach. Tap a seat to inspect its stack and contribution. Tap the pot to inspect chips. The social and rewards shortcuts open previews. There are no poker XP balances, gift transactions or bonus payouts in this version.

Tap **Focus mode** in the top right to expand the same table. **Show full interface** in the upper left brings the clubhouse controls back. Your place, private cards and wager draft carry through the switch. Spectating remains a separate choice in table settings.

On wider screens you can adjust a wager beside the action buttons. Compact layouts open the editor when you tap **Bet…** or **Raise…**. The number and slider set your total street commitment. The labeled action button submits it. Full and Focus use the same red, green and plum action buttons. Short phones use icon navigation and a chat launcher to leave room for the cards.

Open **Table settings → Table designs → Oxblood Club** for the burgundy library in the supplied reference. Existing poker and shared room preferences carry forward. A fresh device starts poker in Oxblood. Live games seat two to six players.

[Full and Focus screenshots](../artifacts/brasswick-table-brief/table-layouts.jpg)

Stacks sit on the felt beside each seat. A bet moves chips out in front of the player. At the end of the betting round, those wagers slide into the main pot and any side pots. An uncalled excess goes back to its owner. At showdown each pot pays its own winners. Tap the pot for exact amounts and the division of a tie, including any odd chip. Reduced motion keeps all totals and awards visible.

Tap a house player's seat to see its playing style. A full practice table includes Careful, Bullish, Measured, Risk-taker and Trapper opponents. Wi-Fi bots use the same styles. At most one seat favors all-in raises.

**Poker sounds** in table or room settings controls the felt slide on a fold, two knocks on a check, chips on a bet, menu taps and the brass bell for your turn.

## Play offline

Choose **Play offline** for a six-seat table with five bots. The app saves your hand on this device. **Resume offline table** returns to it, including after restarting the app. Cards, practice chips and bot decisions stay on the device.

## Play on the same Wi-Fi

1. On the hosting PC run `./scripts/dev/lan.ps1` from the project in PowerShell. Keep the PC awake. Use `./scripts/dev/lan.ps1 -Status` to check the address and services.
2. Connect both devices to the same Wi-Fi. Open **Brasswick Poker → Play on Wi-Fi**. If asked, enter the address printed by the PC, including the port. Browser players can use that same address with `/poker`. The APK and QR code are at `/download`.
3. Enter a nickname and choose **Create table**. Share the six-character room code. The other players choose **Play on Wi-Fi**, enter their nicknames and the code, then choose **Join table**.
4. Once at least two people are seated, the host can add bots up to a total of six seats and choose **Deal first hand**. The host deals subsequent hands. Each player sees their own cards. Live hands shown down are revealed at settlement.

To host as a spectator, choose **Settings → Stand up and watch** in the waiting room. Select enough bot seats to bring the table to at least two players, then deal. A host can watch two bots play this way.

If someone changes seats just as you tap **Deal first hand**, the host may see “The table has changed.” Once the seating list updates, check the players and tap **Deal first hand** again.

Returning to the lobby or backgrounding the app keeps your place, including when you’re watching. Open **Play on Wi-Fi** on the same device and server to return. Wi-Fi rooms use the clubhouse server and Firestore emulator. Each offline table has a separate chip balance.

## Watch or leave a table

- Open **Table settings** and choose **Stand up and watch** to stay at the table as a spectator. Standing folds an active hand. Chips already committed stay in the pot. If you are all-in, your hand stays eligible through showdown. Your balance is saved after settlement.
- Spectators see the board, stacks, bets and public showdown cards. Bots play with house chips while you watch. **Take a seat** returns you to play on the next deal at an active table. You keep your saved stack. A player returning with zero chips receives the free buy-in.
- Choose **Leave table** to exit completely. Leaving an offline table ends that practice session. A Wi-Fi table stays open while another person is playing or watching. If the host leaves, another participant becomes host. **Close table** lets the host end it for everyone.

[Offline spectator view on Android 12](../artifacts/brasswick49/offline-spectator.png) · [Wi-Fi spectator view on Android 12](../artifacts/brasswick49/wifi-spectator.png)

## Chips and room settings

- Each new table starts each seat at **1,000 play chips** with **5 / 10 blinds**. Every seat and poker room design is free. The personal room design applies to offline and Wi-Fi poker.
- Open **Room settings → Table designs** in the lobby, or the sliders icon at the table. The picker shows the same names and previews as Table 121. Midnight Marquetry, Prairie Card Room and Celadon & Honey each have their own room artwork, wood rail and patterned deck.
- When a hand finishes, open **Table settings → Top up** if your stack is below 1,000. The free refill restores exactly the difference. You can refill between later hands as often as needed.
- Bets, eligible side pots, refunds of unmatched chips and split awards are settled by the same rules engine in both modes. Wi-Fi runs those rules on the server. Poker balances belong to individual tables.

## Future ideas for cribbage and poker

The product research on gifts, personalization and memberships is saved for both games. This poker release has no paid entry, chip shop or checkout.

- In a survey of 521 Australian social-casino players, 261 had previously paid. Among those payers, 21.8% selected enjoyment, 16.9% selected gifts for friends, and 7.3% selected personalization. Participants could give more than one reason. These percentages describe the survey sample and cannot predict demand from our players. [Published survey](https://pmc.ncbi.nlm.nih.gov/articles/PMC5387773/)
- A free poker card guard and a cribbage peg set would let us test whether giving and receiving objects adds to either game. Test between hands, let recipients hide an object, and preserve the seat while players browse. A reviewer reported folding a hand while shopping for a gift. [Zynga Poker player reviews](https://apps.apple.com/us/app/zynga-poker-texas-holdem/id354902315?see-all=reviews)
- Evaluate each game's feedback separately before deciding on a collection, gifts, or paid offerings. Keep real-money purchases, poker betting chips, cribbage points and career progression distinct.

## Build 47 verification

The signed APK was installed as an update on an S10e-sized Android 12 emulator using WebView 91. Checks covered the three launcher icons, landscape rotation, Android Back, offline resume, Wi-Fi hosting and reconnecting to the same seat. Two independent browser players also completed a hand through the live LAN server, topped up a losing stack and dealt a second hand.

[Android 12 screenshot of the flop with six seats](../artifacts/brasswick47/poker-android12.png)

The rules evaluator matched the standard category counts across all 2,598,960 five-card hands. Chip totals were conserved across 3,500 simulated hands with two to six seats. Automated room tests passed against both memory storage and the Firestore emulator, including duplicate move submissions, side-by-side private views and host handoff. Physical-phone playtesting remains open.
