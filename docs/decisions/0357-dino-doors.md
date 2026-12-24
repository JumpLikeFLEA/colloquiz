# 0357 — Dino Doors: a fourth Quiz mode

2026-12-24, feature factory run on `factory/dino-doors`, built to the spec in
`.factory/dino-doors/spec.md` and the owner's prototype, now stored in `docs/design/dino-doors/`
(`index.html` and the three poses, copied verbatim from the session scratchpad, which can be
cleared). No schema change, no migration, no new dependency (`sharp` was already in
`package.json`). The owner merges it: it adds colour tokens to `app/globals.css` and changes one
line of `docs/handoff.md`.

## What was built

- **The mode.** `lib/quiz/modes.ts`: `QuizMode` gains `"doors"`, last in `QUIZ_MODES`, minimum 6
  distinct translations, built. The hub draws a fourth card ("D"), the list is one column on a
  phone, two from `sm`, four from `lg`; the `/my` entry gets a fourth pill from `QUIZ_MODES` and a
  new lead naming the doors. `lib/quiz/href.ts` gains `doorsHref(courseId, attempt)`.
- **The flight, pure** (`lib/quiz/doors.ts`, tested in `doors.test.ts`): six words from `testPool`
  of the filter's words, chosen and ordered by `shuffleForItem` under the seed
  `doors:<course|all>:<UTC day>:<t>`. Each word keeps one wrong translation for the flight, from the
  rest of the pool, ranked same kind and word count, then same kind, then any, the lowest
  `seedHash("<seed>:no:<word id>:<candidate id>")` winning. The kind is read from the last word's
  ending (`translationKind`). The right door is `seedHash("<seed>:door:<word id>:<showing>") % 2`.
  The queue rules (`answer`), `firstTry`, `lookAgain`, the owner's timeline (`DOORS_TIMELINE`) and
  the text size steps (`textStep`) are in the same module.
- **The route** `/my/quiz/doors[?course=][&t=]` (`app/(english)/my/quiz/doors/`): the page is
  Match's (sign-in, minimum, seed, `?t=` 0 to 999, strings resolved on the server); `DoorsPlayer`
  is the one client component. The night sky (`DoorsSky.tsx`) and the end art (`DoorsEndArt.tsx`)
  are Server Components handed to the player as props, so their SVG is HTML, not script.
- **Positions in CSS.** Every phase's position and size is in `app/globals.css` ("Dino Doors
  scene"), read from `data-phase`, `data-to`, `data-open`, `data-bad` and `data-pose`, with a
  `max-width: 640px` variant, the prototype's `WIDE` and `NARROW` tables. Nothing is measured in
  JS. Transitions and keyframes are in "Dino Doors motion", all under `no-preference`.
- **The animation loop** writes the trail's six paths (the prototype's `wave()`) and the two hills'
  transforms through refs, at the prototype's speeds (x2.4 in `go`/`in`, x0.2 in `back`); it does
  not run under reduced motion or on the end screen.
- **Images.** `scripts/build-dino-doors-art.mjs` (sharp) writes
  `public/images/dino/doors/{fly,happy,oops}.webp` at 720x480 from the owner's 1200x800 files.
  Printed by the run: `fly.webp: 720x480, 38382 B`, `happy.webp: 720x480, 40716 B`,
  `oops.webp: 720x480, 38714 B`.
- **Tokens.** The 20 in the spec's table, theme-invariant (the same value in `:root` and `.dark`),
  with `@theme inline` entries for those used as classes (the night colours and the rainbow); the
  door colours are read with `var()` in the scene's CSS. Existing tokens: the door frame and "Fly
  again" `--highlight`, ink text and badge strokes `--highlight-foreground`, the knob `--brand`, the
  cloud stroke `--rainbow-6`. `scripts/hex-literal-baseline.json` is unchanged: every hex value is
  in `app/globals.css`, which the guard exempts.

## Decided unattended

1. **The two doors stand in one flex column**, not at two fixed `top`s. The prototype places them
   at 3% and 51%; a door with a 100-character translation (the column's limit, on the quiz
   fixture) at the 11px floor needed about 152px of text at 360px, more than the prototype's 36%
   door (118px), and overlapped the other door (measured during the build in an unscripted Edge
   session, not reproducible from the repo: the top door 188px tall, its bottom at 553px, the
   bottom door's top at 523px). In the column a door grows with its label; the space between the
   doors (8% of the height, 12% when square) gives way first, then the bottom door moves down. With
   1.08 line height, a higher start under the arch and 3px side padding for the longest step, every
   label stays inside its door and the doors never overlap at 360, 641, 700, 760, 1024 and 1280px
   wide. The figures are printed by `e2e/dinoDoors.spec.ts`, "the longest texts fit at every width
   0357 measured" (`npm run e2e -- e2e/dinoDoors.spec.ts`, 2026-12-24, both engines alike): the
   100-character label 131px tall at 360px with the doors 32px apart; the closest the doors come is
   24px, at 641px. Short labels keep the prototype's geometry exactly.
2. **Door width on the 2:1 scene is `max(17%, 112px)`**, not 17%: at 641 to about 700px wide the
   prototype's 17% is about 103px, which left the long label too narrow to fit two doors in the
   height. From a window about 690px wide up the two are equal (112px is 17% of a 659px scene).
3. **The text size steps** (`textStep`, l/m/s/xs, by the longer of the total length and the
   longest word) and their CSS sizes were set on the fixture's longest cases: the cloud word steps
   at 12/22/32 characters or a 9/12/15-letter word; a door at 14/28/56 or 10/12/15. At 1280 the
   18-character "to look forward to" broke over the cloud's outline at the prototype's size, so the
   2:1 steps below `l` are smaller than first drafted (m `clamp(15px, 2.4cqw, 27px)`).
4. **The moon steps aside on the end screen.** The prototype's end text sits on the pale moon at
   360px (`#E4DCFF` on `#EDE7FF`), unreadable; with `data-ended` the moon and its glow are hidden,
   the stars stay.
5. **The end screen is a flex column** (title, result, the dino taking what is left, "Fly again"),
   so the text never overlaps the dino or the button whatever the result's length; the prototype's
   fixed `top` values could not promise that for six missed 40-character phrases.
6. **The status keeps two lines' height** (`min-h-[2lh]`), so the verdict does not push the scene,
   and the door under the learner's finger, down when it wraps. Only a translation near the
   100-character limit still adds lines.
7. **The progress segment lights when the next word comes**, as in the prototype, not at the tap.
8. **Study and Back to the Quiz show only on the end screen**, as in Match.
9. **The e2e spec carries the fixture's eight words** to know the right door, because the page
   does not say which door is right (acceptance 5: in `ask` the doors' classes are equal). Each
   badge carries `data-mark="check"|"cross"` so the spec can tell ✓ from ✕.

## Measured

- `npm test`: 347 files, 4,259 tests passed. `npm run check` exit 0.
- `npm run e2e -- e2e/dinoDoors.spec.ts`: 12 passed (webkit-iphone and chromium-pixel), with
  `scrollWidth/innerWidth 360/360` at ask, at the end and at the RU ask on both engines, and every
  ask of flights t=0 and t=1 printing the cloud word and both labels inside their boxes, the cloud
  word at 12 to 19.68px and the labels at 11 to 12.136px.
- `npm run viewport360` (local stack, `npm run dev` on the local keys): `/my/quiz/doors` 360/360 EN
  ("Dino Doors") and RU ("Двери Дино"); `/my/quiz` 360/360 EN and RU as voc010-quiz;
  `/my/quiz` 360/360 as voc002-learner ("Needs 6 words: save 4 more"); `/my` 360/360 as
  voc002-learner (the new lead).
- `npm run budget:local` (Supabase http://127.0.0.1:54321, the local stack): `/my/quiz/doors`
  174.1 KB (178,262 B), budget 178 KB; `/my/quiz` 166.6 KB (170,583 B) and `/my` 170.4 KB
  (174,531 B), within 174 KB. Both runs also printed one FAIL unrelated to this change:
  `/courses/future-imperfect/true-or-false` signed in as prog002-learner timed out at sign-in
  (`page.waitForURL: Timeout 15000ms exceeded`), while the same account's later entries measured.
  Not established why; the hypothesis (unverified) is a slow first signed-in render on the local
  stack.

## Not done

- No real phone; WebKit and Chromium at 360px only.
- Screen reader output not heard; the live region's text is checked by the e2e spec.
- A course filter (`?course=`) was not played; it is the same allow-listed read as Match.

## Revisit when

- The owner asks for levels 2 and 3 (Russian on the cloud, a word only heard), or for wrong
  translations chosen better than by endings (a part-of-speech column, synonyms).
- VOC-011 decides box rules: a miss could then mark a word "Still learning" (left out here, 0331
  ruling 10).
- A translation limit above 100 characters, or a phrase limit above 40: the door and cloud sizes
  were fitted to those two.
