# 0341 — The Quiz entry on My learning and the hub at /my/quiz

2026-12-21, VOC-007 (#428), worked with `--no-approval`. Built to the VIS-009 design (0336, the
ui-decisions entry "Vocabulary and Quiz design picks"). No schema change: both reads are
`my_vocabulary(p_quiz => true)` (migration 136).

## What was built

- `/my` gains one call, `my_vocabulary({ p_quiz: true, p_limit: 1 })`, whose `total` is the count of
  words the Quiz can play (in the rule, with a translation). It is a courtesy read (`failSoft`): a
  failure leaves the card out. With 0 words the card is the dashed invitation to highlight words;
  with words it is the Quiz card and "Open the Quiz".
- `/my/quiz` reads `my_vocabulary({ p_quiz: true, p_limit: 1000 })` once: the page is the learner's
  whole Quiz set (the cap and the clamp are both 1,000), so the count under a chip is exact. A reply
  with a next page fails the page, as the export does (0334 item 8). Course chips are links
  (`?course=`, allow-listed against the chips), so there is no client JS. Zero playable words goes
  back to `/my`.
- `lib/quiz/modes.ts`: Study 1, Test 4, Match 6, counted on distinct translations after
  `normalizeSlotAnswer` (0014, the comparison 0336 uses for distractors), so "Дом." and "дом" count
  once. `modeState` says why a mode is off: `needs_words` ("Needs 4 words: save 1 more") or
  `not_built`.

## Decided unattended

1. **Mode routes that do not exist yet.** The three buttons are links to `/my/quiz/study`, `/test`
   and `/match`, which are VOC-008 to VOC-010's. Until a card builds its route, `QUIZ_MODE_BUILT`
   keeps that mode off and the card says "Coming soon" beside its other line, rather than shipping a
   link to a 404. Each of those cards flips its own flag in the commit that adds the route.
2. **The entry counts playable words, not all words.** "With no words" in the card means no word the
   Quiz can use: a learner with only long own notes or untranslated words sees the invitation, since
   the Quiz would have nothing to play.
3. **One course at a time.** The design draws one active chip; `?course=` holds one id. A second
   chip is not a union.
4. **Match's meta line** says the best is kept in this browser instead of the canvas's "Your best:
   0:41": the best lives in browser storage per filter (0331 E) and is VOC-010's, so the hub, a
   Server Component, cannot know it. Study's meta is the playable count, since a box count would
   need a column the hub does not read.
5. **`normalizeSlotAnswer` is exported** from `lib/items/slots.ts` (it was module-private). Nothing
   else changes there.
6. **The counts shown differ.** A chip's number is `my_vocabulary`'s word count (0334 item 5); the
   modes' minimums use distinct translations. Two words with one translation make a chip say 2 and
   the modes see 1.

## Budget

`/my/quiz` is a new English route, added to `scripts/budget.ts` at 174 KB: 170,556 B (166.6 KB) on the local stack (http://127.0.0.1:54321). `/my` is 174,504 B before and after.

## Revisit when

- A mode route is built (flip its flag; VOC-008 to VOC-010).
- Learners want several courses at once (decision 3).
- The chip count and the mode minimum disagree often enough to confuse (decision 6).
