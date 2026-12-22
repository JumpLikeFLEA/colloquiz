# 0313 — An AI check on writing tasks

Status: decided 2026-12-12. Points 1–4 are the owner's answers in the planning session of that
date; the rest were decided while planning and building. Builds 0225 Decision 13's hooks, with
the deviations named below. Cards WRITE-006..WRITE-010.

## Context

A voice take gets an AI analysis at once (0156). A writing task gets nothing automatic: a
practice task keeps the text in the browser, and a ticked task waits for a person (0225). Every
one of the 66 writing tasks in `authored/courses/*.json` is a practice task followed by a
`self_check` "Compare your text with an example." whose model answer is all the learner gets
(counted with a node walk over `authored/courses/*.json`, 2026-12-12: `writing 66 followed by
self_check 66`, every one with that prompt). The owner finds that unattractive and wants AI
feedback instead.

0225 Decision 13 reserved: a `writing_ai_allowance(user)` function, the result in a table that
stores the text it analysed, the voice pipeline's shape (injected deps, versioned prompts, the
usage ledger of 104, started in `after()`), and named two things to settle: uploading practice
text needs a privacy revision, and the owner must frame the check as feedback, not grading.

## Decisions

1. **Who: every signed-in learner, on any course** (owner), as voice (0156 Decision 2–3). A
   visitor sees a line asking them to sign in for AI feedback. `writing_ai_allowance(user)`
   returns true for any signed-in profile; it is the one place a future plans table plugs in.
   - Rejected: anonymous visitors too (an unauthenticated route that calls Claude invites a cost
     flood, 0156 Decision 9); paid or cohort learners only.
2. **One AI check per task per learner** (owner), as a voice exercise (0261, migration 114). A
   failed check may be retried. A daily cap of 10 checks per learner over a rolling 24 hours,
   voice's number (096), bounds a learner who works through many lessons in one day.
   - Rejected: a few checks per task; unlimited within a daily cap.
3. **Every writing task, practice or ticked** (owner). The check is its own button, independent
   of Send: a learner on a ticked task may check first and then send. On a ticked task the AI
   check sits on the card beside the teacher's feedback when that arrives.
4. **The model answer goes** (owner): the lesson player does not render a `self_check` that
   directly follows a writing task. No content changes; the data, Studio, the export and the
   plain-text export still carry it. The rule follows the switch (Decision 7): while the check
   is off, the example still shows, so a learner is never left with neither. A visitor loses
   the example too; accepted by the owner.
   - Rejected: new draft versions with the block removed (66 lessons to republish); a re-import
     from the authored JSON (would overwrite Studio edits).
5. **Feedback, not grading.** The check returns no score, no mark and no pass. handoff's
   out-of-scope "LLM grading of free writing" stands; this is feedback on writing, framed as
   0156 framed voice. Writing tasks stay outside the lesson score and completion (0225
   Decision 6).
6. **Storage: one `writing_checks` row per check, not keyed by `writing_submissions`**
   (deviation from 0225 Decision 13, which keyed it by submission). A practice answer has no
   submission row, and creating one would put it in front of a linked teacher's review
   predicate. The row stores the exact text analysed (quotes are validated against it, and an
   answer edited later does not break it). Retention: until the account is closed, as written
   answers (0225 Decision 10). No 6-month purge: there is no audio.
   - Not readable by a course author or a teacher yet. A Studio view is a follow-up card with
     its own privacy line.
7. **A switch, `WRITING_ANALYSIS_MODE`, `off` | `on`, default off.** Anything else is off. The
   button and the hide rule both follow it, so the code can ship before the migration and the
   privacy text are live.
8. **What the learner gets**: whether the text answers the task, a short summary, what worked
   (quoted), errors (quoted, with a correction, a category and an explanation) and one main
   error, which lesson expressions they used, an improved version of their own text corrected
   at their level (this is what replaces the model answer), and one goal. English, as the
   voice feedback. The course level reaches the prompt the way it does for voice
   (`analysisLevel`, 0262).
9. **Model and call**: the voice wrapper's call (`beta.messages.parse`, structured output, the
   server-side fallback, the error codes that carry `spent`) is shared, with the schema passed
   in; voice keeps its own wrapper and tests. Default model `claude-sonnet-5-5`, overridable
   with `WRITING_ANALYSIS_MODEL`. Usage goes to `provider_usage_events` as feature
   `writing_analysis`.
10. **Terms of Service unchanged.** Terms section 4 covers AI feedback on voice only. A Terms
    bump needs a `current_terms_version()` migration (0095); the AI check is covered by the
    privacy policy 1.17 and by the "AI feedback … can be wrong" label on the card. Owner to
    decide whether Terms 1.4 follows.

## Deploy order

1. Privacy policy 1.17 and subprocessors 1.10 published (WRITE-006). A material change by 0095:
   the in-app notice of Terms §10 goes out before the switch is turned on.
2. Migration 129 through the hosted-apply gate (WRITE-007).
3. The code pushed (WRITE-008..010), with the export (WRITE-009) in the same sitting as step 2.
4. `WRITING_ANALYSIS_MODE=on` in Vercel (owner).

## Decided while building the card (WRITE-010, 2026-12-12)

11. **The hide rule is "the next block".** `lib/writing/hiddenExample.ts` drops a `self_check`
    only when it is the block directly after a writing task; one with anything between is the
    author's own and stays. All 66 authored pairs are adjacent (Context). Applied in the player
    when the page hands it a check context, which happens only while the switch is on and the
    lesson has a writing task, on the lesson page and the author's preview alike.
12. **The preview shows what a visitor sees**: the sign-in line, no button. An author testing the
    check does it on the published lesson, signed in.
13. **The result is not interactive.** Errors and strengths are marked in the text but not
    tappable (the voice transcript's buttons); every error is listed in full under "One thing to
    fix", so nothing depends on tapping a phrase. Strengths are listed with their notes under
    "What worked", the one field voice shows only through marks.
14. **Retry is a new POST.** A failed row frees the task's slot (migration 129), so "Try again"
    asks for a new check; a done row whose result does not read says so and offers nothing, since
    its slot is taken.
15. **The check is bundled with the writing card, not a chunk of its own.** Loaded with
    `next/dynamic`, it split one of every lesson page's first-load chunks in two, +2,228 B on a
    lesson with no writing task, over the 269 KB budget; imported statically it costs those routes
    +280 B (measured, docs/ui-decisions.md WRITE-010 entry). The cost moves to lessons that have a
    writing task, which already load the card's chunk.

## Migration 129 on hosted (2026-12-12, owner: privacy policy approved, "apply the migration")

Through the hosted-apply gate, every item:
1. Local: 129 applied twice, exit 0 both times (only the `IF NOT EXISTS` notices). Verify scripts,
   each exit 0 with its PASS line and no FAIL or ERROR: 129 ("full protocol, 65 cells"), 104 (the
   ledger whose constraint 129 widens), and the 25 earlier ones that cover `delete_my_account`
   (076, 077, 079, 080, 082, 084, 086, 087, 090-094, 096, 098-103, 109, 112, 119, 125, 126).
   `npm run check` exit 0; `npm test` 297 files, 3,408 tests passed.
2. Print rule: latest migration 129_writing_checks.sql; latest `delete_my_account` body before it
   126_lesson_listens.sql (127 and 128 do not re-emit it); 129's body is 126's plus one line.
3. Hosted, read-only before: latest applied 128 (125-128 present); lessons, lesson_versions,
   courses, lesson_listens, provider_usage_events, profiles.deleted_at and `_lesson_access_at`
   present; `delete_my_account` one function, with 126's lesson_listens line and no
   writing_checks; writing_checks and the six new functions absent; the feature constraint
   voice_analysis | course_import, rows voice_analysis 31, course_import 2.
4. Not destructive: no DROP TABLE / COLUMN or TRUNCATE; every DELETE and UPDATE is inside a
   function body; the constraint only widens, and every existing row is in the wider set.
5. `db query --linked -f supabase/migrations/129_writing_checks.sql` exit 0, then `migration
   repair --status applied 129 --linked` ("[129] => applied"); history 126, 127, 128, 129.
6. After: writing_checks present with RLS on and one policy, 0 rows; the six functions present;
   `delete_my_account` holds the writing_checks line; the constraint includes writing_analysis.
   A one-line DO block raising "PASS-129 FAIL: probe" exits 1 with that message (the CLI prints
   no NOTICE, 0279's precedent), then `db query --linked -f supabase/verify/129_writing_checks.sql`
   exit 0. Afterwards: v129 courses 0, `@verify.test` users 0, writing_checks 0, p129
   entitlements 0, provider_usage_events still voice_analysis 31, course_import 2.
7. No surprise beyond one: a multi-line probe query returned an empty row; the same probe as
   single-line queries returned every column, and those are the figures above.

## Changed after the first real checks (owner, 2026-12-12): check-v2

16. **Spelling, punctuation and capital letters are not listed as errors** (owner): the courses
    work on grammar, structure and words. The level rules lose their spelling clauses, `other` is
    "anything else that is not spelling or punctuation", and the Never list names them, with one
    exception: a misspelling that makes another real word and changes the meaning ("a big hose")
    is listed as vocabulary. `improved` still corrects them silently (owner's answer, same day):
    the corrected text has no typos, though the learner is not told about each one.
17. **At A2 the feedback is in Russian** (owner): `summary`, strength notes, explanations and
    `goal`; quotes, corrections, `improved`, `better` and expressions stay English. The result's
    box follows (owner's answer): its label, headings and disclaimer are Russian for a result
    stored with level A2 (`checkResultCopy`), an exception to 0080 Decision 5 inside that box. The
    button and the states before a result stay English: the level is known only once the check is
    done. The Russian must not assume the learner's gender (added after the first A2 run wrote «Ты
    написала»; the second run had no gendered verb but hedged with «был(а)», now named too), and
    English words inside it go in «» (the second run's explanations were cut off right before a
    quoted English word: an assumption that a straight `"` closed the JSON string, not verified). Wider than voice's first-v3, which puts only
    the explanations in Russian and is not live.
18. **Upgrades at B1 and B2** (owner's wording, prompt item 9): up to two correct but plain
    phrases, each with a better version and a note phrased as an option. `validate.ts` enforces in
    code what it can: none at A2 or off task, at most two, none overlapping an error or in a
    sentence that has one, none that only repeats the words. `improved` never applies them; the
    goal may build on one when there are no errors. Shown after the corrected text, in violet,
    never struck through or marked in the learner's text. A stored check-v1 result reads as having
    none. The stored shape stays `v: 1` with an added field, so no migration.
19. **check-v2, not an edit of v1**: local checks already record check-v1. v2 was edited once more
    (Decision 17's gender line) before any check-v2 row was kept: the run's rows were deleted and
    the hosted table does not exist yet.

First real checks (local stack, `scripts/writing-check-real-run.ts`, claude-sonnet-5-5, two calls,
4,332 instruction tokens cached once): an A2 text got four errors in Russian, the typos ("wether",
"i") unlisted but fixed in `improved`, "hose" listed as vocabulary, no upgrades; a B1 text got one
error ("said me to"), "becuase" unlisted but fixed, and one upgrade in a sentence without an error
("I was very tired" → "I was exhausted", the lesson's expression), not applied in `improved`.
Observed, not fixed: the A2 `improved` left the last sentence without its full stop (the
second run added it). Second A2 run, after the gender line: no gendered verbs, «был(а)» once,
three of four explanations cut off before an English word ("…нужно прошедшее время:").
Third A2 run, after «» and «был(а)»: every explanation whole, every English word in «», no
gendered form ("В тексте понятно, как прошли выходные…"), `improved` with its full stop, 360/360.
Observed, not fixed: its goal asked for two things ("…и добавь «It was fun»").

## Changed (owner, 2026-12-22): honest feedback, check-v3 (WRITE-012, ad hoc)

The owner: the feedback is "very positive and texts back 'Good job' even if the answer was totally
off. It still has to be motivating, but without lying." The bar: a text that misses the task is
told so in the headline and the first line of the summary, no result opens with praise the text
did not earn, a good text still hears that it is good, and every result ends with one doable next
step. Brief: `prompts/writing-analysis/write-012-honest-feedback.prompts.md`.

Where the praise came from (re-checked against 0a3d306): the headline is not the model's.
`WritingCheckResult` showed "Nice work!" / «Отличная работа!» for every `on_task` result and "Good
start! Now finish the task" for every `partly` one, however many errors; check-v2 asked the
summary to "say what came across well" and for "usually one to three" strengths.

20. **check-v3** (`prompts/writing-analysis/check-v3.md`, the owner's text; check-v2 unchanged).
    An "Honest and motivating" block (no general praise in any field, motivate with facts);
    `task_fit` judged on content only, with a rule for each doubtful case (a shared theme is
    `off_task`; one answering sentence is `partly`; never a better value to be kind); a summary
    per `task_fit` that opens with what the text does or does not do; `strengths` may be empty,
    each passing three checks; the goal of a `partly` text is the missing part. Output schema,
    stored shape and `validate.ts` unchanged: no migration. Edited twice after the first runs,
    before any row recorded check-v3 (the runs' rows were deleted, hosted never touched), with
    the owner's wording each time: (a) no past-tense verb about the learner in Russian, in a
    retelling or in advice; two A2 summary examples; the summary never says the text is correct
    or counts errors; the goal asks for one thing, about the next text; (b) quote the learner's
    English in «» instead of retelling it in Russian; a goal about length asks only for the
    length. From the first kept row on, a change is check-v4.
21. **Fifteen fixed headlines** (the owner's English, a Russian draft at A2 for the partner):
    no errors, one error, has errors, partly, off task, three variants each. The off-task line
    replaces "This text doesn't answer the task" inside the muted card. Chosen by
    `lib/writing/analysis/headline.ts` from stored fields only, so old results get them too:
    - `partly` and `off_task` from `taskFit`;
    - "no errors" (0 listed) and "one error" (1 listed) only when the listed corrections,
      applied to the checked text by their spans, give `improved`. Compared ignoring case,
      whitespace and punctuation (punctuation becomes a space, so "icecream" and "ice cream"
      differ), apostrophes kept with curly and straight alike ("dont" and "don't" differ)
      (owner). Otherwise, an empty `improved` or overlapping spans: "has errors". This catches
      a spelling fix made only in `improved` and an error `validate.ts` dropped;
    - two or more listed errors: "has errors";
    - the variant is FNV-1a of the check id mod 3, so a reload and Studio draw the same line;
      "has errors" with fewer than two listed errors is always variant 0, "Well done, you've
      covered everything! Now let's polish the language.", the one line that promises no list
      (owner).
22. **The headline is worded on the server.** `npm run budget:local` before the change:
    `/courses/future-imperfect/applied-practice` 304,129 B of 297 KB (304,128 B), already 1 B
    over at 0a3d306. Thirty lines in the writing card's chunk would not fit, so (owner's
    fallback, approved in advance) `lib/alliengll/writingHeadlineCopy.ts` holds them,
    `lib/writing/analysis/headlineText.ts` adds the chosen headline to the view on the lesson
    page, `GET /api/writing/checks/<id>` and Studio's detail page, and the card draws what it is
    sent. `.next/static` holds none of the new lines (grep, 0 files each).
23. **The headline in two parts** (owner): on-task and partly draw the first sentence at
    `text-lg font-bold` and the rest at `text-base font-medium` on the next line, in one h4; the
    server sends `{ lead, rest }`, never split in the browser; every one of the 30 lines splits
    into a sentence and a non-empty rest that join back (tested). The off-task card keeps one
    `text-sm font-semibold` line.

Figures, all local stack, `scripts/writing-check-real-run.ts`, claude-sonnet-5-5, every call `ok`,
cleanup 0 courses, checks and users left:
- check-v2 baseline, 8 cases: `task_fit` as expected 8 of 8; the A2 summaries used a masculine
  past about the learner in 4 of 4 («ты делал», «что ты делал дома», «куда ты ходил» twice);
  v2's own notes and summaries carried praise ("Good use…", "Nice contrast…", "Good
  sentence:…", "It is a nice text"). Instruction 4,504 tokens, cached once.
- check-v3 as given, 8 cases: `task_fit` 8 of 8; no general praise; gendered 2 of 4 A2 results
  («куда ты ходил… что чувствовал и что делал», «ты пишешь, что остался дома»); `good`'s
  summary said "Your text has no clear errors" under "Spot on! … correct.". 5,693 tokens.
- After edit (a), good, missing-part, many-errors ×3, too-short ×3: `task_fit` 8 of 8; no
  praise (37 fields); many-errors 3 of 3 clean; too-short «ты остался дома» in 2 of 3, and two
  asks joined with «и» in 2 of 3 goals. 6,051 tokens.
- After edit (b), too-short ×3, too-short-2 ("I visited my grandmother.") ×3, many-errors,
  missing-part: `task_fit` 8 of 8; no praise (29 fields); no Russian sentence with «ты» and a
  past-tense verb (the script's flag, then read in full); every too-short summary quotes the
  learner («I stayed at home.», «I visited my grandmother.»); every goal one ask («В следующем
  тексте напиши не меньше трёх предложений.» ×6). 6,181 tokens.
- The silent-fix rule fired once in the 20 on-task and partly v3 results: a many-errors run
  listed three errors and `improved` also fixed "we go home and watch film" (has errors either
  way; whether the model left it out or `validate.ts` dropped it, the row cannot tell).
- 360px (`WRITING_LOCAL_RUN_HEADLINES=1 scripts/writing-check-local-run.ts`, the longest line of
  each result, A2 and B1, light and dark): `scrollWidth/innerWidth` 360/360 everywhere; the lead
  1-2 lines, the rest 1-3; `npm run viewport360` 360/360 for both learners. Unsplit, the longest
  lines took 4 lines at `text-lg font-bold` in the 212px column, taller than the summary.
- `npm run budget:local` (Supabase http://127.0.0.1:54321), applied-practice: 304,129 B before,
  304,127 B with the server headline, 304,129 B with the first split, 304,128 B of 304,128 after
  trimming the card's code (both spans always drawn, the off-task line joined in JSX). 0 B left.
  true-or-false 275,303 -> 275,302 B, every other route unchanged. One run's `/courses` timeout
  and `/purchase` 500 did not repeat on the same build; the log holds no error behind the 500.

The Russian headlines await the partner's review (listed in the WRITE-012 commit message and the
ui-decisions entry).

## Revisit when

- A plans or subscription decision exists: `writing_ai_allowance` reads it.
- Learners ask to check again after fixing their text (Decision 2).
- A teacher wants the AI check beside a sent answer in Studio (Decision 6).
- The notebook should keep fixes from writing checks (its FKs are voice-only, migration 112).
- A lesson route needs a byte: applied-practice has 0 B of its budget left (Decision 22).
- A Russian summary again uses a past-tense verb about the learner. The owner ruled out another
  wording round for it (2026-12-22); the option named is a check in code: find «ты» with a
  past-tense verb in an A2 result and ask the model once more.
- The partner rewords the Russian headlines (Decision 21).
