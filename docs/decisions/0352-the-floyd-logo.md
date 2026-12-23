# 0352 — VIS-012: the Floyd logo in every English header

2026-12-23, VIS-012 (#442). Builds on 0351 (the name and tagline); replaces the text wordmark of
the landing header, the course and lesson bands and the sign-in frame.

## Context

The owner picked option 7b of a set of header options (the artifact is linked from #442): the
furry dinosaur with three sound waves, "Floyd" whose "o" is a recording timer in a smooth rainbow
with a red dot, and "born to speak" under the name. On hover the spikes turn yellow, the dinosaur
bobs, the waves flicker and the timer runs. The option page drew the dinosaur from two embedded
600 x 499 PNGs of about 325 KB each, and its colours as literals.

## Decisions

1. **One component, two forms.** `app/(english)/FloydLogo.tsx`: `full` (with the tagline) on the
   landing header and the sign-in frame (`PaperAuthFrame`), `compact` (no tagline) in
   `BandTopBar`. It is one link: home (`/`) signed out, `/my` signed in (BandTopBar's rule, 0308,
   now also the landing's at `/?view=landing`); the sign-in frame's goes to `/`. The landing's
   wordmark was not a link before; it is now, because keyboard focus is one of the two triggers
   the card names and only a focusable element can take it.
2. **The accessible name is exactly "Floyd"**, by `aria-label` on the link. The letters are split
   around the timer and the tagline sits inside the link, so the content alone would read
   differently; the letters are `aria-hidden` and the pictures have `alt=""`.
3. **The dinosaur is the existing art, not the option's PNGs.** It is the same open-mouth drawing
   (`docs/design/alina-cher/dino-open-mouth.svg`, 0303), so `scripts/build-dino-art.mjs` now also
   builds `public/images/dino/logo.webp` (186 x 154, 6,136 B: three times the largest CSS width,
   62 px) and `logo-spikes.webp` (the seven spikes alone in the marker yellow, stripes kept,
   2,078 B), which fades in over it. Byte counts as the script printed them. Not inline SVG, for
   0303's reason (about 3,900 fur strokes).
4. **Colours.** The art's own colours stay in the art, as the dinosaur's always have: the yellow
   spikes (`#ffe55c`, `--highlight`'s value, written in the build script) and the 48-step rainbow
   (`public/images/floyd/timer-ring.svg`, the option's segments copied verbatim, drawn through an
   SVG `<image>` under the timer's mask). Everything drawn live uses an existing token: the waves
   `--brand-text`, the ring's track `--brand-border`, the dot `--destructive-text`, the letters
   `--foreground`, the tagline `--brand-text`. No new token, no hex literal under `app/` or
   `lib/` (the guard prints 12 files within baseline). The dark theme follows from the tokens; the
   dinosaur keeps the `dino-art` light edge (0303).
5. **Motion is CSS only** (`.floyd-*` in `app/globals.css`), so the component is a Server
   Component with no client JS. The landing header is client code, so `page.tsx` renders the logo
   and hands it in as a node (the `account` pattern, 0086). Triggers: `:hover` and
   `:focus-visible` on the link. Every animation and the spikes' fade sit inside
   `@media (prefers-reduced-motion: no-preference)`; outside it only the spikes' opacity changes,
   at once (checked by `FloydLogo.test.tsx`, which reads the CSS).
6. **Sizes.** `full`: dinosaur 44 px wide on a phone, 62 px from `sm` (the option's); name 30 /
   44 px; tagline 18 / 21 px. `compact`: dinosaur 26 / 40 px, name 19 / 28 px. The compact phone
   size is what fits: at 30 px / 21 px a signed-out course page (logo, EN/RU toggle, "All courses"
   in one row) measured `scrollWidth/innerWidth` 364/360. The landing header's tagline, which
   was its own grid cell, is now part of the logo, so the phone grid's second row is the toggle
   and "Courses" alone, right-aligned across both columns.
7. **The timer's mask has a fixed id** (`floyd-timer-mask`). A page has one header, so one logo;
   a second logo on a page would animate the first one's mask.

## Measured

Local stack (`npm run dev` on port 3100 against `http://127.0.0.1:54321`, Edge, 2026-12-23).

- `npm run viewport360` (with the new `--dark` flag, which sets the browser's colour scheme; the
  theme defaults to the system's): `/`, `/login?next=/`, `/courses`, `/courses/play-006-smoke`,
  `/courses/future-imperfect/true-or-false` signed out, and `/?view=landing`, `/courses`,
  `/courses/play-006-smoke`, the same lesson and `/my` signed in as `prog002-learner@`, each in
  EN and RU (`colloquiz_landing_lang`), light and dark: all 40 print 360/360. `/` and
  `/login?next=/` with `--expect="born to speak"`.
- The logo's box on `/` and `/login?next=/` is the same: 16,16 160 x 47 at 360 px, 144,20 233 x 64
  at 1280 px, so tapping "Log in" does not move it.
- Hovering the logo on `/` at 1280: the spikes' opacity 1, the timer's animation `floyd-timer`;
  with `reducedMotion: "reduce"`: opacity 1, animation `none`. Tabbing to it on `/`, a course
  page and `/login?next=/`: the focused element is the link named "Floyd", spikes 1, timer and
  bob running.
- Unbounded's ink for "Flyd" at 44 px: 34 px above the baseline, inside the 34.3 px line box, so
  `leading-[0.78]` crops nothing at the top; the "y" descends 8 px into the 9 px gap above the
  tagline.

- `npm run budget:local` (`Supabase: http://127.0.0.1:54321`), no budget changed: every route
  within budget, exit 0. `/` 188.6 KB (193,116 B) of 202 KB, `/` (phone) 181.7 KB of 194,
  `/courses` 174.6 KB of 184, `/courses/play-006-smoke` 172.0 KB of 182, the lesson
  `/courses/future-imperfect/true-or-false` 228.6 KB of 239 (304.5 KB of 319 signed in), `/my`
  170.4 KB of 180, `/my/settings` 199.8 KB of 208, `/login` 292.3 KB of 380. The first run failed
  one route on a 15 s `page.goto` timeout (`/runs/…f1a1`, not a size); the second run measured it
  at 174.8 KB of 179 and passed.

Not measured: a real phone, Safari (the timer is an SVG `<image>` under a mask), Firefox.

## Revisit when

- The owner wants the option's exact colours where this uses a token (the waves were `#5038d8`,
  the track `#ddd8f5`, the dot `#e5484d`).
- A page needs two logos: give the mask a per-instance id.
- The dinosaur's art changes: re-run `node scripts/build-dino-art.mjs`.
