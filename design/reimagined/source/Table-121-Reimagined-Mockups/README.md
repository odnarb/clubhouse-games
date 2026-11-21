# Table 121: reimagined mockups

These are the seven screens from the **Table 121 Selected Designs** pack (selected November 21, 2026), redrawn in the Table 121 Fireside Lodge style: walnut, felt and brass, with engraved line icons. They are new screens to sit alongside the existing game; nothing in the current game was changed.

Open **index.html** to browse the mockups offline, or grab everything at once with **Table-121-Reimagined-Mockups.zip**.

## Files

| File | Screen | Selection |
| --- | --- | --- |
| `00-overview.png` | All seven screens on one sheet | |
| `01-membership.png` | Membership purchase | 1A |
| `02-tournament-list.png` | Tournament discovery | 2A |
| `03-entry-confirmation.png` | Included-entry confirmation | 3B |
| `04-player-profile-combined.png` | Combined player profile | 4A + 4B |
| `05-friends-skill-rating.png` | Friends and skill indicators | 5B |
| `06-host-tournament.png` | Tournament hosting | 6B |
| `07-future-paid-entry-review.png` | Future paid-entry review (not available) | 7B |

Each screen is 390 × 844 pt, exported at 2× (780 × 1688 px). The overview is exported at 1.5×. Numbering matches the selected-designs pack, so the two sets can be compared side by side.

## Shared design moves

- **Entries are tickets.** A member-event entry is a brass admission ticket. An available entry is solid brass; a used entry is a dashed outline. The same tickets show your allowance on the tournament list, the 2 → 1 change on the confirmation sheet, and the four monthly entries on the Club card.
- **Three kinds of entry, three signals.** Free events use a felt-green **Free** chip with a chair icon and a **Join free** action. Member events use a brass **Member event** chip with a ticket icon and a **Review entry** action. A separately priced entry uses a coin icon and a printed receipt.
- **Skill token.** Ratings read **SKILL 1,420** inside a small frame. The frame is solid for *Established*, dashed for *Provisional* and empty for *Not rated yet*, and the status is always written out next to it with its own icon, so colour is never the only signal.
- **Membership is separate.** Club members get a brass **Club** badge with a key. It never appears inside the skill token.
- **Open seats are pips.** Eight dots per event, brass for taken and hollow for open, next to a written count.

## Screen notes

1. **Membership.** Club is drawn as a walnut members' card with a brass frame, between the current Free plan and the planned Club Plus (dashed and marked Planned). Two panels promise that core play stays free and that skill is always earned. The primary action restates the price: *Join Club, $7.99 / month*.
2. **Tournament discovery.** One list with no filter to choose first. An allowance strip shows *2 of 4 member entries left* as tickets. Each event shows access, rated or casual, time, seat pips, the reward (trophy plus card back) and a state-specific action, including *Full*.
3. **Included-entry confirmation.** A sheet over the Lodge Cup page. Before anything is committed, it shows the event summary, two tickets becoming one, *No extra payment*, the winner's rewards and the rule for restoring an entry.
4. **Player profile.** The 4A overview layout. A felt panel holds skill and results: *1,420 Established*, a rated trend line, 184 wins, 116 losses, 61.3% win rate, and a note that the figures come from 300 rated matches and practice games are not counted. Below it come tournament achievements (18 tournaments, 3 wins), recent matches, and 4B sportsmanship scored out of 24 verified opponents, with no aggregate score. A note states that feedback never affects skill rating.
5. **Friends and skill rating.** Every friend shows the skill token, rating status, presence and membership on separate lines. Actions depend on state: Invite, Watch (in a match) or Profile (away). A legend explains the three token styles.
6. **Host a tournament.** Free single events sit beside Club seasons, followed by one compact setup panel: name, players, game length, match type, who can join and spectators. A summary with a miniature eight-seat bracket confirms *Free entry · Winner's digital trophy* before *Open registration*.
7. **Future paid-entry review.** Shown under a striped *Future concept · Not available* band. A printed receipt shows $4 prize contribution, $1 platform fee, $5 total, and a $32 pool split $24 / $8. Four assurances are listed, and *Confirm $5 entry* stays locked, with a note that this is a preview only.

## Kept from the handoff

- Core play, ordinary private tables, basic hosting, friends, chat and free tournaments remain free.
- Membership buys extra experiences and included premium-event access. It never changes rating, scoring or matchmaking.
- Prices, allowances, rewards and player data are illustrative: Club at $7.99/month with four noncash entries, and Club Plus planned at $14.99/month with eight.
- The paid-entry screen remains an unavailable preview, with no working purchase action.

## Source and limits

The screens are built as code in `src/mockups/` (React and Tailwind), reusing the game's components. In the app preview, the gallery is the default page. A single screen is at `#mockup/<id>`, for example `#mockup/membership`.

These are static mockups. Interactions, landscape layouts, text scaling and accessibility have not been designed or verified here.
