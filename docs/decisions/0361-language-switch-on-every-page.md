# 0361 — The EN/RU switch on every Floyd page

Date: 2026-12-25. Owner decision, recorded by the factory run `my-learning-redesign`.

## Context

Until now the EN/RU toggle lived on three pages: the landing, the catalogue and the course page
(0080, 0277). `/my` and the pages under it followed the saved choice with no toggle of their own
(0120 and the pages after it), lesson chrome was always English (0080 Decision 5), and
`docs/handoff.md` ("Audience and language") said "Do not extend the toggle without asking".

The owner's My learning spec (docs/design/my-learning/floyd-my-learning.md, section 4) asks for the
switch "in the header of every page", and the owner approved it in writing (2026-12-25, the spec's
opening note, and the owner's message to the factory run: "The language switch on every page is
approved").

## Decision

1. **One switch on every Floyd page**: the existing `LanguageToggle`, in the same place in the
   header and with the same look, labelled "Language" / «Язык».
2. **One saved choice for the whole site**: the existing `colloquiz_landing_lang` cookie, read
   server-side, so every page opens in that language.
3. **Interface only.** Menus, buttons, hints and messages change; course content never does.
4. **Progress is kept.** Switching stays on the same page and does not reset answers, a Quiz round
   or a recording. The switch's Server Action re-renders the page in place, so client state with
   an unchanged React key survives (measured for the four Quiz modes, e2e/myLearning.spec.ts).
5. On phones the switch stays visible in the header, never in a menu.

## What it reverses

- `docs/handoff.md`'s "Do not extend the toggle without asking" (removed in the same commit).
- 0080 Decision 5 (lesson chrome always English): reversed, to be built in run 1 below.
- 0120's "no toggle" on `/my`: reversed by this run.
- 0252's "the pill's label is never hidden": the owner's phone rule (avatar only below `sm`)
  supersedes it, in this run (0362).

## This run's share, and the later runs in order

This run (0362): every My learning page, `/my`, `/my/notebook`, `/my/quiz` and its four modes,
`/my/settings`, `/my/messages` and a thread, plus `pageLangForPath` treating the Quiz routes like
`/my`.

Later runs, in this order:

1. The switch on every other page: lessons, with Russian lesson chrome (reversing 0080 D5);
   sign-in, sign-up and reset; `/start`, `/dino`, `/practice`; checkout and What's next;
   `/completed`; `/invite`; `/runs`; `/join`; `/pass`; the lesson preview.
2. Saving the choice in the account, so it follows a signed-in learner to another device. This
   needs a `profiles` column with its own GRANT (migration 006's rule), and the owner merges it.
3. The Quiz's six ready-made words for a learner with none (the owner picks the words).
4. The per-lesson "where you stopped" line, which needs a Studio field and the partner's texts.

## What would make us revisit it

A measured cost to the first lesson's load (the switch is a client component on pages that had
none), or partner feedback that a Russian lesson chrome confuses learners in the lesson itself.
