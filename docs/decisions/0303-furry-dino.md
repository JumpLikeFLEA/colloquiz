# 0303 — The dinosaur becomes the owner's furry one

## Context

The owner sent new art (2026-12-09): `dino-blah`, `dino-closed-mouth` and `dino-open-mouth`, first
as PNG, then as SVG. The first two are for the decorative section (the hero comic), the third for
the game (`/dino`) and the carousel (the talking dino in the courses block). It replaces the
outlined dinosaurs of 0165, 0277 and 0278.

## Owner's calls (2026-12-09, asked in the session)

1. The "blah" bubbles are redrawn as live text ("blah" / "бла"). Inside the image the words would be
   about 4 px tall in a phone's comic cell.
2. The site icon (tab and iOS home screen) changes to the new head as well.
3. The talking dino keeps its animation.

## Decisions

1. **Images, not inline SVG.** Each SVG holds 3,900 fur strokes: without its embedded signature
   metadata it is about 404 KB, 82 KB gzipped (measured with Node's `gzipSync`).
   `scripts/build-dino-art.mjs` renders them to WebP in `public/images/dino/`, 4 to 28 KB each
   (its printed output). `/public` is in `.gitignore`, so a rebuilt or new file needs `git add -f`.
2. **Layers for what moves.** `DinoTalker` stacks three images of one size (tail, spikes, body) with
   live SVG for the eye, the spike flash and the sweat drop, in the art's own coordinates. The tail is
   cut at x = 236 and runs on 40 units under the body low down, so a wag opens no gap.
3. **The gaze is the glints.** The new eye is all black, so there is no pupil to shift: the white
   glints turn toward the pointer.
4. **One open-mouth image.** `dino-blah.svg` without its bubbles is the same figure as
   `dino-open-mouth.svg` with the fur strokes scattered differently, so the comic uses `open.webp`.
5. **The game's rules don't change.** The dinosaur is drawn 110 x 91 on the same 110 x 66 box; the
   hit box stays the engine's.
6. **Dark mode:** a 1 px light `drop-shadow` round the figure (`.dark .dino-art`), because the shoes
   are black. The fur keeps its colours in both themes.
7. The icon is a vector simplification for Satori: the owner's outline, a few thicker fur strokes, a
   larger eye and teeth. Its colours are literals in `lib/site.ts`, the existing exemption.
8. `--comic-dino-big`, `--comic-dino-small` and `--comic-drop` had no use left and are removed.

## Changed the same day (owner)

- **The icon is 1.6 times smaller.** The owner asked for 1.5 to 2 times. The crop is 340 units wide
  instead of 212, so the head has yellow around it and the shoulders and two more spikes show. The
  eye is drawn larger still, so it holds at 16 px.
- **The hero comic's sizes carry the joke, and its drawings have no words.** People overestimate how
  well they speak. The upper dinosaur is taller than its caption "English in my head" (96% of the
  cell's width, was 64%); the lower one stays below its caption "English I speak" (32%, was 78%).
  The "blah" and "uhh... um" bubbles are gone, which reverses the owner's call 1 above. The
  crossed-out "uhh... um" beside the talking dino in the courses block stays; its string moved from
  `comic` to `stage` in `landingCopy.ts`.

## Revisit when

The owner changes the art (rerun the script; it stops if a layer is missing), or the hit box feels
unfair against the taller figure.
