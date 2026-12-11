# Table 121 design audit

**Android build 20 · Galaxy S10e · November 2026**

On the S10e, the old **Large cards** preference was already on, but the Lodge still drew its navigation at 11 px. The new **Large mode** uses that saved preference throughout the app. Players can change it under **You → Settings**. The following findings cover the connected clubhouse and offline practice.

## What changed for players

| Area | Finding and resolution |
|---|---|
| Lodge and navigation | The entry actions and their descriptions enlarge together. Both stay in view on a compact phone. The five destinations use 16 px title-case labels in Large mode. The bottom bar becomes a side rail on short landscape screens. |
| Tables, friends and inbox | The Lodge link beside live games used to send players to open seats. It now opens the games they can watch. Search, filters, invitations, messages and long names have room to wrap. The spectator option has a tappable label and respects the host’s saved choice when creating a table. |
| Profile and settings | Setting names, explanations, switches and difficulty choices scale together. The short landscape layout gives settings priority over the profile summary. Connected membership and profile screens now pick up the same room background as offline Settings. Enabling Large mode takes effect immediately and survives a restart. |
| Playing and watching | Players keep the shallow fan, visible rank and suit, drag sorting and four hollow controls. Large mode hides the wooden board and uses the room for the hand, count, starter and player bar. “Discard” identifies the crib action. “Watching” identifies the spectator view. Cards covered by an end-of-game result no longer receive keyboard focus. |
| Counting and table rules | Counting instructions are larger. The scoring guide gives the points for pairs and fifteens explicitly. A zero-point hand now displays and reads as zero. A proposed quick-match clock change can be reviewed from the player header in landscape. |
| Membership, coaching and tournaments | Membership distinguishes reviewing a plan from keeping the current one. Brackets identify which games a player can play or watch. Coaching explanations, saved cards and tournament form instructions enlarge. The Celadon tournament description needed a stronger foreground over its lightest background. |
| Downloads, account and recovery | Wi-Fi entry asks for a player name. Sign-in leads directly to account access. Download details and account review instructions enlarge. Destructive actions name their consequence and require confirmation. |
| Dialogs and navigation | A dismiss button says “Close”. Save, create and other actions carry their own verbs. Android Back and Escape close one layer at a time and return focus to its opening control. |

## How the checks work

Text was checked over the rendered wood, photography, cloth, gradients and opaque panels. A browser captured each background with glyphs temporarily hidden, then compared the foreground color and opacity with pixels inside the visible text area. The targets were 4.5:1 for ordinary text, 3:1 for large text, and 3:1 for meaningful control shapes. Large mode alone does not qualify lettering for the lower text threshold. [Text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [Non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

Tap tests used 48 × 48 as the target for primary controls, including the main navigation, dialog dismiss buttons and table actions. The artwork inside a button can be smaller than the area that responds to touch. Overlapping playing cards were checked separately by dragging and selecting the exposed cards. [Android touch-target guidance](https://developer.android.com/guide/topics/ui/accessibility/apps#touch-targets)

The screen checks cover the five classic felts and three Club Pro rooms. Portrait and landscape checks included the 360 × 673 S10e content area, 721 × 326 landscape, a 320 px-wide phone, a short 640 × 288 landscape window and a 1024 × 768 tablet-sized window. Different checks used different subsets of this matrix. External Auth0 and Stripe screens require configured services and fall outside these measurements.

## Results

| Check | What was observed |
|---|---|
| Physical Galaxy S10e | Updated build 19 in place and reopened the Lodge with the existing Large preference enabled. At the handset’s text scale, the five labels went from 11 to 17.6 px. Buttons measured 72 × 64 px in the 360 × 673 portrait viewport and 88 × 63 px in the 673 × 336 landscape viewport. Quick match measured 26.4 px and its detail 18.7 px. Both orientations fit. [Portrait](../artifacts/design-audit-20/s10e-clubhouse.png) · [Landscape](../artifacts/design-audit-20/s10e-clubhouse-landscape.png) |
| Main destinations | All 3,534 visible text samples reached their applicable contrast threshold across Lodge, Tables, Tourneys, Friends, Profile and Settings in Large mode. The Celadon short-game description rose from 4.46:1 to 4.89:1 in the tested portrait view. [Measurement file](../artifacts/design-audit-20/overview-build20-verified.json) |
| Clubhouse flows | Across 336 captures, 5,552 text and placeholder samples covered connected and offline views, including friends, chat, invitations, room access and resuming a game. No sampled enabled label failed its threshold and no document overflowed horizontally. After matching the connected room backgrounds, the lowest ordinary-text result in the three signature rooms was 4.85:1 for the Celadon player search hint. |
| Navigation | All five destinations opened at each of the five viewport sizes. Each label rendered at 16 px and its button measured at least 48 × 48. The saved setting survived a reload in both positions. [Control measurements](../artifacts/design-audit-20/navigation-controls.json) |
| Landscape Settings | At 721 × 326 the first switch ended at y=257 in offline practice and y=226 in the connected clubhouse. Both showed the Large mode switch below it. [Offline](../artifacts/large-mode/settings-offline-landscape.png) · [Connected](../artifacts/large-mode/settings-connected-landscape.png) |
| Account, membership, coaching and tournament screens | 25 states × two orientations × two display sizes gave 100 layout checks. Enabled controls met 48 × 48 with no measured text clipping or page overflow. All 10,845 active text samples across eight rooms passed. The lowest was 4.81:1. Connected service checks used test accounts and fixtures. [Measurements](../artifacts/large-mode/service-screens/) |
| Connected room backgrounds | A further 2,982 service-screen measurements checked the three updated backgrounds in standard portrait and Large landscape. The closest ordinary-text result was Celadon’s tournament seat count at 4.89:1. [Portrait](../artifacts/large-mode/service-screens/room-shell-portrait.json) · [Landscape](../artifacts/large-mode/service-screens/room-shell-landscape.json) |
| Gameplay | 60 table views, 12 offline result and scoring-dialog cases, and five clock-proposal layouts. Touch emulation covered choosing each card, dragging it across the hand, discarding and pegging online and offline. The smallest exposed card band measured 44 px in portrait and 51 px in landscape. [Portrait hand](../artifacts/large-cards/build20-portrait.png) · [Landscape hand](../artifacts/large-cards/build20-landscape.png) |

The text counts include repeated labels across themes, orientations and states. All 149 client and rules tests passed, along with 75 server tests that included the local Firestore emulator. Readability in glare and comfort over a full game still need playtesting with people who use Large mode.
