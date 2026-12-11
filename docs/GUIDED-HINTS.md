# Guided hints

Guided hints are an optional visual aid for offline practice and connected games. They start enabled for new players and existing accounts without a saved preference. Turning them off persists across reloads. Older offline saves retain their cards, navigation and other settings when the preference is added.

The next available interaction receives a warm brass halo. The rest of the table is dimmed by a restrained 25% warm-black layer. Existing game instructions remain readable. Hints do not recommend a strategy, reveal another player's cards, make moves, or block any control.

| Game state | Highlight |
|---|---|
| Discard, fewer than two selected | Your hand |
| Two cards selected | Discard |
| Your pegging turn | Every legal playable card, following its rotation |
| No legal card at the current count | Go is automatic. The next eligible action receives the highlight. |
| Hand counting | Continue or Next hand, when available |
| Finished casual game | Rematch, when available |
| Finished practice tournament match | Back to the bracket |
| Waiting, opponent's turn, spectator, sending a move, connection error | No highlight |

Opening chat, the table menu or the scoring guide suspends hints. Closing it restores the current valid action. Highlight positioning follows resizing, rotation, scrolling and card movement; hidden, disabled and offscreen controls are excluded. The overlay never intercepts pointer events or enters the focus order. It has no pulsing or blinking and respects reduced-motion preferences.

Disable **Guided hints** under **You / Profile**. Offline players can also use **Table menu → Guided hints** during a game. The visual layer is decorative and screen-reader hidden; the existing labeled buttons and live game instructions remain the accessible interaction model.

## Validation

The browser flow covers a complete 61-point practice game, selecting cards, Lay away, legal plays, Go, counting and the finished-game action. It checks the setting off/on, persistence through reload, modal suppression, pointer transparency and horizontal fit. Portrait is 360×760; landscape is 760×360. Captures and the machine-readable result are under ignored `artifacts/hints-review/`.

The first critique identified overlapping rectangular outlines on fanned cards. Playable-card halos now render on each button, inheriting its actual rotation and stacking order. Deal-animation captures require the CSS animation to settle; advancing JavaScript's test clock alone does not advance the compositor.

These checks supplement physical-device accessibility and touch testing. The hints pass has not been installed on a phone; the last installed APK predates it.

The independent final visual critique scored the captured set **9.2/10** with no blocking defect. Remaining refinements are the clipped outer glow at the extreme edges of the portrait discard group, the scroll needed to reach Leave in the short landscape result panel, and the opening cut narration briefly taking the place of the discard instruction. These are recorded for a later focused pass, not represented as a perfect score.
