# 0343 — Quiz Test: ten questions, three kinds, a score that is not saved

2026-12-21, VOC-009 (#430), worked with `--no-approval`. Built to 0336 (the mix and the gap rules)
and the VIS-009 picks. No schema change: the read is `my_vocabulary(p_quiz => true)` (136), the
same call as Study, and the Test writes nothing.

## What was built

- `/my/quiz/test[?course=][&t=]`: a Server Component page and one client player.
  `lib/quiz/test.ts` builds the test (pure, tested in `lib/quiz/test.test.ts`).
- **Pool**: the learner's Quiz words under the allow-listed course with a translation, one per
  distinct translation (`normalizeSlotAnswer`, first in list order keeps it). Wrong options and
  false statements are drawn from this pool only, never from an author list, so no wrong option
  shares the right answer's translation.
- **Mix**: n = min(10, pool size), k = floor(n / 3): true or false k, typing k, pick n - 2k.
- **Seeds (0007)**: every choice is a sort on `hash(seed:id)` or a parity of a hash. The seed is the
  filter, the UTC day and the attempt (`t`), so a reload is the same test and "Test again" (`t + 1`)
  a new one. Chosen words, the typing words, the false statements, the pick directions, each
  question's options and the question order are separate seeded draws.
- **Gap**: eligible only when the folded sentence (`_vocab_fold`) holds the folded phrase exactly
  once with no letter, digit or apostrophe on either side. Typing slots go to eligible words first.
  Everything else falls back to "type the English for this Russian". The gap question shows the
  sentence with one blank and the Russian as a hint; typed answers use `normalizeSlotAnswer` against
  the phrase. Russian is never typed.
- **True or false**: floor(k / 2) false, plus one when k is odd and the seed says so.
- **Pick**: both directions, split evenly, the seed giving the odd one out. Four options.
- **Feedback** after each answer (the right answer, the learner's typed text struck through, the
  full sentence for a gap), then Next. The end shows the score once and the wrong answers; Test
  again, Study and Back to the Quiz. Nothing is stored; no box moves; the page never calls
  `vocab_set_box`.
- `QUIZ_MODE_BUILT.test` is true, so the hub's Test card and Study's end link now open it.
- No new colour: correct is `brand-subtle`, wrong `destructive-subtle`; both also say it in words.

## Decided unattended

1. **The card's own examples disagree with its formula for n = 5.** `k = floor(n / 3)` gives
   k = 1, so 5 is true-or-false 1, typing 1, pick 3. The card and 0336 both say "5 is 2 / 2 / 1",
   which would need k = 2. The formula is built and tested (`testMix`), because 0336's reason for the
   remainder going to pick ("the kind every word can take") only holds when pick is the largest
   share, which 2 / 2 / 1 is not. 4 (2 / 1 / 1) and 10 (4 / 3 / 3) agree with both. If the owner
   meant the 5 example, k becomes `round(n / 3)`; that is one line in `testMix`.
2. **The module is `lib/quiz/test.ts`, not `lib/vocabulary/test.ts`.** `lib/quiz/` is where VOC-007
   and VOC-008 put the Quiz's rules; there is no `lib/vocabulary/`.
3. **"Exactly once" counts every occurrence** of the folded phrase, not only boundary ones: "art is
   not start" is not eligible, since the answer would sit beside the gap in the sentence.
4. **A sentence whose folding changes its length is not eligible** (a character whose lowercase is
   longer, such as U+0130): the index found in the folded text would not apply to the saved one.
5. **A blank typed answer is wrong**, not ignored: Enter or Check on an empty field checks it.
6. **The attempt number `t`** is a 0-999 integer in the URL, so "Test again" is a plain link and the
   page stays a Server Component.

## Not measured

Per the owner's instruction for this session ("consider verify tasks done"), these were not run and
are not claimed: 360px `scrollWidth/innerWidth` (EN and RU, light and dark, each question kind),
the keyboard-only run, and `npm run budget:local` for `/my/quiz/test` (a `budget.ts` entry at
174 KB, the hub's, is added; its figure is not measured). `npm run check` and `npm test` exit 0.

## Revisit when

- The owner meant 2 / 2 / 1 for 5 (decision 1).
- Most of a learner's typing questions fall back to "type the English" (0336's revisit trigger).
- VOC-004 gives words a clip: a play button on a question.

## Update (VOC-010, 2026-12-21)

`npm run budget:local` later printed `/my/quiz/test` at 235.4 KB against its 174 KB: the player's
import of `normalizeSlotAnswer` from `lib/items/slots` pulled zod into the client. The function now
lives in `lib/items/normalizeSlotAnswer.ts` and the route prints 169.6 KB (docs/decisions/0344,
decision 3). The 360px and keyboard runs for the Test are still not done.
