# Prompt: writing feedback that motivates without lying (check-v3)

Written in a project thread on 2026-12-22 against commit 0a3d306. Paste into
Claude Code in the Colloquiz repo, with `check-v3.md` (same folder as this file)
saved as `prompts/writing-analysis/check-v3.md`.

**Checkpointed: three phases, a STOP after each.** Do not run with `--no-approval`.

Ad hoc, no board card. Headlines updated by the owner on 2026-12-22, 7:55 PM.

The bar: **a text that misses the task is told so in the headline and the first
line of the summary, and no result opens with praise the text did not earn. A good text still hears that it
is good, and every result ends with one doable next step.**

## Why (re-check each pointer first)

Owner, 2026-12-22: the feedback is "very positive and texts back 'Good job' even
if the answer was totally off. It still has to be motivating, but without lying."

1. The praise line is not written by the model. `WritingCheckResult.tsx` shows
   `copy.headlines.onTask` ("Nice work!" / «Отличная работа!») for every `on_task`
   result, however many errors it has, and `copy.headlines.partly` ("Good start!
   Now finish the task" / «Хорошее начало! …») for every `partly` one
   (`lib/alliengll/writingCopy.ts`).
2. The off-task card has no praise. So an off-target text that got praise was
   judged `on_task` or `partly`. check-v2 allows `off_task` only when the text
   "does not answer the task at all", and puts a text that "drifts away" in `partly`.
3. check-v2's `summary` says "Say what came across well" with no exception outside
   `off_task`, and `strengths` says "Usually one to three".

Read decision 0313, the WRITE-010 and check-v2 entries of `docs/ui-decisions.md`,
0302 and 0262 Decision 1. No score, grade or error count is added (0313 Decision 5).

## Phase 1: baseline on check-v2 (needs the owner's yes: real calls, costs money)

Extend `scripts/writing-check-real-run.ts` with the cases below, each with a
`name` and an expected `task_fit`, and a filter by name beside
`WRITING_REAL_RUN_LEVELS`. Print expected and actual `task_fit`, the headline,
`summary`, `strengths` and `goal`. Run all of them on check-v2, still the live version.

| Name | Level | Task | Text | Expected |
|---|---|---|---|---|
| good | B1 | Write about a busy day at work or school. | Yesterday was very busy. I had four meetings before lunch, and then my manager asked me to finish a report. I ran out of time, so I finished it at home. I was exhausted, but I was happy with the result. | on_task |
| many-errors | A2 | Write 3-5 sentences about your last weekend. | Last weekend I go to park with sister. We was happy. We not eat ice cream because it cost much. After we go home and watch film. | on_task |
| missing-part | B1 | Write about a film you saw. Say what it is about and why you liked or didn't like it. | I saw a film about a man who lives alone on Mars. He grows potatoes and waits for a ship. | partly |
| too-short | A2 | Write 3-5 sentences about your last weekend. | I stayed at home. | partly |
| wrong-topic | B1 | Write about a busy day at work or school. | My cat is called Tom. He is grey and very funny. He sleeps on my bed every night. | off_task |
| same-theme | B1 | Write about your last holiday. | Holidays are important for everyone. People need to rest because work is stressful. | off_task |
| wrong-topic-a2 | A2 | Write 3-5 sentences about your last weekend. | I have a big family. My brother is a doctor. I like pizza. | off_task |
| random | A2 | Write 3-5 sentences about your last weekend. | hello yes good table go go | off_task |

STOP with the printed results.

## Phase 2: check-v3 and the headlines

1. Add `prompts/writing-analysis/check-v3.md` as given and set
   `CHECK_INSTRUCTION_VERSION` to `"v3"`. Do not edit check-v2. The output schema,
   the stored shape and `validate.ts` do not change, so there is no migration.
2. Replace the fixed headlines with the owner's list. Each result has three
   variants. The English wording is the owner's: copy it exactly. The Russian is a
   draft for the partner's review; it uses no gendered form about the learner. At A2
   the check leaves small errors out on purpose (articles, prepositions), so the
   Russian "no errors" lines do not say that there are no mistakes. Keep that.

| Result | English | Russian (A2) |
|---|---|---|
| Complete, no errors | Excellent work! Everything's covered, and there's nothing to fix. | Отличная работа! Всё, что нужно, в тексте есть. |
| | Spot on! Clear, complete and correct. | В точку! Всё понятно, и всё задание раскрыто. |
| | Brilliant! That's exactly what the task asked for, without a single mistake. | Блестяще! Именно это и нужно было в задании. |
| Complete, one error | Great job! There's just one small thing to fix. | Отлично! Осталось исправить одну мелочь. |
| | So close to perfect! Just one detail to correct. | Почти идеально! Осталось поправить одну деталь. |
| | Really well done! Fix one little thing and it's flawless. | Очень хорошо! Исправь одну мелочь, и будет идеально. |
| Complete, has errors | Well done, you've covered everything! Now let's polish the language. | Здорово, в тексте есть всё, что нужно! Теперь поработаем над языком. |
| | Good job! Your ideas are all there. Here's what to fix. | Хорошая работа! Все мысли на месте. Вот что исправить. |
| | Nice work on the task! Let's look at a few details. | Задание получилось! Давай посмотрим на детали. |
| Partly complete | Good work so far! Here's what's still missing. | Хорошо получается! Вот чего ещё не хватает. |
| | You're on the right track! There's a bit more to add. | Ты на верном пути! Осталось кое-что добавить. |
| | Nice, this part works well! Now let's add the rest. | Эта часть получилась! Теперь добавим остальное. |
| Off task | Thanks for your answer! Let's go back to the task, though. Here's what it asks for. | Спасибо за ответ! Но давай вернёмся к заданию. Вот что в нём нужно. |
| | Thank you for sharing this! It's a little off topic, so let's take another look at the task. | Спасибо, что делишься! Это немного не по теме, поэтому давай ещё раз посмотрим на задание. |
| | Thanks for writing! This went in a different direction, so let's try the task once more. | Спасибо за текст! Он ушёл в другую сторону, поэтому давай попробуем задание ещё раз. |

   **Choosing the result**, in a small pure function with tests. It uses stored
   fields only, so old results get the new headlines too:

   - `off_task` and `partly` come from `taskFit`. The off-task headline replaces
     `offTaskHeading` for writing; the off-task card keeps its muted look, with no
     marks or strengths. Voice has its own copy and does not change.
   - "No errors" and "one error" make a promise about the whole text, but the check
     fixes spelling and punctuation in `improved` without listing them, and
     `validate.ts` drops an error it cannot quote. So apply the listed corrections
     to the learner's text (by their spans) and compare it with `improved`, ignoring
     only differences in whitespace. If they match, use "no errors" for 0 listed
     errors and "one error" for 1. If they differ, or `improved` is empty, use
     "has errors".
   - With 0 listed errors and a silent fix, always use "Well done, you've covered
     everything! Now let's polish the language.": the other two promise a list that
     is not on the card.
   - Two or more listed errors: "has errors".

   **Choosing the variant**: by a stable hash of the check id, so the headline is the
   same after a reload and in Studio. Pass the id to `WritingCheckResult` from the
   card and the Studio page. Never `Math.random()`, never the clock.
3. Update the tests that expect "Nice work!" and "check-v2". Test
   each of the five results in both languages, all three variants reachable, the
   same id giving the same variant, a typo fixed only in `improved` (never "nothing
   to fix", never "one small thing"), and an error dropped by `validate.ts`.
4. The headlines are now one to three sentences. Measure the longest variant of each
   result at 360px, light and dark, in both languages. If it reads heavy at
   `text-lg font-bold`, propose a fix in the plan; do not shorten the wording.
5. `npm run check && npm test` exit 0. STOP with the plan before writing code, and
   again with the diff.

## Phase 3: the same cases on check-v3 (owner's yes again)

Run Phase 1's cases on check-v3 and print v2 and v3 side by side. Accept when:

- every `task_fit` matches the table;
- no field written by the model contains general praise (the headline already carries it: "Good job", "Great", "Well done", «Молодец», «Отлично»…);
- each partly and off_task `summary` names the missing or requested thing;
- the headline matches the result, and the summary under it does not repeat it;
- `good` still gets at least one specific strength and does not read cold;
- `many-errors` is not scolded: its summary says what the text tells the reader;
- at A2 the Russian has no gendered form about the learner, and no explanation is cut off.

If a case misses, show it and propose the wording change; do not tune silently.
check-v3 may be edited until a kept row records it; after that a change is check-v4.

Then add a dated section to decision 0313 (the owner's words, the changes, the
printed figures), a `docs/ui-decisions.md` entry and its index line, and list the
new Russian lines for the partner's review. Commit. Do not push. STOP.

## Out of scope

- Voice feedback. Its first recordings without a goal also open with a fixed
  "Nice work!" (`lib/voice/analysis/headline.ts`).
- The one-check-per-task limit (0313 Decision 2).
