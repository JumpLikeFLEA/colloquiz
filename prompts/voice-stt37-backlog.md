<!-- Scratch prompt, written in a project thread on 2026-12-15 against commit c53e7df
     (migrations through 133, decisions through 0322, highest keys VOICE-023 / OPS-062,
     M4 ranks used up to 3730 near the VOICE cards). Delete once VOICE-026 reaches Done.
     Staging, not a durable doc. -->

# Prompt: board cards for AssemblyAI-STT-3.7 and mixed English/Russian takes

Paste this into Claude Code in the Colloquiz repo. Put this file at
`prompts/voice-stt37-backlog.md` and commit it first, on its own.

**Checkpointed: four phases, three hard stops.** Do NOT run it with
`--no-approval`. Phases 1 and 2 write nothing. Phase 3 writes `backlog.mjs`
only. Phase 4 writes to the live board.

The bar every card is judged against: **a learner who forgets a word midway
and says part of the answer in Russian gets feedback on the English part, no
false errors from the Russian part, and one short Russian tip at the end that
gives the English for what they said in Russian. A learner who speaks only
English sees no change, except a transcript at least as faithful as today.**

Read `CLAUDE.md` ("Working on a board issue", the key list), decisions 0156,
0182, 0184, 0187, 0188, 0229 and 0262, `lib/voice/analysis/assemblyai.ts`,
`prompts/voice-analysis/first-v3.md`, `final-v2.md`, `interim-v2.md` and
`docs/release/legal/subprocessors.md` first. **Do not re-open anything they
settle**, except where a settled input below changes it on purpose.

---

## Settled inputs: not up for re-litigation

Owner, project thread of 2026-12-11 and 2026-12-15.

1. **What the owner wants.** "Student attempts a voice task, but forgets the
   word midway and tries to remember it in Russian. AI feedback analyses the
   English answer and gives a short Russian tip at the end." One instruction
   per kind (first, final, interim) handles both languages; no second call.
2. **The owner asked for these cards** (2026-12-15: "yes, file and create
   cards for the switch").

## Facts the plan rests on (re-check each pointer in Phase 1)

1. Production STT is `universal-3-5-pro` with `language_code: "en"`,
   `disfluencies: true`, EU endpoint, first 180 s
   (`lib/voice/analysis/assemblyai.ts`, `STT_MODEL`, `buildTranscriptRequest`).
   The same model id is hard-coded in `lib/costs/prices.ts`, its tests,
   `pipeline.test.ts`, and in file names read by
   `scripts/voice-instructions-run.ts` and `scripts/voice-bench-claude.ts`
   (`*.universal-3-5-pro.json`). `scripts/voice-bench-stt.ts` only accepts
   models in its `PRICE_PER_HOUR` map.
2. AssemblyAI's models reference (https://www.assemblyai.com/llms/models.md,
   read 2026-12-11): Universal-3.5 Pro was **deprecated on 2026-11-17**, with
   no retirement date; after retirement requests route to
   **AssemblyAI-STT-3.7** (`assemblyai-stt-3-7`). 3.5 Pro covers 18 languages
   and **not Russian**. STT-3.7 covers 32 languages including Russian, handles
   code switching natively, keeps disfluencies by default, $0.21/hr, and
   language detection wants 15+ s of speech.
3. Code switching docs
   (https://www.assemblyai.com/docs/pre-recorded-audio/code-switching.md):
   on STT-3.7, `language_codes` takes any number of languages (English not
   required) and **cannot be combined with `language_code` or
   `language_detection`**. Neither page says whether the output labels the
   language per word.
4. The region docs show STT-3.7 called against `api.eu.assemblyai.com` in an
   example, but do not promise the model is served in the EU. The
   subprocessors row for AssemblyAI (`docs/release/legal/subprocessors.md`)
   rests on the EU endpoint. **If STT-3.7 is not available on the EU endpoint,
   the switch needs a legal revision (0184-style) and stops for the owner.**
5. `first-v3.md` puts a recording that is "mostly not English (another
   language ...)" in `off_task`. With Russian in Cyrillic in the transcript and
   no other change, a mostly-Russian take keeps that outcome (good), but a
   mixed take has no rule: Russian words could be listed as errors or quoted.
   A2 explanations are already written in Russian (0262).
6. Today, with `language_code: "en"`, a Russian stretch most likely arrives as
   English-looking guesses or nothing. **Not measured**; VOICE-024 measures it.
7. VOICE-021 (EN/RU switch for explanations) and VOICE-023 (visual refresh)
   are open M4 cards that touch the same feedback card. VOICE-026 must fit
   whichever lands first.

## Decisions assumed by this prompt (the owner overrides before Phase 1)

- Milestone M4, epic VOICE. Ranks: the next free slots after the M4 VOICE
  cards, spaced by 10 (3720 and 3730 are taken at c53e7df; re-derive).
- Bench takes are the owner's own recordings only, never learner audio. The
  0182 takes may be re-uploaded to AssemblyAI for the comparison (owner's own
  audio; the earlier "don't re-transcribe" rule in voice013/voice017 was about
  re-running those benches, not about a new model).
- STT-3.7 is pinned with `language_codes: ["en", "ru"]`, not open detection:
  the learners only ever mix these two.
- No new data category and no new provider, so the privacy policy does not
  change if fact 4 holds. The subprocessors row changes only if the endpoint
  or region does.
- The Russian tip's wording awaits the partner's review, like the A2 Russian
  explanations (first-v3 header).

## Phase 1: audit (writes nothing; STOP at the end)

Re-check every pointer in the facts above and print what changed. Then answer:

1. Every place the STT model id or the `language_code` appears (code, tests,
   scripts, docs, Studio costs page), and what each needs on a model change.
2. Whether `lib/costs/prices.ts` keys prices by model with `effectiveFrom`, so
   a new `assemblyai-stt-3-7` row keeps old usage priced right.
3. Where the transcript is stored and shown (Studio, learner view, export,
   0195 erasure) and whether any of them, or `validate.ts`'s quote matching,
   assumes Latin script (regexes such as `[a-z]`, `\w`, lower-casing,
   `changedWords.ts`, `headline.ts`).
4. How `parseStored.ts` and the schema version stored analyses, so a new
   optional field does not break reading old ones.
5. Whether a current AssemblyAI page (fetch it, don't trust the facts above)
   now states a retirement date for 3.5 Pro, EU availability for STT-3.7, or
   per-word language labels.

Print the findings and conflicts. STOP.

## Phase 2: review the draft cards (writes nothing; STOP at the end)

Keep, merge, split or drop each card below. Flag weak acceptance lines. Check
the dependency graph (`cards N cycle false`) and ranks (`rank inversions
none`). STOP.

## Phase 3: write (STOP at the end)

Write the kept cards into `scripts/board/backlog.mjs`. No decision file here:
VOICE-024 writes it. Show the diff, run `npm run check && npm test`, commit,
STOP.

## Phase 4: board

Ask first (CLAUDE.md). Run bootstrap for the new cards only. Print the issue
numbers. STOP.

---

## Draft cards

```js
  {
    key: 'VOICE-024',
    title: 'STT: measure AssemblyAI-STT-3.7 on English and on English/Russian takes',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'decision',
    rank: 0, // Phase 1 sets it
    dependsOn: [],
    goal:
      'Universal-3.5 Pro, our STT model (lib/voice/analysis/assemblyai.ts), was deprecated by AssemblyAI on 2026-11-17 and will route to AssemblyAI-STT-3.7 when retired; it also has no Russian. The owner wants feedback on takes where the learner switches to Russian midway (project thread, 2026-12-11). ' +
      'Measure STT-3.7 against the 0182 bar before anything switches, and measure what Russian stretches look like with each setting.',
    acceptance: [
      '`scripts/voice-bench-stt.ts` accepts `assemblyai-stt-3-7` and an optional `--languages=en,ru` that sends `language_codes` instead of `language_code`; its price map gains the model at the pricing page\'s rate (read date in a comment).',
      'The owner records 6 new takes, owner audio only: 2 English only, 2 with one or two Russian words in the middle ("I went to the ... как это ... train station"), 2 with a whole Russian sentence and then English again. Their scripts are written down beforehand so the transcripts can be checked.',
      'Runs on the EU endpoint, reported per take: the 0182 English takes with STT-3.7 (`language_codes: ["en","ru"]`) next to 3.5 Pro (fillers kept, repeats and false starts kept, word confidence, time to transcript); the 6 new takes with 3.5 Pro + `language_code: "en"` (today), STT-3.7 + `language_codes: ["en","ru"]`, and STT-3.7 + `language_code: "en"`.',
      'For each new take: are the Russian words in Cyrillic, transliterated, turned into English guesses, or dropped; is any English around them lost; is `speech_model_used` the model asked for.',
      'Whether the EU endpoint serves STT-3.7 (it accepts the job and `speech_model_used` names it), and whether upload/audio URLs differ from 0182\'s finding.',
      'DELETE then GET for every job, as in 0182.',
      'A decision file (next free number) records the figures, a scorecard table and one of: switch with `["en","ru"]`, switch English-only, or stay (with why). If STT-3.7 drops false starts that 3.5 Pro keeps, or is not on the EU endpoint, the file says so and the card stops for the owner.',
    ],
    notes: 'A bench, owner audio only, never learner audio. Cost: about 20 minutes of audio, a few cents.',
  },
  {
    key: 'VOICE-025',
    title: 'STT: switch to AssemblyAI-STT-3.7 with English and Russian, and keep Russian out of the errors',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 0, // Phase 1 sets it
    dependsOn: ['VOICE-024'],
    goal:
      'Apply VOICE-024\'s decision: production transcribes with AssemblyAI-STT-3.7 and `language_codes: ["en","ru"]`. From then on a mixed take reaches the model with Russian in Cyrillic, so the instructions must say what to do with it in the same release.',
    acceptance: [
      '`STT_MODEL` and `buildTranscriptRequest` use the model and languages VOICE-024 chose; `assemblyai.test.ts` asserts the request body exactly, including that `language_code` is gone.',
      '`lib/costs/prices.ts` gains a row for the new model with `effectiveFrom` = the deploy date; old usage rows keep their old price (test). Any Studio costs label that names the model is checked.',
      'The bench and instruction-run scripts no longer hard-code `universal-3-5-pro` in file names (a `--model` flag or the model read from the file).',
      'New instruction versions (first-v4, final-v3, interim-v3; the old files stay, as in 0188/0229): the transcript may contain Russian words in Cyrillic, where the learner switched language; Russian words are never an error, a highlight, an expression used or a quote; `task_fit` is judged on the English part; a take that is mostly Russian stays `off_task` (first-v3\'s rule, reworded to say "mostly Russian or another language").',
      'Every Latin-script assumption Phase 1 found in validate.ts, changedWords.ts, headline.ts and the views is fixed or shown harmless with a Cyrillic test case.',
      'Run on VOICE-024\'s 6 takes through `scripts/voice-instructions-run.ts`: no error, highlight or quote contains Cyrillic; English-only takes give the same kind of feedback as before (printed side by side).',
      'docs/release/legal/subprocessors.md changes only if VOICE-024 changed the endpoint or region; if it does, the card stops for the owner with a 0184-style revision.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'Changes what every learner take is transcribed with: the plan stops for the owner. Ships before or together with VOICE-026; never ship the STT switch without the instruction change.',
  },
  {
    key: 'VOICE-026',
    title: 'AI feedback: a short Russian tip when the learner switched to Russian',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 0, // Phase 1 sets it
    dependsOn: ['VOICE-025'],
    goal:
      'Owner, 2026-12-11: when a learner forgets a word and says it in Russian, the feedback analyses the English answer and ends with a short Russian tip. The tip gives the English for what the learner said in Russian, at the course level.',
    acceptance: [
      'The output schema gains an optional `ru_tip`: `{ said, english, tip }` or null. `said` is copied character for character from the transcript (the quote rules apply, Cyrillic allowed only here); `english` is the English words for it within <course_level>; `tip` is one short Russian sentence (for example: Вместо «вокзал» можно сказать «train station».).',
      'Gated in code, not trusted to the model: if the transcript has no Cyrillic, `ru_tip` must be null; if it has Cyrillic and the take is not `off_task`, a missing tip is allowed (the model may judge the Russian unhelpful) but logged. validate.ts tests cover both, plus a `said` not found in the transcript.',
      'If the learner switched more than once, the tip covers the one that matters most for the answer; at most one tip.',
      'Old stored analyses without `ru_tip` read as before (parseStored test).',
      'The learner view shows the tip last, after the goal, with the Russian in the learner\'s font coverage (0021). It fits whichever of VOICE-021 (EN/RU switch) and VOICE-023 (visual refresh) landed first; under an EN/RU switch, the tip stays Russian in both.',
      'Measured at 360px and 1280px, light and dark, on a stored analysis with and without a tip; a docs/ui-decisions.md entry.',
      'Run on VOICE-024\'s 6 takes: a tip on each take with a Russian switch, none on the English-only ones (printed).',
      'The tip wording is listed for the partner\'s review, like the A2 Russian explanations.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'A visual change to an existing surface and a schema change to the model output: the plan stops for the owner.',
  },
```
