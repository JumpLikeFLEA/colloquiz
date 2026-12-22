# 0344 — Quiz Match: six pairs, two columns, a best time kept in the browser

Superseded on 2026-12-22 by docs/decisions/0347 (VIS-010): one tile grid, no clock and no best. The
store below is deleted; this record stays as history.

2026-12-21, VOC-010 (#431), worked with `--no-approval`. Built to 0331 input 9, amended by 0336 and
the VIS-009 picks. No schema change and no server write: the read is `my_vocabulary(p_quiz => true)`
(136), the same call as Study and the Test.

## What was built

- `/my/quiz/match[?course=][&t=]`: a Server Component page and one client player.
  `lib/quiz/match.ts` is the pure game (`buildMatch`, `tap`, time), `lib/quiz/matchBest.ts` the
  best-time store; both tested.
- **Round**: the learner's words under the allow-listed course, one per distinct translation
  (`testPool`), six picked and both columns shuffled with `shuffleForItem` (`lib/items/shuffle.ts`,
  the only item code reused, 0331). The seed is the filter, the UTC day and the attempt `t`, so a
  reload gives the same round and "Play again" a new one. The right column is re-drawn (a salted
  seed, at most 20 times, then a one-step rotation) until no row holds a word and its own
  translation, so row position never gives the answer away.
- **Rules (0336)**: a left tap selects, a second left tap moves the selection free; a right tap with
  a word selected matches (the pair leaves play) or costs 1 s and clears the selection; a right tap
  with nothing selected, or on a matched tile, does nothing. The score is the elapsed time plus 1 s
  per wrong tap.
- **Keyboard**: two native-button columns in DOM order, so Tab runs the left column then the right;
  a matched tile is `disabled` (out of the tab order); Enter and Space are the button's own. After a
  match or a miss focus moves to the first word still in play, since the tapped tile is gone or the
  selection cleared; at the end focus goes to the result heading. Verdicts are in a polite status
  region, in words.
- **Best time**: `alliengll.quiz.matchBest.v1` in localStorage, `{ version: 1, best: { <course id or
  "all">: ms } }`. Every access is guarded, a corrupted or foreign-version store reads as empty, a
  blocked store reports "not kept" (the end screen then says the best could not be saved instead of
  claiming one). A tie is not a new best. No leaderboard.
- `QUIZ_MODE_BUILT.match` is true, so the hub's Match card opens it. No box moves and nothing is
  sent to the server.

## Decided unattended

1. **The clock starts on the first tap**, not on load: a learner who reads the board first is not
   charged for it. The start is the click event's `timeStamp` and the tick uses
   `performance.now()`, the same clock; `Date.now()` in a handler fails `react-hooks/purity`.
2. **The best is read with `useSyncExternalStore`** (server snapshot `null`), not a state set in an
   effect, which `react-hooks/set-state-in-effect` refuses.
3. **`normalizeSlotAnswer` moved to `lib/items/normalizeSlotAnswer.ts`** (re-exported from
   `slots.ts`, so no caller changes). Importing it from `slots.ts` pulled zod into the Test's and
   Match's client bundle: `npm run budget:local` printed `/my/quiz/test` 235.4 KB and `/my/quiz/match`
   235.6 KB against 174, and 169.6 and 169.2 after the move (Supabase: http://127.0.0.1:54321).
   VOC-009's route had shipped over budget because its budget was never measured (0343, "Not
   measured"); this fixes it.
4. **Tile text is 14 px at 360 px** (16 px from `sm`), with `break-words`: at 16 px the 15-letter
   word "extraordinarily" is wider than a column and `break-words` clipped it at the tile's edge,
   while `overflow-wrap: anywhere` split it mid-word. Measured both in screenshots.
5. **A matched tile stays in its place**, disabled and faded, instead of leaving the DOM, so the
   other tiles do not jump under a thumb mid-round.
6. **The seed fixture is unchanged.** `voc002-learner` has two usable words, so `/my/quiz/match` and
   `/my/quiz/test` redirect to the hub on a fresh seed and `npm run budget:local` would then measure
   the hub. The figures above were taken with eight scratch rows inserted into the local
   `vocab_words` for that account and deleted afterwards (zero left, counted). A seed with six
   translated words for the learner is the lasting fix; it changes counts other checks may read, so
   it is proposed as its own card.

## Measured

- 360px, EN and RU, light and dark: board and done panel 360/360 (scratch Playwright session);
  `npm run viewport360` EN and RU 360/360. Keyboard-only run passed (see docs/ui-decisions.md).
- `npm run budget:local`, Supabase http://127.0.0.1:54321: `/my/quiz/match` 169.2 KB (173277 B),
  `/my/quiz/test` 169.6 KB, `/my/quiz/study` 169.0 KB, `/my/quiz` 166.6 KB; all within 174.
  The same run printed `/courses/future-imperfect/applied-practice` at 297.0 KB (304129 B) against
  297: 1 byte over. The first run, before decision 3, printed three lesson routes over; this is not
  a Quiz route and its baseline was not re-measured here.

## Revisit when

- A learner's rounds are often the same six words (a small list): the seed is the day, so Play again
  reshuffles but cannot draw new words under six distinct translations.
- A real need for a best on another device (the store is per browser by design, 0331 input 9).
