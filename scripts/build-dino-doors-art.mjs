// Builds Dino Doors' three dino poses (docs/decisions/0357) from the owner's 1200x800 WebP files
// in docs/design/dino-doors/ into public/images/dino/doors/, at 720x480: the widest drawn dino is
// about 336 CSS px (30% of a 1024px scene's 992px, rounded up), doubled for a retina screen.
// Same aspect ratio, so the jetpack nozzle stays at 33.6% / 36.8% of the frame and the trail,
// which the player positions in percent, still starts at it.
//
// The output is committed; run this again only when the owner's images change:
//   node scripts/build-dino-doors-art.mjs

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const src = join(root, "docs", "design", "dino-doors");
const out = join(root, "public", "images", "dino", "doors");
mkdirSync(out, { recursive: true });

const WIDTH = 720;
const HEIGHT = 480;

for (const pose of ["fly", "happy", "oops"]) {
  const info = await sharp(join(src, `${pose}.webp`))
    .resize(WIDTH, HEIGHT, { fit: "fill" })
    .webp({ quality: 72, alphaQuality: 80, effort: 6 })
    .toFile(join(out, `${pose}.webp`));
  console.log(`${pose}.webp: ${info.width}x${info.height}, ${info.size} B`);
}
