# Cover prompts for events and circles (PRD v1.3 slice 3, FR-034, MD-032, MN-008, MN-022)

For the operator to run in Higgsfield, in the same style as the avatars (`../avatars/prompts.md`). Covers show objects and places only: no people, so no one can be mistaken for a real person.

## Settings

- 16:9, 2048 × 1152 or larger. Text-to-image. One model for all of them.
- Make `circle-table` first. Once you like it, you may use it as a **style** reference for the rest. Use no photos, and name no person, artist, studio, brand or existing character.
- The app crops the same image to a square, to 16:9 and to a wide strip, so the subject stays in the middle and the edges stay plain.

## Prompt = style block + one subject line

### Style block

> Flat modern editorial vector illustration, wide 16:9 scene, simple rounded shapes, clean edges, minimal shading, subtle paper grain. Limited palette of forest green #24402F, cream #F4EDDC, burnt orange #C2410C and ochre #E9C46A. One clear subject in the centre, inside the middle third of the width and the middle half of the height, with calm plain background to every edge so it can be cropped to a square or a wide strip. Not photorealistic, not 3D. No people, no faces, no hands, no text, no letters, no numbers, no logo, no watermark, no border, no flags, no religious symbols.

### Circles

| File | Subject line |
|------|--------------|
| circle-table | A round wooden table seen from slightly above, with four different cups and an open notebook, cream background |
| circle-faith | A lantern glowing on a windowsill with rolling hills beyond at dawn, forest green background |
| circle-community | Woven baskets and tropical leaves around a shared bowl of fruit, ochre background |

### Events

| File | Subject line |
|------|--------------|
| event-coffee | Two coffee cups with curls of steam beside a small potted plant on a cafe table, morning light, burnt orange background |
| event-pricing | A balance scale with a loaf of bread on one side and round coins on the other, cream background |
| event-evening | A doorway with warm light spilling out onto steps at dusk, forest green background |
| event-export | A small cargo boat carrying stacked parcels on calm water under a round sun, ochre background |

### Spares

| File | Subject line |
|------|--------------|
| spare-1 | Stepping stones crossing a calm stream between two green banks, cream background |
| spare-2 | A row of small shop fronts with striped awnings, burnt orange background |
| spare-3 | Three chairs in a half circle around a tall plant, forest green background |

## Check each image before use (operator)

- The subject still reads when cropped to a centre square at 80 px.
- No text, letters, people, logo, flag, watermark or religious symbol, and nothing that looks like a known work.
- Save as `circle-table.png` and so on in this folder. Keep the originals out of git; the app will ship small WebP copies.
