# Dino Doors design assets (owner-supplied)

The owner's prototype of the Quiz's fourth mode (docs/decisions/0357), stored verbatim as sent
on 2026-12-24, copied here from a session scratchpad that can be cleared. Nothing in the app
serves these files.

| File | What it is |
|---|---|
| `index.html` | The playable prototype: the night scene, the two doors, the cloud, the dino's positions per phase (`WIDE`/`NARROW`), the trail (`wave()`), the badge paths, the end art and the timeline. Its hex values, its Google Fonts link and its "How the game works" section are not used by the app: the colours are tokens in `app/globals.css` ("Dino Doors" block), the fonts are the English surface's own. |
| `fly.webp`, `happy.webp`, `oops.webp` | The dino's three poses, 1200 x 800, transparent. The jetpack nozzle is at 33.6% from the left and 36.8% from the top in all three, which is where the trail starts. `scripts/build-dino-doors-art.mjs` builds `public/images/dino/doors/` from them. |
