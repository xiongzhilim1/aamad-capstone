# Avatar gallery prompts (PRD v1.3, FR-035, MD-033, MN-025)

Illustrated avatars, for the operator to run in Higgsfield. They replace the photorealistic portraits considered earlier on 2026-11-29. The picker says they are AI-generated illustrations.

**Status 2026-11-29:** made so far: 01 to 10, 15, 21 to 24 (15 images); enough for the demo, and avatars may repeat. Before use in slice 3: crop 03, 04, 05, 07, 08, 09, 10, 21 and 23 tighter; 24 is hard to read when small. The originals (about 31 MB) are kept out of git; ship small WebP copies.

## Settings

- Square (1:1), 1024 px or larger. Text-to-image. One model for all 24.
- Generate 01 first. Once you like it, you may use that image as a **style** reference for the rest. Use no photos of people and name no person, artist, studio or existing character.

## Prompt = style block + one subject line

### Style block for 01 to 20 (people)

> Flat illustrated avatar of an invented character, modern editorial vector style, head and shoulders, centred, facing forward, friendly relaxed expression. Simple rounded shapes, clean edges, minimal shading, small dot eyes, subtle paper grain. Limited palette of forest green #24402F, cream #F4EDDC, burnt orange #C2410C, ochre #E9C46A and natural skin and hair tones. Plain single-colour background filling the square, face kept inside the middle two thirds so it crops to a circle. Not photorealistic, not 3D, no text, no logo, no watermark, no border, no religious symbols, no uniform, no hands, no other people.

| File | Subject line |
|------|--------------|
| avatar-01 | Black shoulder-length hair, light skin, cream jumper, forest green background |
| avatar-02 | Short black hair, round glasses, light tan skin, green overshirt, ochre background |
| avatar-03 | Dark bob with fringe, medium skin, burnt orange blouse, cream background |
| avatar-04 | Grey side-parted hair, light skin, cream open-collar shirt, forest green background |
| avatar-05 | Silver cropped hair, light tan skin, ochre cardigan, burnt orange background |
| avatar-06 | Chin-length hair tucked behind ears, medium skin, cream T-shirt and green jacket, ochre background |
| avatar-07 | Long dark wavy hair, brown skin, burnt orange shirt, cream background |
| avatar-08 | Short dark hair and trimmed beard, brown skin, cream crew-neck, forest green background |
| avatar-09 | Dark hair tied back with grey streaks, brown skin, green blouse, ochre background |
| avatar-10 | High bun, deep brown skin, ochre top, forest green background |
| avatar-11 | Natural short curls, deep brown skin, cream blouse, burnt orange background |
| avatar-12 | Shaved head, glasses, deep brown skin, green polo neck, cream background |
| avatar-13 | Long braids, dark brown skin, burnt orange jacket, ochre background |
| avatar-14 | Auburn wavy hair, freckles, fair skin, green shirt, cream background |
| avatar-15 | Salt-and-pepper beard, short hair, fair skin, ochre jumper, forest green background |
| avatar-16 | Grey wavy hair, reading glasses, fair skin, burnt orange jacket, cream background |
| avatar-17 | Dark curly hair and short beard, olive skin, cream shirt, burnt orange background |
| avatar-18 | Dark low bun, hoop earrings, olive skin, ochre jumper, forest green background |
| avatar-19 | Short textured hair, androgynous, medium skin, cream overshirt, burnt orange background |
| avatar-20 | Bald with white moustache, light tan skin, green cardigan, ochre background |

### Style block for 21 to 24 (no face)

> Flat modern editorial vector illustration, simple rounded shapes, clean edges, subtle paper grain, single centred subject inside the middle two thirds so it crops to a circle. Limited palette of forest green #24402F, cream #F4EDDC, burnt orange #C2410C and ochre #E9C46A. Plain single-colour background. Not photorealistic, not 3D, no people, no text, no logo, no watermark, no religious symbols.

| File | Subject line |
|------|--------------|
| avatar-21 | A potted plant with three leaves, cream background |
| avatar-22 | A coffee cup with a curl of steam, forest green background |
| avatar-23 | Rolling hills under a round sun, ochre background |
| avatar-24 | A folded paper boat on calm water, burnt orange background |

## Check each image before use (operator)

- Reads clearly when cropped to a circle at 40 px.
- No text, logo, watermark, religious symbol, second person or resemblance to a known character or person.
- Save as `avatar-01.png` to `avatar-24.png` in this folder.
- Confirm that your Higgsfield plan's terms allow use in a public web app. This was not checked here.

Subject lines are for variety only. They are never stored with the image, shown in the app, or used to assign one; the alt text is neutral ("Avatar 7, illustrated").
