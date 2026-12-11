# 0312 — Listening in the player: what loads when, and the lesson budget

Status: decided while building PLAY-027 (#388), 2026-12-11. Points 1–3 and 8 are the owner's answers
to the card's plan; point 7 is the owner's budget decision (2026-12-11). The rest were decided during
the work. Implements docs/decisions/0310 Decisions 1, 3, 4, 6 and 8 in the player, on the storage
0311 built.

## Context

0310 makes every audio clip a required step of a lesson. PLAY-027 is the player's half: when a clip
counts as listened, how that is stored and restored, and how the strip, the sidebar, the completion
card and the course rows count clips. The free lesson had 532 B of its budget left
(`npm run budget:local`, true-or-false 273,900 B of 274,432) when the work started.

## Decisions

1. **"Listened" is English only**, from `alliengllCopy.player` (owner). Lesson chrome is English
   (0080 Decision 5); the card's "EN and RU" was a mistake, and its acceptance line in
   `scripts/board/backlog.mjs` now says so.
2. **The completion card counts what's left, and is never a score card before completion** (owner).
   Until every exercise is answered and every clip listened, the card is the neutral one, headed
   "2 exercises and 1 audio clip left", "1 audio clip left", and so on. "Lesson complete" and the
   score appear only once every step is done. The retake button and the registration offer follow
   the same rule.
3. **The sidebar's count label says "done"**, not "answered" (owner), because the count now includes
   clips; the chapter section's "all answered" becomes "all done", and a done chapter row is labelled
   "Done".
4. **When a clip counts** is `lib/lessonPlayer/listenThreshold.ts`: `LISTEN_FRACTION = 0.8` of the
   duration, summed from `audio.played`; under `SHORT_CLIP_SECONDS = 10`, or with no known duration,
   on `ended`.
5. **What loads when.** Nothing about watching or storing a listen is in a lesson's first load. The
   audio block's first `play` loads `lib/lessonPlayer/listenOnPlay.ts`, which watches the element
   and stores the listen (the local store, then the pending upload for a signed-in learner).
   Everything it needs comes in as arguments: the block, the version id, whether the learner is
   signed in, and the callback. The first load carries only the counting
   (`lib/lessonPlayer/steps.ts`) and a small reader of `alliengll.listens.v1` for a reload
   (`lib/lessonPlayer/listenedAtLoad.ts`). The owner relaxed the acceptance line to "no new chunk
   in the first load of a lesson; a chunk fetched on first play is fine".
6. **The author's preview ticks a heard clip and records nothing** (owner): the player passes the
   audio block no `save` in preview, the same guard as the `lesson_complete` funnel event. Tested in
   `LessonPlayer.listens.test.tsx`.
7. **The lesson budgets rise by 1,024 B** (owner, 2026-12-11): true-or-false 274,432 → 275,456 B
   (268 → 269 KB), applied-practice 303,104 → 304,128 B (296 → 297 KB). Options to trim further (drop
   the listens from the sidebar's anonymous summary; move the card's clip counting into its lazy
   chunk) were declined.
8. **Signed-in reload.** The lesson page reads this version's `lesson_listens` rows
   (`getLessonVersionListens`, fail-soft) and hands them to the player beside the local store.
9. **The anonymous summary** (`anonAttemptSummary`) counts a lesson complete when every exercise has
   an attempt and as many of its clips as `published_audio_count` were listened here; a lesson with
   neither completes on open. Like the server, a part-heard audio-only lesson is absent from it
   (PROG-027 carries the change). `anonProgress.ts` reads the listens store with its own copy of the
   parse, so `anonListens.ts` stays out of the sidebar chunk; a test checks the copy against
   `parseListens`.

## The budget: what the bytes were

`npm run budget:local`, Supabase `http://127.0.0.1:54321`, bytes as served (`encodedDataLength`):

| build | true-or-false | applied-practice |
|---|---|---|
| before PLAY-027 | 273,900 | 302,657 |
| first version (static imports) | 277,080 | 305,837 |
| listen code loaded on first play | 277,070 | 305,827 |
| shared chunk unsplit (`steps.ts`, copied parse) | 274,661 | 303,418 |
| final (one import site, trims) | 274,683 | 303,440 |
| budget after this decision | 275,456 | 304,128 |

How the first version's +3,180 B was attributed: 13 of the 17 scripts the route loads were
byte-identical, so the whole difference was in the 4 changed chunks (36,586 → 39,766 B). About
1,148 B was one extra script request: the lesson's entry chunk had split in two, and the budget
counts each response's headers (1,147–1,148 B on every changed chunk). The 22 modules in the new half
were the ones the lesson page shares with the Studio preview page (`/preview/lessons/[lessonId]`
loaded that half plus its own chunk). Of the 22, only `chapterOutline` (`contents.ts`) had changed:
it had started importing `isAudioBlock` from `session.ts`. With `contents.ts` left byte-identical and
the clip counting moved into the player-only `steps.ts`, the entry is one file again (4 entry files,
as before). Why Turbopack split along that line is not established; it is not size (8 chunks of
120–405 KB raw went unsplit).

The final +783 B on the free lesson, by module gzip size (they do not add exactly):

| what | B gz |
|---|---|
| Player module: the audio block and its "Listened" line, the card's clip counts, clip steps, the load reader, listens state | +606 |
| Loader stub for the on-play chunk | +113 |
| Sidebar modules, which load with the lesson at desktop width (listens in the anonymous summary) | +119 |
| New copy strings | +53 |

`listenOnPlay` (429 B gz) and `anonListens` load only on the first play.

## Measured

`scripts/audio-done-local-run.ts` (local stack, `next build` + `start`, Edge), a scratch course with
a mixed lesson (chapter "Listen first": one 20 s clip; chapter "Practice": an exercise and a 20 s
clip) and an audio-only lesson (one 6 s clip), anonymous and signed in, at 360 and 1280:

- `npm run viewport360`: 360/360 and 1280/1280.
- Mixed: fresh "0/3"; after a scrub to the end of clip 1 still "0/3" and no "Listened"; after a real
  listen "1/3", "Listen first" 1/1 done, card "1 exercise and 1 audio clip left"; after the exercise
  "2/3", card "1 audio clip left"; after clip 2 "3/3", both chapters done, card "Lesson complete";
  after a reload the same. 360/360 and 1280/1280 in every state.
- Audio only: fresh "0/1", card "1 audio clip left"; after the listen "1/1", "Course complete"
  (both lessons done); after a reload the same.
- Stored: anonymous, `alliengll.listens.v1` holds the listens; signed in, `lesson_listens` rows
  `a-1`, `a-2`, `a-3` with `source = played`, 0 left pending locally.
- Cleanup: 0 courses, lessons, versions, listens, attempts and users left; 0 files left in public/.

## Revisit if

- A learner reports a clip that will not count (0310's own trigger).
- The lesson's entry chunk splits again: compare the two builds' module lists before trimming code.
- The sidebar chunk or the on-play chunk starts importing a module the entry holds.
