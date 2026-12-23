// Builds the furry dinosaur's web images (docs/decisions/0303) from the owner's SVGs in
// docs/design/alina-cher/ into public/images/dino/. The SVGs hold ~3,900 fur strokes each (about
// 80 KB gzipped), too heavy to inline, so the still art is WebP and only the parts that move on
// their own are separate:
//
//   open.webp    the whole dinosaur, mouth open (hero comic, /dino)
//   closed.webp  the whole dinosaur, mouth closed, with its ground shadow (hero comic)
//   tail.webp, spikes.webp, body.webp   the open-mouth one in three layers of one size, drawn in
//                that order by DinoTalker, which adds the eye and the spike flash as live SVG
//   logo.webp, logo-spikes.webp   the open-mouth one at the Floyd logo's size, and its seven spikes
//                alone in the marker yellow (--highlight's value), stripes kept, which FloydLogo
//                fades in over it on hover (VIS-012, option 7b)
//
// The output is committed; run this again only when the owner's SVGs change:
//   node scripts/build-dino-art.mjs

import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const out = join(root, "public", "images", "dino");
mkdirSync(out, { recursive: true });

/** The crop in the art's own coordinates: the open-mouth one is `DINO_VIEW` in DinoTalker.tsx. */
const OPEN = { x: 66, y: 84, w: 530, h: 440, width: 480 };
const CLOSED = { x: 66, y: 84, w: 530, h: 460, width: 480 };
/** The tail is the fur left of this line; its layer runs on under the body so a wag opens no gap. */
const TAIL_CUT = 236;
const TAIL_UNDERLAP = 40;
/** Above this height the body's own back starts at the cut, so nothing is laid under it there. */
const UNDERLAP_TOP = 340;
/** Spikes 0 and 1 stand on the tail and wag with it. */
const TAIL_SPIKES = 2;

function load(name) {
  const svg = readFileSync(join(root, "docs", "design", "alina-cher", name), "utf8").replace(/<metadata>[\s\S]*?<\/metadata>/, "");
  const defs = svg.match(/<defs>([\s\S]*?)<\/defs>/)[1];
  // The outer group only shifts the whole drawing; dropping its transform leaves all files in one space.
  const inner = svg.slice(svg.indexOf("</defs>") + 7, svg.lastIndexOf("</svg>")).replace(/^<g transform="[^"]*">/, "").replace(/<\/g>\s*$/, "");
  return { defs, inner };
}

/** The logo's dinosaur: the open-mouth crop, at three times its largest CSS width (62 px, 0352). */
const LOGO = { ...OPEN, width: 186 };
/** --highlight in app/globals.css: the marker yellow the spikes turn on hover, as the art's colour. */
const SPIKE_YELLOW = "#ffe55c";

async function render(file, view, defs, content) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.x} ${view.y} ${view.w} ${view.h}" width="${view.width}" height="${Math.round((view.width * view.h) / view.w)}"><defs>${defs}</defs>${content}</svg>`;
  const info = await sharp(Buffer.from(svg), { density: 216 }).resize(view.width).webp({ quality: 62, alphaQuality: 80, effort: 6 }).toFile(join(out, file));
  console.log(`${file}: ${info.width}x${info.height}, ${info.size} B`);
}

const open = load("dino-open-mouth.svg");
const closed = load("dino-closed-mouth.svg");
await render("open.webp", OPEN, open.defs, open.inner);
await render("closed.webp", CLOSED, closed.defs, closed.inner);

// The layers. Each piece must be found: a changed SVG should fail here, not ship half a dinosaur.
const must = (value, what) => {
  if (!value || value.length === 0) throw new Error(`build-dino-art: ${what} not found in dino-open-mouth.svg`);
  return value;
};
const spikes = must(open.inner.match(/<g clip-path="url\(#sp\d\)">[\s\S]*?<\/g><\/g>/g), "spikes");
const furStart = must(open.inner.match(/<g fill="none" stroke-linecap="round">/), "fur").index;
const furEnd = open.inner.indexOf("</g>", furStart);
const fur = must(open.inner.slice(furStart, furEnd).match(/<path d="M[^>]*\/>/g), "fur strokes");
const bodyFill = must(open.inner.slice(0, furStart).match(/<path d="[^"]*" fill="#8575cd"\/>/), "body fill")[0];
const tongue = must(open.inner.slice(0, furStart).match(/<path d="[^"]*" fill="#e9839f"\/>/), "tongue")[0];
// Shoes, arms, nostril and teeth, without the eye: DinoTalker draws that one.
const eye = /<circle cx="(502|507|497)"[^>]*\/>\s*/g;
const front = open.inner.slice(furEnd + 4);
if (must(front.match(eye), "eye").length !== 3) throw new Error("build-dino-art: expected the eye's three circles");

const startX = (stroke) => Number(stroke.match(/d="M([\d.]+)/)[1]);
const startY = (stroke) => Number(stroke.match(/d="M[\d.]+ ([\d.]+)/)[1]);
const group = (strokes) => `<g fill="none" stroke-linecap="round">${strokes.join("")}</g>`;
const defs =
  open.defs +
  `<clipPath id="tail"><path d="M0 0 H${TAIL_CUT} V${UNDERLAP_TOP} H${TAIL_CUT + TAIL_UNDERLAP} V700 H0 Z"/></clipPath>` +
  `<clipPath id="trunk"><rect x="${TAIL_CUT}" y="0" width="700" height="700"/></clipPath>`;
const onTail = (s) => startX(s) < TAIL_CUT || (startX(s) < TAIL_CUT + TAIL_UNDERLAP && startY(s) > UNDERLAP_TOP);

await render("tail.webp", OPEN, defs, spikes.slice(0, TAIL_SPIKES).join("") + `<g clip-path="url(#tail)">${bodyFill}</g>` + group(fur.filter(onTail)));
await render("spikes.webp", OPEN, defs, spikes.slice(TAIL_SPIKES).join(""));
await render("body.webp", OPEN, defs, tongue + `<g clip-path="url(#trunk)">${bodyFill}</g>` + group(fur.filter((s) => startX(s) >= TAIL_CUT)) + front.replace(eye, ""));

// The Floyd logo (VIS-012). The yellow spikes are all seven, tail ones included, as in the
// owner's pick; their stripes stay the art's violet.
await render("logo.webp", LOGO, open.defs, open.inner);
const spikeFill = /fill="#b3a8ee"/g;
if (spikes.join("").match(spikeFill)?.length !== spikes.length) throw new Error("build-dino-art: expected one #b3a8ee fill per spike");
await render("logo-spikes.webp", LOGO, open.defs, spikes.map((s) => s.replace(spikeFill, `fill="${SPIKE_YELLOW}"`)).join(""));
