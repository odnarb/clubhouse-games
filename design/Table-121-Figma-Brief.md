# Table 121 — smartphone cribbage design brief

Design a two-player cribbage clubhouse for someone holding a phone in one hand. A player should be able to glance down, see whose turn it is, read the count, find a card and play. Aim for a real deck on baize beside a wooden cribbage board. Take the furniture, light and lettering seriously. Give Figma freedom to improve the composition.

## The table in your hand

**Large mode is an app-wide setting.** Design a readable Lodge, directory, friends list, tournament bracket, membership review and chat alongside the larger table. Aim for 20-pixel body text, 17-pixel supporting text and 48-pixel action targets. Let labels wrap and panels scroll vertically. Both orientations use the same preference.

**First comparison frame.** Draw a casual game at 360 × 711. You have 42 points, with your back peg at 39. Rosa has 38, with her back peg at 36. Rosa owns the crib. The last two plays are 4♥ and 3♣, the count is 7, and your hand contains 3♦, 7♠ and J♥. It is your turn. Tapping the 3♦ brings the count to 10 and scores two for the pair. Make that change visible along with the crib owner.

| **Surface** | **Portrait** | **Landscape** |
|---|---|---|
| Standard table | Player names, scores, turn and optional clock across the top. Place the wooden board beneath them. Group count, played cards, starter and crib above the player's hand. | Put the board upright in a narrow side rail. Give the play area and hand the wider side. Keep score and turn visible throughout play. |
| Large cards | Fold away the board. Enlarge both seats, scores, count, starter and crib. Give six cards one shallow fan. Keep every upper rank and suit exposed. | Keep the larger header. Put the public play on the left and the hand on the right. Preserve the same fan as the player discards down to four and plays down to one. |
| Table controls | Place Back, Chat, Settings and ? from left to right in four equal hollow buttons. Leave room for the Android navigation area. | Keep the same order. Chat and the scoring guide remain reachable throughout play. Put forfeit inside Settings with confirmation. |

Use 360 × 711 and 721 × 326 as the compact S10e working areas. Also compose at 390 × 844, 844 × 390 and a tablet size such as 1024 × 768. Let safe areas protect the camera, status bar and gesture navigation. Give frequent actions 48 × 48 logical-pixel targets. In the six-card Large hand, a useful starting point is a 124-pixel-wide card in S10e portrait, a 44-pixel exposed touch strip, and outer cards turned about 4.5°. Selected discards lift about 10 pixels. A lone card sits level.

## Five classic felts

These choices share the walnut clubhouse, traditional picture cards and a continuous wooden board. The names in parentheses are alternate names used in the project. Hex values are approximate sRGB starting points. Grain, light and shadows may vary.

| **Felt and access** | **Cloth** | **Deep cloth** | **Deck back** | **Material direction** |
|---|---|---|---|---|
| Green Forest (Fireside green) · Free | `#1F4B2E` | `#0C2415` | `#6B2018` | Bottle-green baize, walnut, oxblood deck and worn brass. The everyday clubhouse. |
| Red Claret (Oxblood) · Free | `#6A1A22` | `#32080D` | `#1C2C4E` | Wine-red felt, dark timber and a midnight-blue deck. Keep red suits clear on paper. |
| Blue Harbor (Midnight blue) · Free | `#18405E` | `#081C2E` | `#6B2018` | Harbor-blue baize and a russet deck. Warm ivory and brass stand out against cool cloth. |
| Spruce & Copper · Club and above | `#184849` | `#0C2B2E` | `#743620` | Deep teal-green cloth with copper-brown backs and a repeating curved engraving. |
| Plum & Antique Gold · Club and above | `#493044` | `#2C192C` | `#283C31` | Muted plum felt, a forest-green back and fine diagonal gold lattice. |

**Shared working palette.** Cabinet shadow `#140B06`, warm ivory text `#F3E9D2`, brass highlight `#F1D38B`, card paper `#FFF9EA`, red suit ink `#B0261D`, black suit ink `#1D1916`. Use actual ♥ ♦ ♣ ♠ shapes at both ends of every face. Treat the board as a working object with drilled holes, front and back pegs, and a distinct finish.

**Mode and status colors.** Keep the selected cloth in casual, offline, tournament, spectator and Large cards views. Use honey brass `#E8C47B` and espresso ink `#2C1A09` for your turn. Use dark walnut `#22180F` and pale gold `#F7DCA6` for the opponent. Online presence can use sage `#86D48F` and a written status. A timed turn can use amber `#E9B55E` beside the countdown. For guided hints, pair brass `#F3CE7E` with a dark keyline `#38270F`. These signals work alongside the room palette.

## Three signature rooms

Club Pro unlocks these rooms. Each changes the venue photograph, felt, board, deck, lettering and treatment of the main action. A player's room choice carries between connected and offline play. In the room browser, show the venue above the table list in portrait and alongside the list in landscape.

| **Room** | **Materials and approximate colors** | **Furniture, deck and typography** |
|---|---|---|
| Midnight Marquetry | Blue-black baize `#192D34`, ribbon mahogany `#75492D`, old gold `#C7A467`, pale brass action `#DDC28E` with dark ink `#251D14`. | A blue-hour observation carriage with opal lamps. Give the board stepped gold inlay and the reversible deck a fine hemp-leaf lattice. Cinzel lettering suggests engraved carriage signs. |
| Prairie Card Room | Evergreen `#183B2F`, honey maple `#D1A76A`, cinnabar pattern `#B33C2F`, red-brown action `#873A2C` with warm paper `#FFF1DB`. | Lamplight, horizontal beams and a brick hearth. Use pale maple grain and one bold quilt diamond on the green deck. Cormorant Garamond suits the room's printed scorecards. |
| Celadon & Honey | Pale celadon `#C9D7C6`, honey wood `#9D6036`, dark green ink `#23382F`, deep-green action `#2F5243` with ivory `#F8F2DD`. | A daylight garden pavilion seen through wooden lattice. Use opposed botanical sprigs on the deck, a darker card edge and Instrument Serif titles. Put dark lettering on pale cloth and light lettering on dark cabinet panels. |

For each signature board, group holes in fives. Each player travels 30 out and 30 back. A short game uses one circuit to the 61-point finish. A full game uses two circuits to 121. Show each player's circuit separately when they split. **Inspect board** opens a larger view of the same live peg positions.

**Color over texture.** Judge labels on the brightest and darkest material directly beneath them. Give room titles and player names a localized scrim or solid nameplate where needed. Aim for at least 4.5:1 for normal text and 3:1 for large text and meaningful control marks. Use a clear selection mark, an icon or a written label in addition to hue.

## Modes, rules and feedback

| **Mode or state** | **What the player sees and can do** | **Color and shape cues** |
|---|---|---|
| Connected casual / Quick match | Find a seat, play another member, chat and resume. A proposed clock change takes both players' agreement. | Keep the chosen cloth. Use a warm brass nameplate with dark type for “Your turn.” Give the opponent a dark plate with light type. |
| Offline practice | Enter the same Lodge and play the same table against a bot. Offline mode lives in Settings. Bot difficulty is Easy, Normal, Hard or Pro. | Retain the room, deck and board. A small labeled Offline badge and a labeled difficulty slider identify the setting. |
| Custom table | Set the name, 61 or 121, public/friends/private, spectators, tournament rules and clock. Offer Off, 15, 30, 60 or 90 seconds and an optional reminder bell. | Use wood and paper for the form. Selected segments have a recognizable border or mark. A countdown includes digits and the bell has an on/off state. |
| Tournament rules | Hands and crib require a declared count. The host can enable manual pegging and let the opponent claim missed points (muggins). Show declare, review and awarded points. | Use the room's accent for the active action, a readable receipt for the result and labeled buttons for claims. |
| Tournament event | Browse an event, review entry, join, inspect the bracket and play a match. Local MVP events are free, casual, single elimination, with four or eight seats. | A chair marks free entry, a ticket represents a member entry, and seat counts use both numerals and filled/open pips. Keep proposed paid options visibly marked as future. |
| Spectating | Watch either humans or bots. Show scores, count and public plays. Conceal private hands during play and offer a clear route back to the rail. | Use an eye and the word “Watching.” Identify both seats by player name and distinguish pegs by lane as well as color. |
| Guided hints / scoring guide | Optional hints identify the next control. The ? button opens scoring help. | A brass halo surrounds the target. Dim the surroundings slightly while keeping the target and its label readable. |
| Casual AI assistant | Club Plus has 20 analyses per month. Club Pro has 100 and a coaching notebook. Surface remaining allowance alongside the advice in eligible connected casual games. | Use a quiet dark panel, ivory advice and a legible numeric allowance. Keep tournament play free of coach actions. |

Start the storyboard with a cleared table. Deal six, select two for the crib, cut and reveal the starter, peg up to 31, record Go, show and count hands and crib, then deal again. Also draw a win, loss and rematch. Use an explicit score change and restrained peg travel. Reduced motion should settle the same cards and pegs immediately.

## Screens and Figma comparison

**Clubhouse.** Give the Lodge a clear way to resume or find a game. The five destinations are Lodge, Tables, Tourneys, Friends and You. Tables has Seats, Live and Mine views with distinct Sit and Watch actions. Include table creation, waiting with an open seat, friends and invitations, inbox and table chat, player profile and history, and account settings. Show useful empty, waiting, disconnected and error states with one clear next action.

**Membership.** Draw Free, Club, Club Plus and Club Pro in a comparison and a separate review sheet. Core play stays free. Club adds organizer tools and the two extra felts. Plus adds casual coaching. Pro adds the three signature rooms, a larger coaching allowance and the notebook. Give each tier a written name. Use a key for membership, a separate token for skill, and a ticket for entry. Any price or checkout shown belongs to a clearly labeled preview. The Android download page offers an APK link and QR code, with Google Play marked coming soon until published.

**What to return.** Start with the same pegging turn in all three signature rooms and both orientations. Add the six-card Large hand with two discards raised, a spectator table, and a manual-count review. Then design the directory, creation flow, membership comparison and entry confirmation around those components. Use editable Figma variables for surface, foreground, muted text, action, action ink, focus, card paper and both suit inks. Put the eight palettes in variable modes and the layout and gameplay states in component variants.

**How to compare alternatives.** Can someone identify the active player, both scores and whose crib it is within one glance? Can they read and tap any of six cards in Large mode? Does the same card remain identifiable while sorting it? Can a spectator tell what was played without seeing a private hand? Does each room still feel distinct with its title covered? Test at 100% scale in portrait and landscape using the same hand and names.

**Starter prompt for Figma Make.** Use the attached Table 121 brief to design an editable mobile cribbage game. Begin with six frames showing the specified Rosa hand in Midnight Marquetry, Prairie Card Room and Celadon & Honey, once in each S10e orientation. Give each room its own believable wood, light and reversible deck. Build the cards, seat header, count, crib and bottom toolbar as shared components. Then show the six-card Large variant using the same components. Keep all labels readable over the actual materials.
