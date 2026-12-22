---
name: import-course
description: Import a partner's English mini-course (a platform-script DOCX or a PDF in authored/) into draft lessons, including its 4–5 signature phrases for the landing's talking dino and the dino game. Use when asked to import, re-import or update a course from a file, when a new *_Course_platform.docx or course PDF appears in authored/, or when a course needs its signature phrases written (backfill).
---

# Importing a course (with its signature phrases)

A course reaches the database as a course file, `authored/courses/<slug>.json`, written in this
session and then imported by `scripts/import-lesson.ts`. The import writes **drafts only**: it never
publishes, never opens a lesson to visitors, and never touches a lesson the author has since edited
in Studio unless told to (`--adopt`). Read `docs/handoff.md` ("Course and lesson shape",
"Authoring") if the course looks unusual.

`authored/` is gitignored: the source files and the converters under `authored/courses/*.gen/` live
only on the owner's machine. If one this skill names is missing, say so and stop; don't recreate it
from memory.

Signature phrases are part of every import (docs/decisions/0279). Nobody types them in Studio: you
write them here, in the course file, from the course's own material. No API call is spent on them.

## 1. Source → course file

- **A platform script** (`authored/*_Course_platform.docx`): convert it with the generic converter.

  ```
  npx tsx authored/courses/platform-docx.gen/main.mjs "<in.docx>" authored/courses/<slug>.json authored/courses/<slug>.media.md <slug> [authored/courses/<slug>.json | -] [authored/courses/<slug>.gen/alternatives.mjs]
  ```

  The 5th argument (`base.json`) is the previous course file on a re-import. It keeps the subtitle
  and each lesson's description and minutes, which the script does not carry, and the lesson slugs
  stay stable. The 6th adds equally correct answers per gap. The converter throws on any line it has
  no rule for. That is deliberate: fix the rule or ask, never drop the line.
- **A PDF or another layout:** draft the course with `prompts/draft-lesson.md` (read it whole; it is
  the schema and the drafting rules). On a re-draft keep the previous file's lesson slugs: a slug is
  immutable once imported.

The course envelope: `slug`, `title`, `level` (A2/B1/B2…), `subtitle` (≤ 200 characters, one line,
the catalogue card's text), `description`, `status: "draft"`, optional `topics` (codes from Studio's
Topics page; the importer refuses an unknown or retired code before it writes anything), `lessons`,
and `phrases` (below).

## 2. Signature phrases (4–5): write them

Read the course, all of it, then write 4 or 5 items into the file's `phrases`:

```json
"phrases": [
  { "text": "No way! You bought a food truck?", "chip": "A food truck?" },
  { "text": "Guess what happened last night.", "chip": "Guess what" }
]
```

- They are lines a learner can **say out loud after this course**. Take them from the course's
  dialogues, examples and target expressions: its signature language, not a summary of it.
- Use natural spoken English. Never a grammar label ("Present Perfect"), an instruction, or a
  Russian line. Keep the course's own register.
- `text`: one line, at most 80 characters. It appears in the dino's speech bubble.
- `chip`: at most 24 characters. It goes on the phrase button and is the word the dino game drops
  (longer than 24 is never a pickup). Use the line itself when it is short, otherwise its
  recognisable core.
- No two the same, case aside. Where the course allows, take them from different lessons.
- The schema (`lib/coursePhrases/phrases.ts`) and the database (`replace_course_phrases`,
  migration 118) both enforce 4–5 and these limits.

Show the phrases to the owner in the report (step 6). They are the most visible text the import
writes.

## 2a. Word list: draft the translations (CNT-022, docs/decisions/0331 input 5)

A course file may carry `words`: the course's English words and phrases, each with one Russian
translation. A learner who saves one of them in this course gets that translation at once, with no
AI call. The partner checks them in Studio later, so these are drafts, but drafts she should rarely
have to fix.

```json
"words": [
  { "phrase": "break the ice", "translation": "разрядить обстановку" },
  { "phrase": "get rid of", "translation": "избавиться от", "note": "phrasal verb",
    "meaning": "to remove something you do not want", "example": "I need to get rid of these old shoes." }
]
```

- Take the words from the course: its target expressions, glossaries, word boxes and the phrases
  its exercises practise. A word list in the source is used as it stands.
- **One Russian translation per phrase, for the meaning the course uses.** If "run" appears as
  "run a business", the translation is «управлять», not «бегать». No list of synonyms, no
  slashes, no "1) … 2) …": the learner sees one translation.
- Short: a dictionary headword, not a sentence (at most 100 characters). Match the form where it
  matters (a verb as an infinitive, a phrase as a phrase).
- `phrase` follows the word rule (`lib/vocabulary/phrase.ts`): at most 5 words and 40
  characters. Leave a longer expression out rather than shortening it into something else.
- `note` (optional, at most 500 characters) is the course's own remark: a register, a
  construction, a false friend. Leave it out when there is nothing to say.
- `meaning` (optional, at most 60 characters) and `example` (optional, at most 120) are the
  back of a learner's Study card (VOC-013, docs/decisions/0346): a short English definition and
  a second example sentence. Take them from the course when it has them (a glossary's
  definition, an example under a word box). Otherwise leave them out: the nightly sweep writes
  them with the model, and a list value always wins over that one. An author's example may
  inflect the phrase; a model's may not.
- No phrase twice, compared as a learner's word is: case, a trailing full stop and curly
  apostrophes aside.

The schema (`lib/courseWords/words.ts`) and the database (`replace_course_words`, migration 137)
both enforce these limits. A re-import **merges**: new phrases are added, a word never edited in
Studio is updated, a word edited in Studio is skipped, and a word missing from the file is kept.
`--prune` also removes the missing words never edited in Studio; use it only when the owner asks.

## 3. Validate (offline, no env)

```
npx tsx scripts/validate-course-file.ts authored/courses/<slug>.json
```

It must exit 0 and print the phrases. A "no `phrases`" warning means step 2 was skipped: go back.
Fix every reported issue in the file, never by loosening a schema. It refuses formatting written
as text (`{A}…{/A}`, `{B}`, `{Em}`, `{EN}`): those are marks (docs/decisions/0306).

## 4. Import locally first

The local stack is the place to look at it: `npx supabase@2.120.0 status -o env` gives `API_URL` and
`SERVICE_ROLE_KEY`. Write them, as `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, to a
scratch env file (never to `.env.local`, which points at hosted).

```
npx tsx --env-file=<scratch.env> scripts/import-lesson.ts authored/courses/<slug>.json --dry-run
npx tsx --env-file=<scratch.env> scripts/import-lesson.ts authored/courses/<slug>.json
```

Check the printout: lessons created and versions written, `Topics applied`, `Phrases applied: N`,
and the word list's counts (added / updated / unchanged / skipped as edited in Studio / missing from
the file / removed).
Look at a lesson in the Studio preview if anything was unusual (the `verify` skill launches the app).

## 5. Hosted import

`.env.local` points at the hosted project. Every hosted write is the owner's call (CLAUDE.md, "Stop
and ask"):

1. Run `npx tsx --env-file=.env.local scripts/import-lesson.ts authored/courses/<slug>.json --dry-run`
   and post its summary: create or update, skipped lessons, phrases.
2. Run without `--dry-run` only once the owner has asked for the hosted import in this session.
   Otherwise ask.
3. Don't use `--adopt` unless the owner says to overwrite Studio edits for the named lessons.

## 6. Report

- The course: lessons created or updated, versions written, anything skipped and why.
- The phrases, as they will appear: `text  [chip]`.
- `authored/courses/<slug>.media.md`: the images, audio and video the script names but no file was
  handed over for. The author adds them in Studio after the named block.
- QA: anything the converter or the drafting rules flagged. Left for the owner: the cover, access
  levels ("Open to anyone" for at least one lesson of a self-paced course), Publish, and listing in
  the catalogue.

## Backfill: phrases for a course that is already in the database

For a course imported before phrases existed, or one built in Studio by hand, phrases only.
Lessons are never touched, so Studio edits are safe.

```
npx tsx --env-file=<env> scripts/course-text.ts --list            # courses and their phrase counts
npx tsx --env-file=<env> scripts/course-text.ts <slug> > <scratch>/<slug>.txt
```

`course-text.ts` prints what learners see: each lesson's published version, else its latest. Read
it, write the phrases by step 2's rules into a small file `{ "slug": "<slug>", "phrases": [...] }`
in the scratchpad (a whole course file works too), then:

```
npx tsx --env-file=<env> scripts/import-lesson.ts <file> --phrases-only --dry-run
npx tsx --env-file=<env> scripts/import-lesson.ts <file> --phrases-only
```

On hosted, the same rule as step 5 applies: run the dry run, show the phrases, and write only after
the owner's OK. If the course has an `authored/courses/<slug>.json`, add the same `phrases` to it,
so a later re-import doesn't leave them out.

## Word list only, for a course already in the database

The same procedure as the phrase backfill, with `{ "slug": "<slug>", "words": [...] }` (or a
whole course file) and `--words-only`. It writes the word list and nothing else, in one call, and
prints the counts and the elapsed time:

```
npx tsx --env-file=<env> scripts/import-lesson.ts <file> --words-only --dry-run
npx tsx --env-file=<env> scripts/import-lesson.ts <file> --words-only
```

On hosted, step 5's rule applies: post the dry run's counts, and write only after the owner's OK.
