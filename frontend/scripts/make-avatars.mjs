/**
 * Makes the small avatar copies the app ships (ux.md §12.8) from the originals, which stay out of git:
 *   node scripts/make-avatars.mjs
 * Crops are fractions of the square original: left, top, side. 192 px is twice the largest use (96 px).
 * The re-encode drops all metadata. sharp comes with Next.js.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const FROM = join(import.meta.dirname, "../../project-context/design-references/avatars");
const TO = join(import.meta.dirname, "../public/avatars");
const CROPS = {
  "01": [0.077, 0.058, 0.846], "02": [0, 0, 1], "03": [0.169, 0.181, 0.654], "04": [0.146, 0.146, 0.704],
  "05": [0.146, 0.146, 0.707], "06": [0, 0, 1], "07": [0.104, 0.089, 0.8], "08": [0.108, 0.089, 0.784],
  "09": [0.18, 0.157, 0.64], "10": [0.069, 0.069, 0.861], "15": [0.085, 0.078, 0.831], "21": [0.154, 0.158, 0.692],
  "22": [0.129, 0.137, 0.742], "23": [0.285, 0.285, 0.43], "24": [0.3, 0.335, 0.38],
};

mkdirSync(TO, { recursive: true });
for (const [n, [left, top, side]] of Object.entries(CROPS)) {
  const image = sharp(join(FROM, `avatar-${n}.png`));
  const { width } = await image.metadata();
  const px = (f) => Math.round(f * width);
  const out = await image
    .extract({ left: px(left), top: px(top), width: px(side), height: px(side) })
    .resize(192, 192).webp({ quality: 82 }).toFile(join(TO, `${n}.webp`));
  console.log(n, out.size);
}
