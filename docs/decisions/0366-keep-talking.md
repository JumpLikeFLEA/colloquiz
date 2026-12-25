# 0366 — Keep Talking, run 1: the speaking game on the device

Date: 2026-12-25. Factory run `keep-talking` (docs/decisions/0356). The spec is
`.factory/keep-talking/spec.md`; the owner's game description, the clickable mock-up and its
screenshots are in `docs/design/keep-talking/`. The owner merges it: it adds an access check
(who may open the game) and edits `docs/handoff.md`. No database change, no migration, no new
dependency.

## Context

Learners who understand English but freeze when they have to speak had a "Coming soon" block on
`/my` (0362 Decision 11) and no game. The owner asked for the game in two runs (2026-12-25): this
one, where nothing leaves the device, and a later one with "Get feedback" (upload, transcription,
AI feedback) and the bonus words lighting up, still undecided. The game opens for any learner with
a purchased course, because it is a reason to buy.

## Decisions

1. **Who may open it: one read, `getKeepTalkingAccess()`** (`lib/keepTalking/server.ts`), under
   the learner's session, `cache()`d per request. `open` is a live `course_entitlements` row (any
   source) or a live `run_enrolments` row, `revoked_at IS NULL` (058), on a published course
   (`courses.status = 'published'`), the set `/my`'s main block lists, so the game and the main
   block's `isPurchased` agree (owner, 2026-12-25, narrowing "any course, published or not");
   an access pass does not count (0362 Decision 4). `/my` reads it for both looks of its block,
   the game page for its two states. The grant and enrolment reads are strict (a failure is the error page, never a locked
   game for a paying learner); `courseLevel` (the level of the course in the learner's latest
   `lesson_opens` row) is a courtesy and is null on a failure. This decides who may open a game,
   not a lesson: lesson access stays in `_lesson_access_at`, untouched.
2. **Route `/my/keep-talking`**, a Server Component in `grid-paper`, one `max-w-5xl` column as
   Dino Doors (0357): `MyHeader`, `MyBackLink` to `/my` ("← My learning"), the "Speaking game"
   pill, the h1 "Keep Talking" (`lang="en"`, never translated), the intro. Locked: the locked line
   and "Choose a course" to `/courses`, no scene and no microphone; it does not redirect. Open: the
   level row, the scene, the panel. The 250 questions (`lib/keepTalking/questions.ts`), the bonus
   words and the resolved strings reach the client player as props, and Dino Doors' `DoorsSky` is
   passed in as a Server Component, so no client chunk carries the list, the copy or the sky.
3. **The picker** (`lib/keepTalking/picker.ts`) is the spec's four rules. Rules 2 and 3 never give
   the same type twice in a row with the 8/8/9/8/9/8 mix. Proof: call a bag of n with last type L
   feasible when c(L) ≤ ⌊n/2⌋ and every c(T) ≤ ⌈n/2⌉. If some T ≠ L has c(T) > n/2, then n is odd
   and c(T) = (n+1)/2; taking T leaves c(T) = (n−1)/2 = ⌊(n−1)/2⌋ and every other type at most
   (n−1)/2 = ⌈(n−1)/2⌉. Otherwise a T ≠ L exists (c(L) < n) with c(T) ≤ ⌊n/2⌋, and taking it leaves
   c(T) − 1 ≤ ⌊(n−1)/2⌋ and every other type, L included, at most ⌊n/2⌋ = ⌈(n−1)/2⌉. A new cycle of
   49 (or 50) with at most 9 of a type starts feasible. `picker.test.ts` checks it over 500 picks a
   level and 8 seeds.
4. **What the device keeps** (`lib/keepTalking/progressStore.ts`): one localStorage key per user,
   `keep-talking:v1:<userId>`, holding `{ level, perLevel: { used[], lastId, lastType } }`. Unknown
   ids and ids of another level are dropped; the last type is read from the question list by the
   last id, never trusted from storage; an unreadable value starts fresh; a store that throws
   leaves the game in memory. The level is written only when the learner picks one, not on a spin,
   so "the last pick in this game" is an explicit pick and a later course still preselects its
   level until then. The server renders the course's level (or B1); the saved pick is read through
   `useSyncExternalStore` and replaces it right after hydration (no hydration mismatch, a one-frame
   change of the pressed button for a returning learner).
   "Changing the level ends the round" is read literally: tapping the level that is already
   pressed, in any phase, saves it as the pick and leaves the question and the takes alone (round
   2 of the code review; the takes live only in memory, so a reset there could not be undone). The
   e2e presses the pressed level in think and in done and expects the round to stay.
5. **The flight maths** (`lib/keepTalking/flight.ts`) are the owner's table and the mock-up's
   `drawScene`, `bands`, `takeHtml` and idle. Three readings of the spec:
   - "Steps of 0.06 going up and 0.05 going down" is applied by direction (`target > h`), as the
     spec says; the mock-up applies it by talking or not. While talking the two mostly agree.
   - "Any later 0.5 s mean" is read as every 0.5 s stretch, a rolling window of 10 ticks, so a
     quiet stretch that straddles two aligned windows still lowers the floor.
   - Before the first 0.5 s is measured the floor is null and the line is `MIN_RMS` alone, so the
     first words are heard.
   - The floor is capped at `MAX_FLOOR = 0.006` (round 2 of the code review). The spec's rule alone
     let a learner who talks from the very first tick set the floor at their own voice, so their
     voice read as silence until a quieter 0.5 s came; a whole answer in one run of speech would
     have ended as "We didn't catch any sound". Measured in `lib/keepTalking/flight.test.ts`
     ("hears speech that starts at tick 0"): before the cap 10 of 100 ticks were voice, after it
     100 of 100. With the cap the line is at most `0.006 × 2.5 = 0.015`, under the 0.02 assumed
     for speech near the phone. The cost, also an assumption: a room whose noise is above 0.015
     reads as voice. The first build's tests started every take with 0.5 s of quiet to avoid the
     case; the tick-0 test now has none.
   `NOISE_K = 2.5`, `MIN_RMS = 0.01`, `MAX_FLOOR = 0.006` and `VOICE_SPAN = 3` are assumptions on Web Audio's float
   scale, checked only against the e2e's generated tone and quiet (see Measured), not on a real
   phone in a real room.
6. **Ticks and frames.** While recording, a `setInterval` of 50 ms reads the `AnalyserNode`
   (`getFloatTimeDomainData`, fftSize 2048) and processes every tick the wall clock says is due,
   so a late timer catches up and 1,800 ticks are 90 s; the take's length is `round(ticks / 20)`.
   One `requestAnimationFrame` loop draws the dino, the trail and the hills through refs, never
   through state; outside `rec` it also advances the idle sway, which, like the hills, does not
   move under reduced motion. The clock is React state updated once a second; the progress bar is
   written through a ref.
7. **When something goes wrong.** Every `getUserMedia` failure (refused, no device, busy) shows
   "We can't hear you…" and keeps `think` and the question. No `getUserMedia`, no `MediaRecorder`
   or no `AudioContext` (or a failure building the analyser or recorder) shows the existing
   "Recording doesn't work in this browser…". Only silence (under 0.5 s of voice) keeps no take
   and returns to `think` with the same question and words and the countdown over ("Ready when
   you are"): the learner has already thought. A hidden tab, `pagehide` or an ended track during
   `rec` finishes the take as Finish does.
8. **The result screen** replaces the cloud, the dino and the trail inside the scene, on the night
   sky at 93% (`color-mix` of `--night-sky`, no new colour). The scene then grows with it, never
   below 2:1 (4:5 at 640px or less), through the result's `min-height` in `cqw`, so two takes and a
   long question are never clipped. A take's rainbow is drawn from its saved points cut to 240.
   Chrome's MediaRecorder WebM reports `duration` as Infinity until read through, so the white line
   uses the take's own length until the browser knows one.
9. **Bonus words**: `my_vocabulary` (136) in one page of up to 1,000, without `p_quiz` (a phrase
   needs no translation to be said), filtered to `fitsRule` and no Cyrillic, de-duplicated without
   case, 50 at random; per question 3 at random, kept for "Say it again". On the 2:1 scene the
   column is capped at 25% of the width and a long phrase wraps, so it never runs into the cloud.
   They never light up and are not counted.
10. **Announcements**: a separate polite live region (`sr-only`) reads the question when it lands,
    the result heading and the notices. The cloud itself is not live: it flicks ten times during a
    spin.
11. **On `/my`**: the open block's "Coming soon" pill is a "Start talking" link (`highlight`, an
    `ink` border, 44px), and the record visual is the same link with `tabIndex={-1}` and
    `aria-hidden`; the locked block loses its "Coming soon" pill. The string is
    `myCopy.keepTalkingStart` ("Start talking" / «Начать говорить»), beside /my's other strings.
12. **Colours** map to existing tokens: the scene `night-*`, the trail `rainbow-1..6`, the chosen
    level `highlight`, the main button and progress bar `brand`, the record dot and stop square
    `--door-wrong` (through `bg-[var(--door-wrong)]`), the bonus-word outline `rainbow-6`, outlines
    `ink`, the notices `destructive-text`. No new token, no hex literal outside `app/globals.css`.
    The scene CSS is in `app/globals.css` ("Keep Talking scene"), after Dino Doors'.
13. **Local fixtures**: `kt-player@example.com` (a live grant on `myl-small-talk`, A2, a
    `lesson_opens` row on it, the phrases "get lost", "on purpose", "a shame" and «привет») and
    `kt-revoked@example.com` (its only grant, on `myl-travel`, revoked).

14. **The recorder's detection rules moved to `lib/voice/recorderMime.ts`**, which imports nothing;
    `lib/voice/recorder.ts` re-exports them for the lesson recorder. Importing `recorder.ts` pulled
    `./recording` → `lib/lessons/taskBlocks` → the schema library into the game's chunk:
    `/my/keep-talking` measured 203.3 KB (over the 184 ceiling) that way and 177.4 KB after the move
    (both `npm run budget:local`, below). `recorderMime.test.ts` fails if the module gains an import.

## Measured

Copied from printed output, local stack `http://127.0.0.1:54321`:

- `npm test -- lib/voice lib/keepTalking`: 40 files, 443 tests passed (the Keep Talking modules:
  questions, levels, picker, progressStore, flight, facts, bonusWords; recorderMime).
- `npm run budget:local`: `/my/keep-talking` 177.4 KB (181,696 B) against 184; before the
  `recorderMime` move 203.3 KB (208,159 B), OVER BUDGET. `/my` 171.4 KB against 180/182/182,
  `/my/quiz` 167.2 (174), `/study` 171.0, `/test` 170.2, `/match` 171.0 (174), `/my/quiz/doors`
  174.6 (178), `/my/notebook` 174.2 (180), `/my/messages` 167.2 (184), `/my/settings` 200.4 (208).
  "All routes within budget." No forbidden signature.
- `npm run e2e -- e2e/keepTalking.spec.ts e2e/myLearning.spec.ts`: 86 passed, 6 skipped (the
  Chromium-only microphone tests on WebKit). Chromium's fake microphone fed the spec's file (1 s
  quiet, 2 s tone, 1.5 s silence, 2 s tone, 0.4 s silence, 2 s tone, then quiet), Finish at 9 s:
  "Take 1 10 seconds 1 long pause". The longest question of each level inside the cloud at 360px
  (text 399–452 in a cloud 340–491 tall, Chromium) and 1280px (341–411 in 245–473). `scrollWidth/
  innerWidth` 360/360 on the locked page (both learners, EN and RU), `start`, `think`, the refused
  microphone (EN and RU), `rec`, `done` with one take and with two (EN and RU). Playwright's WebKit
  on Windows has no `MediaRecorder` or `AudioContext` ("MediaRecorder and AudioContext: false"),
  so there the game shows "Recording doesn't work in this browser…", as it should; iOS Safari has
  both, and was not measured.
  After the `recorderMime` move and the done-state level-change step, `npm run e2e --
  e2e/keepTalking.spec.ts` again: 32 passed, 6 skipped ("take 1: Take 1 9 seconds 1 long pause").
- `npm run viewport360` (`npm run dev` on the local keys), EN and RU: `/my/keep-talking` 360/360
  as kt-player (`start`, "Spin a question" / «Получить вопрос»), myl-free and kt-revoked (the
  locked line); `/my` 360/360 as kt-player ("Start talking" / «Начать говорить») and myl-free
  ("Choose a course" / «Выбрать курс»). The states behind a click are the e2e's figures above.
- A scratch Edge drive at 1280 and 360 with the same fake microphone: every screen the spec lists,
  saved in `.factory/keep-talking/shots/`, 1280/1280 and 360/360 on each.

Not measured: a real phone, a real room's noise against the four constants in Decision 5, a
screen reader, Safari's MediaRecorder and its `audio/mp4` playback.

## What would make us revisit it

Run 2 ("Get feedback", the bonus words lighting up, the open points in the spec's "Not
included"); a measured case of the voice line missing real speech or hearing a room (the four
constants in Decision 5); a learner who changes device and asks for the used list in the account; a
measured budget overrun on `/my/keep-talking`.
