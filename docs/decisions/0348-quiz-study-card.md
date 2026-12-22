# 0348 — Quiz Study: a card with the lesson sentence

2026-12-22, VIS-011 (#437), worked with `--no-approval`. Built to 0345 decision 1 and the owner's
canvas (https://claude.ai/artifact/U32pJpss3FqzJ6k3NhMC9g, page "В стиле Floyd": `Study.dc.html`
and `StudyBack.dc.html`, read 2026-12-22). Supersedes the card of VOC-008 (0342) on the same route;
the round rules, the box writes and the seeded order of 0342 are unchanged. No schema change: the
read is still `my_vocabulary(p_quiz => true)`, whose rows carry `meaning` and `example` since 143
(VOC-013), and each answer is still `vocab_set_box` (136).

## What was built

- `lib/notebook/vocabulary.ts` reads `meaning` and `example` (blank or missing is null). The
  notebook's screen and its exports do not use them (VOC-014's part).
- `lib/quiz/studyFront.ts` (tested): `studySentence` marks the phrase in the saved sentence with
  the Test's `gapSplit` (0336's rule: exactly once, at word boundaries, no inflection), shows a
  sentence the rule cannot mark unmarked, and gives null with no sentence; `studySource` is the
  lesson title, else the course title, else none. It runs in `getStudyData` on the server, so the
  Test's module never reaches the Study player's bundle.
- `lib/quiz/study.ts` (tested): a card carries `sentence`, `source`, `meaning` and `example`; the
  state keeps the round's answers in order (`results`, for the dots); the last card of a round with
  cards still being learned stops on `roundOver`, and `nextRound` starts the next round from there
  (before, the next round began at once); `flip` turns the card either way, and `answer` needs the
  back.
- `StudyPlayer.tsx` (rewritten): the canvas's card, stack, dots, round pause and end card.

## Token mapping (no new colour, no canvas hex)

| Canvas | Token |
|---|---|
| Front face (#FFFFFF), ink border (#1D1A38) | `--card`, `--ink` |
| Back face (#E9E3FD) | `--brand-subtle` |
| Marked phrase (#E9E3FD, underline #5740D1) | `--brand-subtle`, `--brand` |
| Example box (#FFFFFF) | `--card` |
| Stack: yellow card (#FBE673) | `--highlight` |
| Stack: violet card (#CDC2F7) | `--brand` mixed 35% into `--card` (`color-mix`, opaque) |
| Source pill (#1D1A38, white text) | `--ink`, `--paper` |
| Dots: known (#5740D1), still learning (#FBE673), to come (#FFFFFF) | `--brand`, `--highlight`, `--card` |
| Round pause and end card (#FBE673) | `--highlight`, `--highlight-foreground` (Match's end card, 0347) |

The card's colour line asks that red be the destructive token and green the success pair: the
canvas's Study draws neither, so neither is used, apart from the existing save-failure line
(`--destructive-text`, as 0347 decision 4).

## Decided unattended

1. **The all-known copy is not the canvas's.** The canvas says "All 3 words will come back later,
   so you don't forget them." Nothing brings a known word back today: the deck is the words at box
   0, and resurfacing is out of scope until VOC-011 (Leitner) is decided (docs/handoff.md, "Product
   thesis"). The title is the canvas's ("You know them all" / «Вы знаете их все»); the line says
   what is true: "N words marked known. Study again plays every word and resets nothing: the ones
   you mark Still learning come back." / «N слов отмечено как знакомые. …».
2. **The end keeps the Test and Back to the Quiz** beside Study again (the canvas draws one
   button), as Match's end card does (0347 decision 8).
3. **The round pause is the canvas's**: "Round N is done", "Still learning: a, b" (the phrases in
   the order answered), "Start round N+1"; RU «Круг N пройден», «Ещё учу: …», «Начать круг N+1». A
   reload during the pause resumes with the cards at box 0, which are exactly those (0342 decision 2).
4. **The card is as tall as its taller face**, at least 288px (320px from `sm`, the canvas's
   height): both faces share one grid cell, so a 100-character translation with a meaning and an
   example grows the card instead of overflowing it. A phrase over 24 characters and a translation
   over 40 step down one size in the display face.
5. **A new card starts on its front with no turn.** The rotating face is keyed on the round and the
   answer count, so after an answer the next card does not turn back from its back (which would
   show its translation for a moment); the canvas does the same with `anim: false`.
6. **The card flips back on a second tap**, as the canvas's does; 1 and 2 answer only from the back.
   Space and Enter on the focused card are the button's own; elsewhere on the page the window
   handler flips.
7. **The accessible name is the side shown** (front: phrase, sentence, "Flip the card"; back:
   translation, meaning, example), the hidden face is `aria-hidden`, and the polite status region
   announces "Russian: translation. meaning. example" when the back appears.
8. **The key badges (1, 2) show from `sm`**; a phone has no number keys to press. The old keys line
   under the card is gone: the flip hint names Space.
9. **Dots wrap** in their middle column when a round is long, rather than being capped.
10. **The ▶ is not rendered** (no clip before VOC-004), as 0342 decision 1.

## Fixture

`scripts/seed-local-fixtures.ts`: four of the quiz learner's words carry a meaning, three an
example, set on every seed run, so the back is measured with both, one and neither, and with the
longest translation. The local stack was missing 142 and 143; both were applied locally
(`docker exec … psql`), and 143's verify script printed `PASS-143 PASS: 143 full protocol, 114 cells`.

## Measured

See docs/ui-decisions.md ("Quiz Study redesigned: a card with the lesson sentence").

## Revisit when

- VOC-011 (Leitner) brings known words back: the canvas's all-known line becomes true.
- VOC-004 gives words a clip: the ▶ on the front, top right.
- Learners ask to skip the round pause.
