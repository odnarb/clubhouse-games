# Table 121 base themes

Midnight Marquetry, Prairie Card Room and Celadon & Honey form the current design set. Each includes portrait and landscape gameplay, both orientations of table discovery, and an original reversible card back.

![Comparison of the three base themes](comparison.jpg)

| Theme | Room, board and deck | Interface |
| --- | --- | --- |
| Midnight Marquetry | A blue-hour observation carriage with opal lamps, ribbon mahogany and stepped old-gold inlay. A hemp-leaf lattice sits inside the card-back border. | Blue-black baize `#192D34`, mahogany `#75492D`, old gold `#C7A467`. Cinzel lettering and a brass action plate echo carriage signage. |
| Prairie Card Room | A lamplit American clubhouse with horizontal beams and a brick hearth. A pale maple board complements a green deck with a large cinnabar quilt diamond. | Evergreen baize `#183B2F`, honey maple `#D1A76A`, cinnabar `#B33C2F`. Cormorant Garamond headings and a dark red action give the room a warm, quiet surface. |
| Celadon & Honey | A daylight pavilion looks through a wooden lattice into a garden. Two opposed botanical sprigs give the deck a clear silhouette at small sizes. | Celadon baize `#C9D7C6`, honey wood `#9D6036`, dark green ink `#23382F`. Instrument Serif titles, a deep-green action and shaded card edges separate the hand from the light cloth. |

All three show the same pegging turn. You have 42 points after 39, Rosa has 38 after 36, and the count is seven. The three of diamonds is raised from the hand, edged in brass and named on the play action. Both players use a traditional two-pass board with 30 holes out and 30 back. In portrait it sits beneath the scores. In landscape it stands upright in a score rail beside the playing area.

Table discovery shows two joinable demo tables and one game to watch. The twelve screens use 390 × 844 and 844 × 390 frames at 2× pixel density. The frames were also checked at 360 × 740 and 740 × 360. An independent visual review led to a paper-tone correction on the king of hearts.

## Files

- [Six-page design folio](../../artifacts/base-themes/Table-121-Base-Themes.pdf)
- [Complete static image set](../../artifacts/base-themes/Table-121-Base-Theme-Designs.zip)
- [Pattern and material research](../research/patterns/README.md)
- [Room illustration prompts](media/sources.md)

The design frames use the app’s existing card faces. To reproduce the deliverables, run `node design/base-themes/capture.mjs` with Playwright and Chromium available, then `node design/base-themes/proof.mjs`. Capture accepts `TABLE121_DESIGN_PLAYWRIGHT` and `TABLE121_DESIGN_CHROMIUM` for installations outside the project.
