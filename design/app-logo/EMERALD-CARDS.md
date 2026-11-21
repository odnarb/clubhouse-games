# Emerald and cards — refined icon

Created 20 November 2026 using the built-in image-generation tool, refining the user-supplied emerald/brass emblem with the original walnut icon as a card-placement reference.

Final asset: `table121-emerald-cards-v3.png`. The initial refinement `table121-emerald-cards-v2.png`, supplied source and previous icon remain preserved.

Changes: removed the outer rounded-square frame, continued emerald felt to the image edges, added two ivory playing-card corners with heart/spade suits behind the brass oval, and moved the combined silhouette inward. Ivory 121, brass TABLE lettering, cribbage track and red/navy pegs remain the identity.

`icon-refinement.html` compares the supplied emblem with this refinement. The refined launcher previews use an 18% foreground inset equivalent (96% bitmap width relative to a 72-unit viewport in a 108-unit adaptive layer). The original supplied emblem is shown with the previous 15% setting (105%). This is an intentional sizing refinement. CSS masks are illustrative and not device screenshots. Full-size artwork is shown at equal size.

Adopted in Android version 0.2.1-mvp (code 3) with the 18% native inset. Both launcher variants and Android 12 splash use this resource. The new APK was installed as an update on the S10e, its icon was inspected in Samsung's App info screen, and the app launched successfully. See [ANDROID.md](../../ANDROID.md) for build and device evidence.

## Visual verification

The comparison rendered with all eight images loaded, at 1200 x 960, including round and 64/48 CSS-pixel launcher previews. An independent critique scored v2 at 8.8/10 and recommended larger numerals; the targeted v3 edit received 9.0/10 after review of the final board. The complete oval and cards remain visible in the round preview. TABLE lettering, peg details and individual holes become texture at small sizes; 121 carries recognition. These checks establish preview quality, not on-device verification.

## Initial refinement prompt

Use case: compositing / precise-object-edit.
Asset type: one polished square Android app icon artwork for Table 121, 1024 x 1024. This is a refinement of image 1, not a new branding direction.

Input images:
1. EDIT TARGET: the emerald-and-brass TABLE 121 emblem. Preserve its identity, ivory beveled serif 121, smaller brass TABLE above, deep emerald felt, oval brushed brass cribbage track with dark holes, and its two gold pegs with red and navy heads.
2. SUPPORTING REFERENCE ONLY: the current walnut icon. Borrow only the two realistic cream playing cards peeking from behind the upper-right of the board. Do not bring over the walnut board or its numeral style.

Requested edits:
- Remove the entire outer rounded-square gold frame and its glossy raised tile edge. Continue subtle dark emerald felt seamlessly to all four edges; no baked-in app-tile shape.
- Keep the oval brass cribbage track as the sole enclosure.
- Add exactly two small realistic ivory playing cards tucked BEHIND the upper-right of the oval emblem, gently fanned like image 2. One red heart and one black spade, with believable card-stock edges and softly rounded corners. Their exposed corners identify this as a card game; they must remain subordinate to the large 121 and must not cover TABLE.
- Recompose the complete emblem INCLUDING cards with generous safe space for round Android launcher masks. Center the combined silhouette optically. Keep every meaningful element inside a central circle approximately 80% of the image diameter; about 14% clear green margin at top and bottom and generous green at the corners. Keep the emblem as large as these constraints permit, without any frame or card touching the image edge.

Visual invariants:
Retain the supplied emblem's rich emerald/brass/ivory palette, highly readable 121, upscale Traditional Clubhouse / Classic Card Room character, tactile brushed metal, restrained realistic highlights, soft directional lighting and depth. The main oval and numeral artwork should look like the same recognizable emblem, simply adapted. TABLE and 121 must be correctly spelled, no other branding. Crisp silhouette and readable at 48px. Full-bleed opaque emerald background.
Output: ONE standalone square icon image, no comparison board, no phone mockup, no captions, no additional text outside the emblem, no outer square border, no watermark.

## Targeted correction prompt

Use case: precise-object-edit.
Edit this existing Table 121 app-icon image with ONE targeted adjustment: enlarge the complete ivory "121" numeral group by approximately 8 percent within its current emerald oval, scaling about the center of the group. Preserve its exact serif shapes, warm ivory faces, thin gold bevels, positions relative to each other, and lighting. Keep visible emerald clearance between the numerals and the brass track, TABLE above, and the pegs below.
Everything else must stay unchanged: outer silhouette and oval size/position, the two ivory heart/spade cards behind the upper-right, their sizes and orientation, TABLE lettering, brass track and holes, red/navy peg tops, emerald felt background, safe margins, square image dimensions, materials and camera. Do not zoom or crop the overall image. Do not reintroduce an outer rounded-square frame. Only the numeral group becomes modestly larger, improving small-size legibility. Output one standalone opaque square icon, no presentation or labels.
