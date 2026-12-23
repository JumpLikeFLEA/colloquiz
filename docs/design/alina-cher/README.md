# Alina Cher design assets (owner-supplied)

Source files for the redesign in docs/decisions/0156. They are stored verbatim
as the owner sent them, and nothing in the app serves them from here. The card
that uses an asset decides how it reaches the page.

| File | Received | Used by | What it is |
|---|---|---|---|
| `dino-big.svg` | 2026-10-17 | SHELL-027 | Comic panel, top left: "English in my head" / "английский в моей голове". A big dinosaur roaring, with violet sound lines. |
| `dino-small.svg` | 2026-10-17 | SHELL-027 | Comic panel, bottom left: "English I speak" / "английский, когда говорю". A small dinosaur with a sweat drop. The "uhh… um" / "ээ...мм" speech bubble is not in the file. |
| `alina-photo.png` | 2026-10-17 | SHELL-027 | Alina's photo for the hero bio block. Portrait, 1080 × 1920 PNG, 1.65 MB, kept as the original. The design shows it as a circle. SHELL-027 crops it to the face and serves a small square copy from `public/images/` through next/image; this original is never served. |
| `owner-landing-hero-{ru,en}.png` | 2026-10-17 | SHELL-031 | The owner's own mockups of the landing hero, RU (1274 × 794) and EN (1280 × 798), as sent. The source of the hero wording. "Обо мне" / "About me" and "Отзывы учеников" / "Student reviews" in them stay out (0156 Decision 14); the Day 1 / Day 7 card is SHELL-030. |
| `picker-hero-{ru,en}-{360,1440}-{light,dark}.png` (8 files) | 2026-10-17 | SHELL-026, SHELL-027 | Renders of the hero preview in the owner's VIS-003 picker (https://claude.ai/artifact/4W1URX12TKGJhyiAQMEovZ) with the picked values (docs/decisions/0162), made by Claude with Playwright at 2x. They are NOT the owner's mockups: the headline is Unbounded 800, which the owner knows differs from the mockup's face. The hero mockups arrived later as `owner-landing-hero-*.png`. |
| `Main.dc.html` | 2026-12-01 | docs/decisions/0277 (step 5, step 6) | The owner's prototype of the landing's courses block: phrase chips, the small dinosaur saying a phrase in a bubble, "этому научит курс →" and the course card, plus the rotation, the spike flash, the sweat drop, the blinking eye that follows the pointer, the wagging tail and the triple-tap "секретная игра" pill. A design-tool export (it loads a `support.js` that is not here), so it does not run from the repo. Its dinosaur paths are `app/(english)/DinoTalker.tsx`, with tokens for its colours; its per-course card colours and icons are not used (0277 Decision 1). |
| `Game.dc.html` | 2026-12-01 | docs/decisions/0277 (step 7), 0278 | The owner's prototype of the secret runner game at `/dino`: a DOM runner (positioned spans, not a canvas), the dino jumping hesitations and pauses and collecting phrases, the start and end cards and a per-device best. A design-tool export, so it does not run from the repo. Its numbers are `lib/dinoGame/engine.ts`, its big dinosaur `app/(english)/dino/RunnerDino.tsx` with tokens for its colours. |
| `dino-open-mouth.svg`, `dino-closed-mouth.svg`, `dino-blah.svg` | 2026-12-09 | docs/decisions/0303, 0352 | The furry dinosaur that replaced every outlined one in the app. `scripts/build-dino-art.mjs` builds `public/images/dino/` from the first two, the Floyd logo's `logo.webp` and `logo-spikes.webp` included (VIS-012); `dino-blah.svg` is the source of the bubbles' layout, redrawn as live text in `ComicPanel.tsx`. |

Colours hardcoded in `dino-big.svg` and `dino-small.svg`, as sent (the owner's design values):

| Hex | Role in the art |
|---|---|
| `#1E1A3A` | ink (outlines, eye) |
| `#5B3FD9` | violet (sound lines, drop) |
| `#E4DEF9` | big dinosaur's fill |
| `#F3F0FC` | small dinosaur's fill |
| `#DCD5F7` | drop's fill |

They are inputs for VIS-003 and SHELL-026, which define the violet and ink
tokens. The hex-literal guard (`scripts/check-hex-literals.mjs`) covers `app/`
and `lib/`. If SHELL-027 inlines these drawings as components, the colours
become tokens (or `currentColor`) rather than being copied in as literals.

Still to come from the owner:
- The Day 1 / Day 7 audio clips (SHELL-030, in Hold until they arrive).
