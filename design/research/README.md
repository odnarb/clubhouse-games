# Table 121 materials and theme atlas

The two [classic table studies](../classic-tables/) establish the current comparison. The six sets below explore how far the game can move from burgundy and forest green while retaining a wooden cribbage board, familiar cards and an unmistakable selected move.

## Design references

The [cultural pattern studies](patterns/README.md) add object-level research on ornament, wood joints, textiles and architectural borders. The [visual pattern library](patterns/pattern-library.html) shows twelve original adaptations at two scales beside the same five-hole counting block.

- [Mobile gameplay and board motion](gameplay-and-board-motion.md) follows two connected players and a bot-table spectator, measures common pegging counts, and documents the rear peg's path around a bend.
- [Cribbage board construction](cribbage-boards.md) records physical routes, hole groups, front and rear pegs, photographed examples and the checks for a board that can actually be scored.
- [Classic card rooms and railcar interiors](classic-card-room-materials.md) covers real seating, woodwork, card-table cloth and where each material belongs in the phone composition.
- [Russian and European accents](russian-and-european-accents.md) examines figured birch, Khokhloma brushwork, punched Viennese metal and Swedish upholstery.
- [East Asian materials](east-asian-materials.md) examines Edo lacquer, Joseon shell inlay, huanghuali furniture, Longquan celadon and a Chinese bowl with an English metal mount.
- [Theme colors, placements and object links](theme-atlas/themes.json) are the source for the portable visual atlas. [The exporter](theme-atlas/export.mjs) builds it with the wood and cloth samples embedded.

## Six starting sets

These are new digital palettes. A wood token is a base tone for interface components. Real wood and the illustrative veneer samples span several tones. Each ink/cloth ratio is calculated from the two flat sRGB values using relative luminance. Shadows, grain and reflections need their own rendered checks.

| Theme | Playing cloth | Board wood | Trim | Score ink | Accent | Ink on cloth |
| --- | --- | --- | --- | --- | --- | --- |
| Fireweed & Birch | Garnet `#462225` | Honey birch `#D1A76A` | Gold `#CBA351` | Cream `#F9EFD9` | Cinnabar `#B33C2F` | 12.12:1 |
| Winter Birch | Warm linen `#E2DFCB` | Figured birch `#C9A56F` | Pewter `#737873` | Ink black `#242B2B` | Forest `#2B5549` | 10.75:1 |
| Midnight Marquetry | Blue-black `#192D34` | Mahogany `#75492D` | Old gold `#C7A467` | Ivory `#F6EDD8` | Petrol `#49726A` | 12.29:1 |
| Shell & Claret | Claret plum `#3A2437` | Smoked pear `#795448` | Pearl `#AECFCC` | Rose ivory `#F9EEF3` | Wine `#A45362` | 12.47:1 |
| Celadon & Honey | Pale celadon `#C9D7C6` | Golden rosewood tone `#9D6036` | Bronze `#6C523D` | Deep green `#23382F` | Sage `#4E7565` | 8.35:1 |
| Cobalt & Pear | Cobalt `#243D60` | Blush pear `#BD8866` | Muted gilt `#CEC0A2` | Paper `#F7F1E6` | Powder blue `#A4C4DD` | 9.77:1 |

## Three studies that change a design decision

**Dark versus daylight cloth.** Winter Birch and Celadon & Honey use dark score ink. Ivory playing cards therefore need another edge to lift them from the cloth. Midnight Marquetry keeps the cards as the lightest object on screen. Compare these at the same hand and score before choosing a default. A high score-text contrast ratio alone says little about the card silhouettes.

**Figured wood versus a countable route.** Birch supplies small dark flecks that can look surprisingly like empty peg holes. Huanghuali-inspired grain supplies longer lines that can cut across a row. On either board, reserve the strongest figure for the body, and set each group of five on a quieter insert. The tartanware board is a physical precedent for doing this. [Cooper Hewitt object](https://www.si.edu/object/cribbage-board%3Achndm_1990-153-3)

**Permanent metal versus the hint highlight.** The brass plates in Observation Car revealed a problem with gold peg heads on pale metal. The revised head has a wider silhouette and a dark bronze rim. Use that same contrast test with pearlescent trim. Keep the instructional halo around the card or action, with the rest of the screen dimmed, so it can still be picked out among permanent metal accents.

## Which full-screen studies to try next

Start with **Midnight Marquetry** to see whether the favored Railcar look carries into a cooler evening palette. Pair it with **Celadon & Honey** to test the larger decision of playing on a light field. Use the same hand, count, board route and score for both. A separate comparison between **Fireweed & Birch** and **Shell & Claret** would isolate the choice between warm painted ornament and cool reflective inlay.

For long-session testing, photograph the phone at reading distance under daylight and warm lamplight, with brightness fixed. Check the difference between the two peg heads, the red suit against its surrounding cloth, the unselected card edges, and the hint halo. Check at 360 × 740 and 740 × 360 so a successful room-scale material also earns its place at phone scale.
