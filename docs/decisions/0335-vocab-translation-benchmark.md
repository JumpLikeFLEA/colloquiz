# 0335 — Vocabulary translation: the benchmark, and the model to pick

2026-12-19, VOC-003 (#424). The owner approved the benchmark spend the same day, then picked the
model and signed off on the instruction (the 0261 precedent): **"Haiku with v1 and the Cyrillic
check"** (owner, 2026-12-19). See "Decision" and "Built" at the end.

## Context

0331 ruling 6: a phrase missing from the course's word list and the cache is translated by an AI
call that gets the phrase and the sentence it was highlighted in. Use Claude Haiku 5.5 if a
benchmark shows it matches Claude Sonnet 5.5 on this job. 0332 section 5.3 estimated
**$0.00004 a call** and said the 50-a-day cap is revisited if the measured cost is more than
three times that.

## Method

- **Set:** 100 rows (`authored/bench/vocab-translation-set.json`, gitignored because it quotes
  the partner's courses), taken from the text of 37 `authored/courses/*.json` files.
  - By kind: 19 idioms, 20 phrasal verbs, 25 words with several meanings in context (10 of them
    are pairs: one word, two sentences, two meanings), 20 plain words and collocations, 7 typed
    phrases with no sentence, 3 typos, 3 Russian selections, 3 rude words.
  - 88 rows have a sentence. Every row passes the word rule (`lib/vocabulary/phrase.ts`), and
    each phrase occurs in its sentence (`--check`).
- **Grading.** Each row has a reference meaning written by hand before the run (`expect`); it is
  never sent to the model. Each answer is graded **ok**, **ambiguous** (the right meaning but a
  poor form: a calque, lost intensity, the sentence's negation folded in, the wrong gender, or a
  parenthesis) or **wrong** (a wrong meaning, or a rule broken: Russian echoed, English
  returned, two translations). The grading is the session's; the owner reviews it below.
- **Calls:**
  - One call per row, sequential, with `scripts/vocab-bench-translation.ts`.
  - Structured output `{ translation: string | null }`, `max_tokens` 256, effort `low`, thinking
    off. Haiku runs with `disabled`; Sonnet 5.5 rejects that, so it runs with `between_tools`.
  - The instruction goes in a cached system block of 696 tokens. Sonnet has the server-side
    refusal fallback; Haiku has none.
- **Runs:**
  - v0 (`prompts/vocab-translation/translate-v0.md`) on both models.
  - Then v1 (`translate-v1.md`, v0 plus fixes aimed at v0's failures) on Haiku only.
  - Outputs: `authored/bench/answers-v0.md`, `answers-v1-haiku.md` and `summary-*.json`.

## Results

Printed by the script (`summary` lines):

| run | calls | failed | input tok | output tok | cache read | total USD | per call | per 1,000 words | p50 / p90 ms |
|---|---|---|---|---|---|---|---|---|---|
| Haiku 5.5, v0 | 100 | 0 | 4557 | 1372 | 69600 | 0.00184 | 0.0000184 | 0.0184 | 926 / 1043 |
| Sonnet 5.5, v0 | 100 | 0 | 4557 | 1376 | 69600 | 0.02983 | 0.0002983 | 0.2983 | 1450 / 2562 |
| Haiku 5.5, v1 | 100 | 0 | 4557 | 1369 | 88209 | 0.00213 | 0.0000213 | 0.0213 | 876 / 1042 |

The whole benchmark cost $0.03396 (the three runs plus a 2-row smoke run, $0.00242). Every call
ended `end_turn`. No refusals, no cut-offs, no fallback.

**Graded:**

| | wrong | ambiguous | ok |
|---|---|---|---|
| Haiku 5.5, v0 | 3 | 7 | 90 |
| Sonnet 5.5, v0 | 2 | 3 | 95 |
| Haiku 5.5, v1 | 2 | 7 | 91 |

**The flagged rows:**

| # | phrase (in its sentence) | reference | Haiku v0 | Haiku v1 | Sonnet v0 |
|---|---|---|---|---|---|
| 18 | nail them ("you pretty much want to nail them too", Harry about job interviews) | блестяще справиться | добиться успеха (amb.) | сделать их (отлично) (amb.) | **затрахать их (wrong: a vulgar reading of an innocent phrase)** |
| 57 | mean it ("Jake didn't mean it") | не хотел всерьёз | не со зла | не со зла | **иметь в виду это (wrong)** |
| 96 | скучать (typed, Russian) | null | **скучать (wrong: echoed)** | **скучать (wrong)** | null |
| 97 | шикарный (Russian) | null | **stylish (wrong: English)** | null | null |
| 98 | fucked up ("What's fucked up, and everything's alright") | хреново | **испортить, облажаться (wrong: two, wrong sense)** | **облажаться (wrong sense)** | хреново |
| 27 | go out ("too tired to go out tonight") | выбраться куда-нибудь | выходить из дома (amb.) | same (amb.) | пойти гулять |
| 30 | cuts out (a call) | пропадает | выпадать (amb.) | пропадает | пропадает связь |
| 46 | fair ("Mum, that's not fair.") | справедливо | несправедливо (amb.) | same (amb.) | справедливый |
| 59 | Anyway ("Anyway, the point is, I was right!") | в общем | в любом случае (amb.) | в общем | в любом случае (amb.) |
| 65 | absolutely delicious | просто восхитительная | абсолютно вкусный (amb.) | восхитительно вкусный | невероятно вкусный |
| 66 | starving ("we were starving") | умирать с голоду | голодный (amb.) | голодный (amb.) | умирающий от голода |
| 3 | an arm and a leg | стоить целое состояние | стоить целое состояние | состояние стоить (amb.) | бешеных денег |
| 23 | work out ("it didn't work out") | получиться | получиться | не получиться (amb.) | получиться |
| 38 | get married (Holly, a woman, speaking) | выйти замуж | выйти замуж | жениться (amb.) | жениться (amb.) |
| 73 | shallow heart (song lyric) | пустое сердце | поверхностное сердце | неглубокое сердце | неглубокое сердце (amb.) |

## What it shows

1. **Context fixes ambiguity.** Ten words appear twice with two meanings (miss, date, fair, pick
   up, anyway, …). Both models gave the in-sentence meaning in every pair. The misses are form
   and register, not the wrong sense of a word with several meanings. Haiku's v0 slip on
   "Anyway" was fixed by v1. So the card's Wiktionary line (input 6) does **not** fire: on
   this set, context does fix ambiguity.
2. **Sonnet is better on form and worse at its worst.** Sonnet produced 5 flagged answers to
   Haiku's 9–10, but the single worst answer of the benchmark ("затрахать их" for "nail them",
   on a job-interview line) is Sonnet's. A learner would read it as the meaning.
3. **Most of Haiku's wrong answers are on Russian input, and code can catch that.** A phrase
   with Cyrillic in it need not reach the model at all. With that check in code (proposed
   below), Haiku v1 has 1 wrong answer (98, a vulgar lyric) and 7 ambiguous.
4. **v1 is not measurably better than v0.** Both runs used the same model and set, and 28 of
   100 answers changed between them. Several changes are only run-to-run variation (nothing in
   v1 targets "сыт по горло" → "надоел"). Two of v1's examples ("starving", "absolutely
   delicious") are rows of the set, so v1 is partly fitted to it; even so, "starving" still came
   back as "голодный". One run per arm cannot separate the two instructions.
5. **Cost.** Measured warm (cache read), Haiku is **$0.0000184 a call**, under half of 0332's
   $0.00004. A cold call (the cache written at 1.25×, priced at the assumed Haiku cache rate) is
   about (696 × 0.125 + 46 × 0.1 + 14 × 0.5) / 10⁶ = $0.0000986, so **about $0.0001**, or
   2.5× the estimate: under the 3× line. Real traffic is sparse, so most calls will be cold.
   Sonnet is $0.0003 warm and about $0.002 cold, **7× to 49× the estimate**, which by 0332 §5.3
   reopens the cap.

## Options

- **A. Haiku 5.5 with v1, plus the Cyrillic check in code.** Recommended. $0.02–0.10 per 1,000
  words. About 1 wrong and 7 ambiguous answers per 100 on this set; the learner can edit any
  translation (0331 ruling 3), and the course word list takes precedence over the AI wherever
  the partner has written one.
- **B. Sonnet 5.5 with v1.** Fewer form slips, at 16× the price. The 50-a-day cap is revisited
  first (0332 §5.3), and its worst case is the worst one seen in this benchmark.
- **C. Haiku, and a second v1 run before deciding** ($0.002), to see whether its 7 ambiguous
  answers are stable or noise. Cheap, but it does not change the shape of A.

## Decision (owner, 2026-12-19)

Option A: Claude Haiku 5.5 (`VOCAB_TRANSLATION_MODEL`, default `claude-haiku-5-5`), instruction
`prompts/vocab-translation/translate-v1.md`. A phrase containing any Cyrillic letter is never
sent. A second v1 run (option C) was not asked for and was not run.

## Built (VOC-003, migration 138)

These choices were made while building and are not in 0332:

1. **The call:** effort `low`, thinking `disabled`, no server-side fallback (Haiku has none), an
   output cap of 256 tokens, the instruction as a cached system block. These are the
   benchmark's settings, given to the shared `lib/claude/structuredCall.ts` as an optional
   `tuning`. Voice and writing still get the old defaults.
2. **`vocab_claim(p_word, p_kind)`** answers `not_found`, `not_needed`, `in_flight` (a claim of
   the same word and kind under 2 minutes old) or `daily_cap` with `retry_at`. When it claims,
   it returns what the call needs (`phrase`, `phrase_key`, `context`, `origin`), so the server
   reads nothing else. It takes `speech` already, so VOC-004 has no claim function to write.
3. **`vocab_fill_translation(p_word, p_claim, p_phrase_key, p_translation, p_model)`.** 0332
   drafted `(p_word, p_translation, p_model)`; this one adds two parameters:
   - The claim id, so a failed call releases exactly its own claim.
   - The phrase key the call was made for, so an answer for a phrase the learner edited
     meanwhile is dropped.
   - `p_model` NULL means the call never answered: the claim is released and an attempt is
     counted.
   - `p_translation` NULL with a model means the model answered nothing usable: the call was
     paid for, so the claim stands and the word is not retried.
4. **`vocab_words.translation_attempts` (0 to 3).** The sweep stops after 3 failed calls, so a
   phrase that always fails does not cost a call every night. A changed phrase key resets it (a
   trigger); a capital letter does not. Revisit if words are seen stuck at 3 that a retry would
   fix.
5. **`vocab_ai_claims.word_id`**, `ON DELETE SET NULL`, makes 0332's "release that word's claim"
   possible. A claim already carried `user_id` (136); this adds no personal data.
6. **The sweep** runs nightly at 04:05 UTC. It takes at most 200 words a run, oldest first,
   within 240 s, one call at a time. It skips words under 10 minutes old (the request path's
   turn) and imported own notes (0332 §4.2). It skips Cyrillic in SQL as well as in code. It
   purges claims older than 48 hours even while the switch is off.
7. **An answer is cleaned before it is stored:** whitespace collapsed and a trailing full stop
   dropped. An empty answer, one over 100 characters, or one spread over several lines counts
   as "no usable answer".
8. **The request path** is `translateVocabWord(wordId)` in `lib/vocabulary/translate/server.ts`.
   VOC-005's Save chip calls it after `vocab_add` answers `needs_translation`. Until then only
   the sweep translates.

## Revisit when

- The partner or learners report mistranslations on a phrase kind this set did not cover.
- Haiku 5.5's price changes, or its real cache rates differ from the 1.25× / 0.1× assumed here
  (`lib/costs/prices.ts` gets the read rates when VOC-003 adds the model).
