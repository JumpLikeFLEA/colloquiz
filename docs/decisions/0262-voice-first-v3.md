# 0262 — first-v3: task fit, an error cap, Russian explanations at A2, minimal corrections

Status: decided by the owner 2026-11-29 (chat, ad hoc). first-v3 is written and benched before it
goes live; `instructions.ts` keeps `first` at v2 until the owner signs off a real-key bench (the
0261 Decision 8 precedent).

## Context

`first` analyses every voice take that is not a final or an interim: a `before` task, a weekly
task and a voice exercise (`chooseInstruction`, `lib/voice/analysis/request.ts`). first-v2 (0261)
has four gaps the owner named on 2026-11-29:

1. **It always praises.** Its first field is "say what came across well", and nothing asks whether
   the learner answered the task. An answer to another question, a recording that is mostly
   Russian, or the task read aloud gets a warm summary, strengths, credit for any expression it
   happens to contain, and rows in the notebook (112's `_notebook_copy`). "We can't motivate the
   nonsense."
2. **No cap and no link to the lesson.** `errors` is "every clear error". The model sees the task
   prompt and the expressions only, not what the lesson teaches, so it cannot prefer the lesson's
   grammar.
3. **English explanations at every level.** An A2 learner reads Russian more easily (lesson
   content is Russian, `docs/handoff.md` "Audience and language").
4. **No rule for a correction.** Nothing stops a correction from rewriting the sentence or using
   language above the learner's level.

## Decisions

### 1. A `task_fit` verdict, decided first, with its own card

The model returns `task_fit`: `on_task`, `partly` or `off_task`, before anything else (the field
is first in the output schema so it is decided before the praise).

- `partly`: analysed as usual; the summary names the missing part once.
- `off_task`: no praise, no strengths, no expression credit, no errors. The summary says, kindly
  and plainly, that the recording does not answer the task and what the task asked; the goal is
  to answer it. The validator enforces the empty lists whatever the model returned. The view draws
  one card in place of the counts, marked transcript and error list. The notebook copies nothing
  from it (migration 115 re-emits `_notebook_copy`).

Options weighed: prompt-only steering (no new field; but the counts, the marks and the notebook
would still treat it as an answer), and the same verdict plus giving a one-check exercise its check
back (owner: no; a learner could spend analyses on nonsense). An off-task check is spent.

### 2. At most 5 errors, chosen by the lesson

At every level (owner: "5 at every level"). When more exist, the model chooses in this order: an
error in what the lesson teaches (its grammar, or an expression from `<expressions>`); an error
that makes the meaning unclear; an error made more than once; the first in the transcript. The
chosen ones are listed in transcript order. The validator keeps at most 5 (`MAX_ERRORS`), so a
model that ignores the rule cannot fill the screen; a `main_error` beyond the cap becomes null.

`main_error` keeps v2's order with the lesson inserted second: meaning unclear, then the lesson's
topic, then repeated, then first (A2's basic-structure tie-break kept).

To know what the lesson teaches, the request gains a `<lesson>` block: the lesson's title, its
description and its section headings (level 1 and 2), read when the analysis runs, as data.

### 3. At A2, explanations in Russian; nothing else changes language

Owner: "error explanations only". At A2 `errors[].explanation` is simple Russian; `quote` and
`correction` stay English (they are the learner's words and their fix), and every other field stays
English at every level, so the rest of the feedback still reads as English practice.

### 4. Corrections fix the mistake and nothing else

A correction changes only the wrong words; every other word stays as the learner said it, in the
same order. It uses no word, tense or structure above `<course_level>`. If the only fix needs
language above the level, the error is left out. One error per item.

### 5. Gated by version, so v2 is untouched

`instructionFeatures(kind, version)` (`lib/voice/analysis/level.ts`) says what a version reads and
returns: the lesson block, the `task_fit` field and the cap apply from `first` v3 only. A v2
request, its output schema and its validation are byte-for-byte what was benched in 0261.

## Scope

first only. final-v3 and interim-v3 get the same rules on a follow-up card; the view and the
notebook already handle `taskFit` by then.

## Revisit if

- The partner reviews the Russian explanations or the off-task wording (owed, as 0261's Level
  wording is).
- The bench shows `off_task` on a real answer (a false off-task hides real feedback: worse than
  missing one).
- Learners ask for more than 5 errors at B2.
