---
name: Table121 — reimagined clubhouse surfaces
description: Membership, player, tournament, Android download and cribbage board extensions of the existing Fireside Lodge app.
colors:
  brass: "#e8c879"
  felt: "#153b29"
  warm-ivory: "#f3e9d2"
  muted-parchment: "#c5b99c"
  dark-walnut: "#201208"
  rule: "rgba(215, 178, 98, 0.28)"
typography:
  display:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "36px"
    fontWeight: 500
    lineHeight: 1.06
  body:
    fontFamily: "Cormorant Garamond, Georgia, serif"
  section-label:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.07em"
  action:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.06em"
  support:
    fontFamily: "Geist Variable, sans-serif"
rounded:
  badge: "5px"
  field: "10px"
  panel: "15px"
  player-panel: "16px"
  action: "26px"
spacing:
  page-inline: "20px"
  panel-inset: "18px"
components:
  action:
    typography: "{typography.action}"
    rounded: "{rounded.action}"
    padding: "10px 18px"
  badge:
    textColor: "{colors.brass}"
    rounded: "{rounded.badge}"
    padding: "3px 7px"
---

# Reimagined clubhouse and Android delivery surfaces

The [materials research library](../research/README.md) and [classic table design studies](../classic-tables/README.md) document the later room and board explorations for future design decisions.

## Overview

This scoped contract extends Table121's established walnut, felt and brass world. The original seven selected clubhouse compositions remain the authority for membership, community and tournament surfaces; the November 21 extension adds the four-plan comparison, Android delivery and a more physical cribbage board. It does not replace the parent product/design documents or redefine gameplay.

Visual authority: the seven source PNGs and accompanying [README](source/Table-121-Reimagined-Mockups/README.md), extended by the implemented `MembershipScreen.tsx`, `AppDownloads.tsx` and `Board.tsx`. The archive contains no React files despite mentioning `src/mockups/`; implementation is reconstructed from the images and notes. The shared tokens above remain evidenced in `src/mvp/reimagined.css`. Component evidence is in `membership.css`, `player-screens.css`, `tournament-screens.css`, `app-downloads.css` and `src/fireside/realistic-board.css`. The extension preserves the shared palette/type tokens; surface-specific display sizes and physical lighting are not promoted into global tokens.

## Colors

Brass identifies selected states, line icons and quiet accents. Felt groups results and entry-review information. Warm ivory and muted parchment separate primary copy from supporting text; translucent brass rules define boundaries over dark walnut and the existing walnut texture. Actual backgrounds layer gradients over those materials rather than flattening every surface to its base color.

**The Separate Signals Rule.** Skill, presence and membership each retain a written label and their own mark. A membership badge never appears inside a skill token. Color alone does not establish status.

## Typography

Cormorant Garamond carries headings, names, body copy and large results. Cinzel carries actions and compact labels. Geist Variable is used selectively for dense explanatory notes and existing settings controls; friend search and tournament host fields remain Cormorant Garamond.

The frontmatter records the shared defaults. Page titles reduce to 34px in landscape; profile section labels use 12px. Supporting copy varies by component instead of using a single body-size token. Receipt amounts use tabular numerals, and names and event titles wrap to preserve the available width.

Android download headlines use the same Cormorant face at a responsive 38–64px scale, with Geist for installation, version and address details. The board's marks remain Cinzel, rendered as light and dark engraved layers in SVG.

## Layout

Pages use a centered container capped at 1100px, or 1060px for player surfaces. The shared portrait inset is 20px plus the app's top safe area; Membership and player pages use 16px horizontal insets below 375px. Membership keeps its footer outside the scrolling plan content. Host setup is a full page with a separate form and footer.

| Surface | Implemented wider layout |
| --- | --- |
| Membership | Two plan choices per row by default; four at 1000px. At landscape widths of 680px and above, introduction/principles sit beside the plan area; footer actions share a row. |
| Android download | A 1080px maximum grid places the download action beside the QR panel. At 620px and below it stacks; constrained landscape uses a 230px QR column. The page scrolls within the native-safe-area-aware shell. |
| Friends and profile | At landscape widths of 680px and above, content uses columns. Friends use a separate request/invitation column when present; an empty aside permits a two-column friend list. |
| Tournament list, details and host | At widths of 700px and above, events, detail panels and the host summary/form use columns. |
| Entry review | A portrait bottom sheet becomes a centered dialog with two body columns in landscape at 700px and above; the body scrolls within the available height. |

The app's safe-area variables and CSS environment insets remain in use. Android supplies its own system bars; the reference images' iPhone chrome is not drawn into the app. These rules describe the implementation, not physical-device inset or keyboard certification.

## Elevation & Depth

Walnut texture, dark gradients, fine brass borders and felt highlights establish depth. Selected membership choices use a brighter brass border and warmer walnut tone; primary actions use an inset highlight. Brass medallions and seat pips use small radial highlights. Entry dialogs use a dimmed backdrop to separate the current decision from the underlying page. The download QR sits on a softly shadowed walnut panel with a clean white scan area.

The cribbage board keeps continuous photographed wood grain beneath a pale waxed scoring band. Layered dark bores and small lower-edge highlights give holes depth; the bevel, restrained cast shadow and slim metallic pegs establish the solid board. Portrait perspective is shallow, and landscape rotates the board plane without rotating the peg shafts out of their upright presentation. Reduced-motion overrides remove board transitions.

## Shapes

Shared panels have softly rounded corners; player panels use their own slightly larger radius. Actions are pill-shaped, while badges and skill frames have compact corners. Membership choices have compact rounded corners (13px); the selected plan's detail panel has a double brass outline (19px outer, 13px inner). Portrait entry sheets round their top corners (24px); landscape dialogs round all corners (18px). The unavailable paid-entry concept uses a pale receipt with perforated edges. The board retains its long stadium silhouette and two continuous scoring lanes.

## Components

- **Membership comparison:** Free, Club, Club Plus and Club Pro are interactive preview choices with written selection/current-plan states. Free accounts initially preview Plus; other accounts initially select their current tier. A single detail panel explains the selected plan. Selection changes preview actions, never account membership.
- **Android download:** the primary action and its QR resolve to the same available build. A distinct store badge states either published availability or coming soon; it never borrows a live-store appearance for an unavailable link. The browser remains reachable through a secondary link. QR loading/failure and missing-build states retain explanatory text.
- **Cribbage board:** material realism comes from the photographed walnut, recessed holes, engraved marks and peg construction. Scoring coordinates and the written score remain gameplay authorities; decorative layers are hidden from the accessibility tree.
- **Player record:** felt contains actual wins, losses and win rate. A separate ledger shows up to five recent accessible matches. Tournament achievements and unavailable sportsmanship retain distinct sections. Member portraits use initials rather than invented photographs.
- **Skill token:** established uses a solid frame, provisional a dashed frame, and unrated a quiet empty frame. Status is written beside the token. Established/provisional examples appear in the legend; current player data remains unrated.
- **Tickets and seats:** ticket imagery marks proposed member allowances and future previews, never a live balance. Solid and outlined tickets illustrate available/used entries in the example. Seat pips match the real four- or eight-player capacity and accompany a written count.
- **Actions and fields:** primary actions use felt gradients and brass borders; secondary actions use a dark surface with a brass outline. Shared actions and form choices have a minimum height of 48px, and player icon buttons are 48 × 48px. Hover changes the surface; press offsets an enabled action by 1px. Focus uses the existing visible outline, strengthened to 3px on the scoped pages and entry dialogs.
- **Entry review:** the existing native HTML dialog provides modal focus, Escape/close behavior, native Back handling and focus restoration. Live free registration and unavailable member/paid previews use different copy and actions. A disabled purchase button never implies a completed registration.
- **Navigation and motion:** profiles retain Overview/Settings and member options; full-page subviews return through Back. Reduced-motion rules remove scoped animation/transition and smooth-scroll behavior. Decorative icons remain outside the accessibility name; icon-only actions have explicit labels.

## Do's and Don'ts

- **Do** reuse the existing local walnut asset and SVG line icons.
- **Do** pair every capacity or status graphic with text and keep planned features visibly labeled.
- **Do** reflow and scroll in constrained landscape while retaining reachable actions.
- **Don't** replace live data with the references' example statistics, balances, schedules or rewards.
- **Don't** promote this surface extension into a global rebrand or change the cards, game rules, bot difficulty, sounds or guided hints through this contract.

Product interpretation, deferred decisions and verification records: [original implementation notes](../../docs/REIMAGINED-IMPLEMENTATION.md), [data decisions](../../docs/REIMAGINED-DATA-DECISIONS.md) and [Club/Android extension](../../docs/CLUB-AND-ANDROID-DELIVERY.md). This is a scoped reconciliation with implemented source, not a new visual audit or repair of the historical parent design documents.
