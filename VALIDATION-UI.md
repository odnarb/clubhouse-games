# Independent POC design review

Reviewed November 20, 2026. Target: `src/fireside/` and the built Table121 Android web UI.

**Score: 9.0/10 for the scoped playable POC.** This is an independent design judgment, not a claim of 9.9/10, comprehensive accessibility compliance, or certification on the physical Samsung S10e.

## Evidence

The reviewer inspected the production preview in a separate headless Chrome context, created a bot game, and captured the same game at 760×312 and 360×760. The short landscape view contained all six hand cards; the action row occupied y=260–312 inside the 312px viewport. Rotation preserved the visible table and hand. The review also inspected the UI implementer's settled portrait/landscape Lodge, chat and hand-count captures at 760×360 and 760×312.

Representative evidence lives under `artifacts/ui-review/`. Independent captures are `.cache/qa/critique-portrait-360x760.png` and `.cache/qa/critique-landscape-760x312.png`; the latter records the label-spacing issue identified below before its correction.

This was an independent visual review using Impeccable design criteria. It was not a full dual-agent Impeccable detector audit. Browser evidence was inspected directly; physical Android keyboard, TalkBack, enlarged system fonts and touch ergonomics remain device checks.

## What works

- The wood grain, shaped cribbage board, green felt, brass controls and serif typography create a specific traditional card-room identity. The board is prominent and the orientation change has a meaningful layout, rather than scaling a portrait screen down.
- The hand is legible and the main action remains reachable in both orientations. The landscape count panel uses two columns well: cards and Continue on the left, explicit scoring breakdown on the right.
- Chat has a visible text composer, clear local-demo wording and readable message groups. Lodge offers an immediate bot game and table creation without a setup detour.

## Corrections raised during review

1. **Profile avatar collapsed inside its button.** The avatar span lacked a display mode that honored its dimensions. The UI implementer added explicit sizing behavior.
2. **Inactive navigation and small metadata were too dim.** Navigation labels were increased to 10px; inactive navigation, functional labels and placeholders received higher contrast while retaining the supplied palette.
3. **Starter and Crib labels collided in short landscape.** Their columns now reserve 52px independently of the smaller card widths, with the adjacent play-area calculation updated. This final source correction follows the independent capture; final APK synchronization and device evidence are recorded separately.

The prior landscape rail positioning defect was resolved by the implementer before the independent production check. Cards and controls were visible in the independent 760×312 capture.

## Remaining work toward 9.9

- **P2 — small supporting type:** some 8–10px uppercase metadata remains difficult for older eyes. A future accessibility pass should increase supporting text, verify large-font behavior, and test physical touch use on the S10e. Keep the generous main controls while adjusting the surrounding layout.
- **P3 — court-card artwork:** the crown-and-letter court cards are recognizable and consistent with the export, but do not yet have the richness of realistic illustrated playing cards. Dedicated court artwork is the clearest visual upgrade toward the user's realism target.
- **P3 — compact board detail:** the wooden board reads convincingly as a physical object, but hole labels are too fine to serve as the primary score reading at small sizes. The larger numeric scores correctly carry that role; a future board-inspection affordance could expose detail without crowding play.

No further blocking portrait or landscape defect was found in the inspected production views. Full-game, persistence, APK installation and native behavior results belong to the engineering validation report and are not inferred from these screenshots.

Questions skipped: this is a delegated implementation review; the implementation lead is already applying the concrete corrections within the authorized POC scope.
