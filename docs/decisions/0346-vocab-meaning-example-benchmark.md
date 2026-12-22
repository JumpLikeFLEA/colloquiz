# 0346 — Vocabulary meaning and second example: the benchmark, and the plan's open items

2026-12-22, VOC-013 (#435). The owner approved the plan and the benchmark spend the same day and
took the session's recommendation on every open item ("go with your recommendations"). The
instruction and the numbers below wait for the owner's sign-off before anything goes live (the
0261 and 0335 precedent).

## Decided at the plan (owner, 2026-12-22)

1. **The backfill sends the known translation, never a learner's.** For a word whose translation
   came from the course list (source `author`) or an earlier call (`ai`), the request carries
   `<translation>` beside the phrase and the sentence, so the meaning and the example describe the
   same sense; the answer's translation is discarded. A word whose translation is the learner's own
   (`learner`) is sent with phrase and sentence only. A course-list or model translation is not the
   learner's data.
2. **No learner edit path for the two fields in this card.** The source CHECK allows `learner`, but
   `vocab_edit` does not take them (the card: no new write path from a user session). A phrase edit
   clears an AI meaning and example, and the sweep fills them again.
3. **The sweep is permanent, not a one-off backfill.** Every word whose translation came from the
   course list or the cache, and has neither field, is filled by the nightly sweep under the same cap.

## Method

- **Set:** 30 rows of the 0335 set (`authored/bench/vocab-translation-set.json`, gitignored: it
  quotes the partner's courses), listed in `scripts/vocab-bench-meaning.ts` (`IDS`): 7 idioms, 7
  phrasal verbs, 6 words with several meanings (two pairs: `miss`, `date`), 4 plain, 2 typed with no
  sentence, 2 typos, 2 rude words. The Russian rows are left out: production never sends Cyrillic
  (0335).
- **Two modes per row:** `free` (phrase and sentence, as a learner's save sends it) and `known`
  (plus `<translation>`, as the sweep sends it; the translation is the row's hand-written `expect` up
  to its first " / " or " (", never a model's).
- **Model:** Claude Haiku 5.5, thinking disabled, effort low, structured output
  `{translation, meaning, example}`, the instruction as a cached system block (0335's setup).
- **The stored-value rules are applied in the script**, as `lib/vocabulary` will apply them: meaning
  1..60 characters on one line, no Cyrillic; example 1..120 characters on one line, containing the
  phrase at word boundaries (case and apostrophe folded), not the saved sentence. A failing value is
  dropped, never truncated.
- **Grading** is the session's, from `authored/bench/meaning-v2/answers.md` and
  `meaning-v3/answers.md`: **wrong** (a wrong sense, the sentence's negation folded into the
  meaning, an ungrammatical example) or **ambiguous** (right sense, poor form). The owner reviews it
  below.

## Runs (printed by the script)

| run | mode | calls | failed | output tok / call | meaning dropped | example dropped | total USD | per 1,000 words | p50 / p90 ms |
|---|---|---|---|---|---|---|---|---|---|
| v2 | free | 30 | 0 | 52.4 | 0 | 6 | 0.001529 | 0.051 | 1131 / 1314 |
| v2 | known | 30 | 0 | 53.2 | 0 | 4 | 0.001419 | 0.0473 | 1098 / 1192 |
| v3 | free | 30 | 0 | 48.7 | 2 | 3 | 0.001648 | 0.0549 | 1141 / 1209 |
| v3 | known | 30 | 0 | 49.8 | 1 | 3 | 0.001492 | 0.0497 | 1086 / 1191 |

The benchmark cost $0.006088 (v2 $0.002948, v3 $0.00314). The `free` runs include the cold cache
write (v2 1437 tokens, v3 1854).

**Against VOC-003** (0335, Haiku v1 over 100 rows): 1369 output tokens, 13.7 a call, $0.0213 per
1,000 words. v3 adds about 35 output tokens a word (48.7 and 49.8 against 13.7) and costs
$0.0497–0.0549 per 1,000 words, 2.3–2.6 times v1. That is $0.00005 a call, under 0332 section 5.3's
revisit line (three times $0.00004).

## What v2 got wrong, and what v3 changed

v2 (`prompts/vocab-translation/translate-v2.md`):

- **Wrong, kept:** `free` 18 "nail them" translated "наповал"; `free` 22 example "I'll pick up you
  from the station"; `free` 98 "fucked up" defined as an action ("to ruin something badly") where
  the sentence has a state; `known` 57 "mean it" defined as "to say something without really
  intending it" (the sentence's negation folded in); `known` 98 the meaning an action against the
  translation "хреново".
- **Example dropped for an inflected phrase:** 18 ("nail the interview", "nailed it"), 23 "worked
  out", 36 "answers back", 43 (no "date" at all). The two typos' examples were dropped by design.

v3 (`translate-v3.md`) adds: define the phrase, not the sentence (no negation folded in); keep the
strength and the part of speech; do not narrow the sense; the three fields describe one sense; never
change the phrase's form, with worked examples; never "pick up him".

v3, graded:

| mode | wrong, kept | ambiguous | example dropped (not typos) | too long | off-level |
|---|---|---|---|---|---|
| free | 1: 23 "work out" meaning "to fail to happen as planned" (negation still folded in) | 18 example "nail them in the exam" (no referent for "them"); 22 meaning "by car" (the sentence is the airport, so not wrong); 36 example "answer back to your teacher" | 1: 30 "keeps cutting out" | 0 (longest meaning 56, example 84) | 0 |
| known | 1: 98 example "The whole plan went fucked up" (ungrammatical) | 18 example "nail them on the test"; 43 meaning "a new date for doing something" | 1: 41 "missed" | 0 | 0 |

The two typos: v3 returns no meaning and no example for "recieve" and "definately" in `free` mode,
and no example in `known` (one `known` example spelt the word correctly and was dropped by the
rule). The translation is still given, as v1 does. The Study card draws no empty box (VIS-011).

## What it shows

1. **One call is enough.** The meaning and the example ride on the translation call for about 35
   output tokens; no second call per word.
2. **The drop rule does its job.** The inflected and misspelt examples that the model wrote against
   the instruction were all dropped by the word-boundary check, never stored.
3. **v3 has 2 wrong, kept values in 60 answers.** One meaning folds a negation in, and one example is
   ungrammatical. Neither is a wrong sense of the word itself.
4. **v3 translations are no worse than v1 on these 30 rows**, and better on 18, 57 and 98. This set
   does not re-measure the other 70 rows of 0335 under the new system block. That is an
   assumption, not a measurement.

## Options for the owner

- **A. Haiku 5.5 with v3.** Recommended. About $0.05 per 1,000 words, 2 wrong values in 60.
- **B. v3, but the sweep only, never on save.** The translation call on save stays v1; the sweep
  adds meaning and example later. This is cheaper per save, but a second call per word, which the
  card rules out.
- **C. Another revision.** Aimed at the two remaining faults (negation, grammar), with another 30-row
  run (~$0.003).

## Decision

**A: Haiku 5.5 with v3** (owner, 2026-12-22: "yes, Haiku with v3"). The owner signed off on the
instruction and the numbers above.

## Built (2026-12-22)

- **Migration 143** (gated to hosted the same day; evidence on #435): the columns, the insert
  trigger that copies list and cache values on save, the `extras` claim kind sharing the
  translation's daily cap, `vocab_fill_extras`, `vocab_pending_extras`, `vocab_extras_from_lists`.
  The course list's values get the limits only, not the phrase rule: an author may inflect the
  phrase in her own example (decided unattended).
- **The call** (`lib/vocabulary/translate/`): instruction v3; the translation call on save stores
  the meaning and the example with the translation; the nightly sweep then copies late list
  values and calls Claude for up to 200 words a run that have a translation and neither field,
  printing how many such words there were before and after. `maxTokens` 256 → 384 (v3 answers
  ran about 50 output tokens, table above).

## Decision 4: the extras pass has its own switch (decided unattended, 2026-12-22)

The extras call sends a word's known translation (Decision 1). Privacy policy 1.19 section 5 says
Anthropic receives "the word, the sentence you saved it from (if there is one) and our
instruction"; the card says a line is added when the request sends more, and publishing policy
text is the owner's step. So the sweep's extras pass runs only while `VOCAB_EXTRAS_MODE=on`
(anything else is off, failing closed), besides `VOCAB_TRANSLATION_MODE=on`. The translation call
on save needs no switch: it sends what it always sent, and only receives more.

**Proposed policy line (not published; the owner decides the wording and the version):** in
section 5, "Your Vocabulary", replace the Anthropic sentence with: "If it has none, **Anthropic**,
listed in the subprocessors, receives the word, the sentence you saved it from (if there is one)
and our instruction, and returns a Russian translation, a short explanation in English and a
second example sentence. For a word that already has a translation from the course's word list or
from Anthropic, it later receives the word, its sentence and that translation, and returns the
explanation and the example. A translation you typed yourself is never sent."

Until it is published, words get a meaning and an example only from the course list, the cache,
or the call on save. The copy of course-list values onto words already saved is database only, so
it runs on every nightly sweep whatever the switches say (corrected the same day: the first commit
had put it behind `VOCAB_EXTRAS_MODE`).

**Studio** (decided unattended): the Words row shows the two values, the edit and add forms take
them, and the CSV/TSV import reads them as the fourth and fifth columns (a three-column file still
reads). There is no CSV export of the word list (AUTH-031 built only the import), so the card's
"CSV import and export" is half met here; the export is proposed as its own card.

## VOC-013 closed with a remainder (owner, 2026-12-22)

"Move the remainders to a new card, finish VOC-013." VOC-014 (#438) carries what was not built:
the meaning and example in the learner's .txt and data export (acceptance line 6), the word-list
CSV download (line 5's "export", which never existed), a run of the course-file importer with the
two fields on a real file, and the owner's privacy-line decision before `VOCAB_EXTRAS_MODE` is
turned on. VOC-013's lines 5 and 6 stay unticked on #435; their built parts are in its evidence.

## Revisit when

- Learners report a wrong meaning or example, or the share of words with no example (the drop rule)
  is high enough that the Study back is often translation-only.
- The measured cost per call passes three times $0.00004 (0332 section 5.3).
