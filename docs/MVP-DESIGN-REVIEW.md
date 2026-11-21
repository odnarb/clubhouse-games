⚠️ DEGRADED: single-context (sub-agent spawn failed: agent thread limit reached)

# Connected MVP design review

Reviewed November 20, 2026. Target: `src/mvp/MvpApp.tsx`, `src/mvp/OnlineTable.tsx`, `src/mvp/screens.tsx` and their actual browser captures. Independent reviewer: `/root/mvp_visual_review`. This visual/manual review is separate from backend correctness and native acceptance.

**Final captured-layout score: 9.2/10**, improved from **8.1/10** initially and **9.0/10** after the main correction batch. The corrected client has a coherent traditional clubhouse identity and deliberate portrait/landscape compositions. All P1 visual defects and both remaining P2 visual findings are resolved in the final captures. The requested 9.9 is still a target, not a verified result; actual native keyboard, enlarged text, TalkBack and physical S10e interaction need evidence before claiming that level of refinement.

## Evidence

These files are local validation artifacts, intentionally excluded from Git. The main batch was captured at 19:47 on November 20, 2026; the targeted counting/chat corrections were captured at 19:51.

| Capture | What was inspected |
|---|---|
| [Lodge, 390×844](../artifacts/mvp-review/lodge-390x844.png) | Cabin hero, primary table action, empty state, secondary destinations and navigation |
| [Friends, 390×844](../artifacts/mvp-review/friends-390x844.png) | Handle search, friend identity and presence |
| [Game, 390×844](../artifacts/mvp-review/game-390x844.png) | Complete horizontal wooden board, full opponent name, scores, turn status and readable hand |
| [Game, 844×390](../artifacts/mvp-review/game-844x390.png) | Vertical board/score rail and independent landscape play area |
| [Game, 760×312](../artifacts/mvp-review/game-760x312.png) | Short landscape hand, starter, count, turn and chat control |
| [Chat, 390×844](../artifacts/mvp-review/chat-390x844.png) | Full-width sheet, close control, message input and Send |
| [Chat, 760×312](../artifacts/mvp-review/chat-760x312.png) | Symmetrically constrained landscape sheet and composer |
| [Chat, 390×380](../artifacts/mvp-review/chat-390x380.png) | Reduced-height viewport with two messages and focused composer in bounds |
| [Counting, 390×844](../artifacts/mvp-review/counting-390x844.png) | Full hand/starter, count total, scoring rows and Continue |
| [Counting, 760×312](../artifacts/mvp-review/counting-760x312.png) | Side-by-side hand/action and score breakdown inside short landscape |
| [Tournament, 390×844](../artifacts/mvp-review/tournaments-390x844.png) | Four entrants and generated semifinal match rows |
| [Profile, 390×844](../artifacts/mvp-review/profile-390x844.png) | Free membership, zero initial statistics, profile fields and Save |

`browser-report.json` records the parent integration run: two independent identities exchanged friendship/invitations/chat, played legal moves, reloaded the same table, recovered after a connection interruption, created/started a tournament, and downloaded a self-export without browser exceptions. Those functional results are supplied by the parent test, not independently repeated by this reviewer.

## Corrections verified in the final capture batch

- **Portrait wooden board:** the entire board and both pairs of pegs are visible inside the scene. The initial inherited positioning failure that showed only its upper rim is resolved. Landscape retains a complete vertical board.
- **Cards:** red/black ranks and pips are readable on ivory. Court artwork is recognizable. The initial pale inherited suit color is gone in all final game/counting captures.
- **Opponent identity:** “Robert Henderson” fits in portrait. Removing the portrait avatar and reallocating header space avoids the earlier “Robert…” truncation. Dealer and cards-left indicators coexist with the scores.
- **Short landscape:** cards, status, starter and chat remain in bounds at 760×312. The counting overlay places its hand and Continue beside the breakdown; none of the principal content is clipped in that state.
- **Controls and labels:** source now raises common icon/form/action controls to a 48px minimum and enlarges essential secondary game labels. This is a source-level geometry improvement, not proof of physical 48dp touch ergonomics or TalkBack behavior.
- **Counting clarity:** the final portrait and short-landscape panels are opaque. Underlying count, hand and turn labels no longer compete with the foreground scoring content.
- **Chat placement:** the final portrait sheet spans exactly 390px from x=0. The 760px landscape capture centers a 560px sheet at x=100. In the 390×380 reduced-height capture, the focused input is 48px high and ends at y=368, within the viewport. These bounds are recorded in `final-layout-report.json`, which also reports practice-return identity retention and no browser errors. The reduced viewport simulates available height; it is not a physical Samsung keyboard test.

## Remaining actionable findings

| Priority | Finding | Action / status |
|---|---|---|
| P2, validation gap | **Native keyboard and accessibility remain unverified for the new connected screens.** Browser captures and a reduced-height viewport do not establish enlarged-text layout, TalkBack order, native insets, actual keyboard composer visibility or thumb accuracy. | Exercise these on the S10e before wider release. Record actual device/version/text-size and results. |
| P3 | **Portrait hand position can become more reachable.** A large unused felt area remains below the hand/action row in the tall portrait game capture. | Consider anchoring the hand/actions lower in a later focused ergonomics pass. Do not change the working short-landscape layout merely to remove empty space. This is not a release blocker for the local MVP. |

No remaining P1 or P2 visual defect was found in the final captured states. The outstanding work is native acceptance and optional ergonomics, rather than another redesign or an open-ended polish cycle.

## Design assessment

The lodge feels specific to Table121: restrained brass, card-room typography, dark green felt, warm wood and the fireplace image support the user's Classic Card Room / Traditional Clubhouse brief. The cabin hero creates atmosphere without crowding the first action. “Find a table” leads, while tournaments and offline practice remain quieter choices.

The game is equally deliberate across orientations. Portrait gives the wooden board a meaningful horizontal stage; landscape uses a vertical rail and leaves a clear horizontal playing surface. Cards and scores retain priority. The connected friends/profile/tournament screens share the same materials and typographic rhythm without copying the game table's complex composition.

Cognitive load is low in the lobby and social screens. Five persistent navigation destinations are appropriate app navigation, not five competing primary actions. Scoring now has an opaque, self-contained panel. Long-name treatment is substantially stronger in the tested header.

The main unresolved persona risks are low-vision/motor users encountering small secondary labels in real phone conditions, and a distracted user trying to reach a mid-screen hand one-handed. Keyboard and interruption checks are essential for the social flows. No claim of accessibility conformance is made.

## Heuristic snapshot

Scored 0–4 from the observed/source-inspected scope, not as a substitute for functional tests.

| Heuristic | Score | Rationale |
|---|---:|---|
| System status | 4 | Readable scores, turn/count, dealer and cards-left state; board visible |
| Real-world match | 4 | Recognizable cribbage board, realistic cards and conventional clubhouse organization |
| Control and freedom | 3 | Back/options/dialogs and offline access; native interruptions still need evidence |
| Consistency | 4 | Shared type/materials and deliberate portrait/landscape dialog alignment |
| Error prevention | 3 | Disabled moves, explicit discard commitment and improved target sizes |
| Recognition over recall | 4 | Full tested identity, hand, count and labeled state visible |
| Efficiency | 3 | Direct table/social flows; keyboard flow not independently established |
| Minimalism | 4 | Strong lobby restraint and a clear opaque counting panel |
| Error recognition/recovery | 3 | Retry/reconnect structure and parent recovery evidence; real Auth0 still unconfigured |
| Help/documentation | 2 | Offline scoring help exists; online table has limited contextual rule guidance |

Total: **34/40** within this scope. The separate **9.2 visual score** also weighs identity, composition, typography and responsive craft.

## Method and limits

Impeccable context loading had already failed earlier in the parent session; existing parent `PRODUCT.md`/`DESIGN.md` were read directly. They describe earlier project stages, so current user authorization and the actual Fireside implementation take precedence. No unrelated context files were changed.

A separate assessment sub-agent was attempted and returned `agent thread limit reached`. The deterministic detector was actually attempted against `src/mvp`; it failed because engine 0.1.5 was not installed and its cache directory could not be created. No deterministic findings or injected browser overlay are claimed. The reviewer used the integration run's browser captures and source inspection, with an initial review, a main correction batch, and a parent-requested targeted confirmation of the two remaining P2 fixes. No additional server or browser was started.

This score does not certify a live deployment, all 12 court assets individually, all possible long-name/card states, exact physical touch ergonomics, release performance, keyboard behavior or native accessibility. No 9.9 claim is warranted by the available evidence.

Questions skipped: the parent agent is already completing the user's authorized implementation and packaging; concrete fixes and remaining acceptance gates have been reported directly.
