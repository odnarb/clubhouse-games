# Table 121 design contrast audit

**Android build 19 · 22 November 2026.** The audit covered the playable app and its companion download and account screens. The most serious failures appeared where a change of material put familiar lettering over a much brighter surface. The Celadon member-entry ticket came close to disappearing, and room photographs sometimes washed out the Lodge greeting.

## Measured changes

Ratios below compare foreground and background luminance. Each row identifies a specific surface or state. Ratios from different surfaces should be read independently.

| **Where a player looks** | **Before** | **After** | **Change** |
|---|---:|---:|---|
| Midnight Marquetry, Lodge greeting | 1.49:1 | 8.56:1 | Shaded the photograph directly behind the lettering. |
| Celadon, active Profile tab | 1.23:1 | 7.78:1 | Set ivory lettering on an evergreen selection plate. |
| Celadon, table-code field label | 1.24:1 | 7.11:1 | Applied the directory's dark ink to the label on light cloth. |
| Prairie, spectator privacy note | 3.56:1 | 9.46:1 | Gave the small text a legible room-specific ink. |
| Table header scores | 1.45:1 | ≥6.38:1 | Shaded the name rail and made the score lettering solid. |
| Running count | 2.40:1 | 9.69:1 | Kept the brass disc and set the numeral in dark ink. |
| Celadon board circuit inscription | 2.53:1 | >9:1 | Set dark lettering into a light wood inlay. |
| Scoring-guide points | 1.95:1 | 10.20:1 | Set the point values in solid brass on the guide's dark background. |
| Celadon, coaching notebook position / member ticket | 1.08:1 / 1.01:1 | ≥5.14:1 each | Paired the pale felt panels with dark text and symbols. |
| Hint outline against a pale card | 1.27:1 | 9.60:1 between outline colors | Paired the brass halo with a dark keyline so it remains visible against paper and felt. |

The board has a contrasting inlay behind its circuit and target lettering. Both scores remain live in the enlarged board view. Previous pegging cards use darker ink on aged paper, so a player can still read the previous run. Turn plates, winner checkmarks, switch positions and selection outlines give players cues in addition to color.

## Coverage and method

| **Area** | **Cases reviewed** |
|---|---|
| Clubhouse | Lodge and resume, table discovery and creation, waiting, friends, requests, inbox, chat, player profile, settings and theme choices. Checked all five classic felts and three signature rooms, including pale cloth beside dark cabinet panels. |
| At the table | Both orientations and both card sizes in all eight palettes. Additional cases covered spectator information, a selected discard, previous plays, manual counts, hand results, game results, hints and board inspection. Touch checks included selection, sorting and play in both connected and offline games. |
| Membership and competition | Account entry, plan selection/review, local download and QR code, tournament discovery, hosting, bracket, entry receipt, coaching and notebook. Checked available, pending, selected and unavailable states. |
| Shared controls | Looked at field boundaries and placeholders, focused controls, active and inactive switches, the selected plan's radio marker and disabled button labels. Decorative furniture rules were excluded unless they communicated an action or state. |

The target for ordinary text, including placeholders, was **4.5:1**. Large text and meaningful control marks were checked against **3:1**. Large text means approximately 24 CSS pixels regular or 18.7 CSS pixels bold. Inactive controls are exempt under WCAG, but their labels were also strengthened where the action's purpose had become hard to read. [W3C text contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C non-text contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

Checks used rendered Chromium layouts at the S10e's 360 × 711 portrait and 721 × 326 landscape working sizes. Text color and opacity were measured against sampled background pixels with lettering temporarily suppressed, allowing the wood, cloth, photographs and gradients to contribute to the result. Component rules and visual checks supplemented the sampled text, particularly for engraved controls, pegs, icon-only actions and focus markers.

The final [clubhouse scan](../artifacts/contrast-audit/overview-verified.json) recorded 3,998 visible text samples across the eight palettes and both orientations. Every sampled enabled label reached its applicable threshold. A separate sweep of app-owned service screens recorded 8,448 active text and placeholder samples with zero threshold misses. The gameplay pass covered 32 core table configurations plus targeted game states. These sweeps include the same labels in different palettes, orientations and states.

The focus indicator pairs a pale brass outer stroke and a dark inner stroke with 11.59:1 contrast between them. The shared Guided hints switch uses a thumb whose darkest edge measures 5.39:1 against the active track and 6.98:1 against the inactive track. The local download QR pattern measures 16.04:1. [Shared control measurements](../artifacts/contrast-audit/shared-controls.json)

On the Celadon settings screen the bot difficulty slider measured 3.84:1 for the track against its surround, 4.34:1 for the thumb's edge against the track, and 11.04:1 between the thumb and its edge. The closest observed text result on the shared table sheets was the empty chat message at 4.56:1.

These findings apply to the palettes, states and backgrounds sampled in this build. Screen brightness, glare and individual vision still affect readability. The audit covers design contrast rather than a certification of every WCAG criterion. Hosted Auth0 and a future Stripe checkout have no configured production screens to measure.
